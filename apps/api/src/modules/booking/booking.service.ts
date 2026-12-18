import { Injectable } from '@nestjs/common';
import { BLOCKING_APPOINTMENT_STATUSES } from '@ctf/shared';
import type { ServiceMethod } from '../../generated/prisma/client.js';
import { badRequest, conflict, notFound } from '../../common/http.js';
import { addDays, dateOnly, minutes, weekdayOf, zonedDateString, zonedToUtc } from '../../common/time.js';
import { BusinessService } from '../../core/business.service.js';
import { PrismaService, type Tx } from '../../core/prisma.service.js';

export interface Slot {
  start: string;
  end: string;
  technicians: number;
}

export interface DayAvailability {
  date: string;
  closed: boolean;
  reason?: string;
  slots: Slot[];
}

interface Interval { start: number; end: number }

interface TechWindow {
  id: string;
  maxJobsPerDay: number;
  busy: Interval[];
  jobsByDay: Map<string, number>;
}

const overlaps = (a: Interval, b: Interval) => a.start < b.end && b.start < a.end;

/**
 * Booking engine (Part 7.1). Considers working hours, holidays, technician
 * skills/availability/time off, service duration, existing appointments,
 * on-site travel buffers and maximum daily workload.
 *
 * `reserve` re-validates inside a transaction that first locks the business row
 * (SELECT ... FOR UPDATE), so two bookings for the same business can never
 * pass the slot check at the same time. Every appointment write goes through it.
 */
@Injectable()
export class BookingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly business: BusinessService,
  ) {}

  private async loadContext(businessId: string, serviceId: string, method: ServiceMethod, island: string | undefined, tx: Tx) {
    const service = await tx.service.findFirst({
      where: { id: serviceId, businessId, isPublished: true },
      include: { skills: true, category: true },
    });
    if (!service) throw notFound('Service');
    if (!(service.serviceMethods as ServiceMethod[]).includes(method)) throw badRequest('This service is not offered with the selected service method');
    const biz = await tx.business.findUniqueOrThrow({ where: { id: businessId } });
    const settings = await tx.setting.findMany({ where: { businessId, key: { startsWith: 'booking.' } } });
    const s = (k: string, d: number) => Number((settings.find((x) => x.key === k)?.value as number | undefined) ?? d);
    let buffer = 0;
    if (method === 'ON_SITE') {
      const loc = island ? await tx.location.findFirst({ where: { businessId, name: island, isActive: true } }) : null;
      if (loc && !loc.onSiteAvailable) throw badRequest(`On-site service is not available on ${loc.name}. Please choose workshop repair or collection.`);
      buffer = loc?.travelBufferMinutes ?? s('booking.defaultTravelBufferMinutes', 30);
    }
    return {
      service,
      tz: biz.timezone,
      slotMinutes: s('booking.slotMinutes', 30),
      leadMs: minutes(s('booking.leadTimeHours', 2) * 60),
      maxDaysAhead: s('booking.maxDaysAhead', 30),
      buffer,
    };
  }

  private async loadTechnicians(businessId: string, skillIds: string[], method: ServiceMethod, from: Date, to: Date, tz: string, tx: Tx, only?: string[]) {
    const techs = await tx.technician.findMany({
      where: {
        businessId,
        isActive: true,
        user: { status: 'ACTIVE' },
        ...(method === 'ON_SITE' ? { doesOnSite: true } : {}),
        ...(skillIds.length ? { AND: skillIds.map((skillId) => ({ skills: { some: { skillId } } })) } : {}),
        ...(only ? { id: { in: only } } : {}),
      },
      select: { id: true, maxJobsPerDay: true },
    });
    const ids = techs.map((t) => t.id);
    const [appts, off] = await Promise.all([
      tx.appointment.findMany({
        where: { technicianId: { in: ids }, status: { in: BLOCKING_APPOINTMENT_STATUSES }, blockStart: { lt: to }, blockEnd: { gt: from } },
        select: { technicianId: true, blockStart: true, blockEnd: true, startsAt: true },
      }),
      tx.technicianAvailability.findMany({
        where: { technicianId: { in: ids }, startsAt: { lt: to }, endsAt: { gt: from } },
        select: { technicianId: true, startsAt: true, endsAt: true },
      }),
    ]);
    return techs.map<TechWindow>((t) => {
      const jobsByDay = new Map<string, number>();
      const busy: Interval[] = [];
      for (const a of appts.filter((x) => x.technicianId === t.id)) {
        busy.push({ start: a.blockStart.getTime(), end: a.blockEnd.getTime() });
        const d = zonedDateString(a.startsAt, tz);
        jobsByDay.set(d, (jobsByDay.get(d) ?? 0) + 1);
      }
      for (const o of off.filter((x) => x.technicianId === t.id)) busy.push({ start: o.startsAt.getTime(), end: o.endsAt.getTime() });
      return { id: t.id, maxJobsPerDay: t.maxJobsPerDay, busy, jobsByDay };
    });
  }

  async availability(
    businessId: string,
    q: { serviceId: string; from: string; days: number; serviceMethod: ServiceMethod; island?: string },
    tx: Tx = this.prisma,
    now = new Date(),
  ): Promise<{ bookingMethod: string; suspended: boolean; durationMinutes: number; days: DayAvailability[] }> {
    const ctx = await this.loadContext(businessId, q.serviceId, q.serviceMethod, q.island, tx);
    const { service, tz } = ctx;
    const base = { bookingMethod: service.bookingMethod, suspended: service.bookingSuspended, durationMinutes: service.durationMinutes };
    if (service.bookingSuspended || service.bookingMethod !== 'AUTOMATIC') return { ...base, days: [] };

    const today = zonedDateString(now, tz);
    const lastDay = addDays(today, ctx.maxDaysAhead);
    const dates: string[] = [];
    for (let i = 0; i < q.days; i++) {
      const d = addDays(q.from, i);
      if (d >= today && d <= lastDay) dates.push(d);
    }
    if (!dates.length) return { ...base, days: [] };

    const [hours, holidays] = await Promise.all([
      tx.workingHours.findMany({ where: { businessId } }),
      tx.holiday.findMany({ where: { businessId, date: { gte: dateOnly(dates[0]!), lte: dateOnly(dates.at(-1)!) } } }),
    ]);
    const rangeStart = zonedToUtc(dates[0]!, '00:00', tz);
    const rangeEnd = zonedToUtc(addDays(dates.at(-1)!, 1), '00:00', tz);
    const techs = await this.loadTechnicians(
      businessId, service.skills.map((s) => s.skillId), q.serviceMethod,
      new Date(rangeStart.getTime() - minutes(ctx.buffer + 24 * 60)), new Date(rangeEnd.getTime() + minutes(ctx.buffer)), tz, tx,
    );

    const days: DayAvailability[] = dates.map((date) => {
      const holiday = holidays.find((h) => h.date.toISOString().slice(0, 10) === date);
      if (holiday) return { date, closed: true, reason: holiday.name, slots: [] };
      const wh = hours.find((h) => h.weekday === weekdayOf(date));
      if (!wh || wh.isClosed) return { date, closed: true, reason: 'Closed', slots: [] };
      const open = zonedToUtc(date, wh.opensAt, tz).getTime();
      const close = zonedToUtc(date, wh.closesAt, tz).getTime();
      const dur = minutes(service.durationMinutes);
      const slots: Slot[] = [];
      for (let s = open; s + dur <= close; s += minutes(ctx.slotMinutes)) {
        if (s < now.getTime() + ctx.leadMs) continue;
        const free = this.freeTechnicians(techs, s, s + dur, ctx.buffer, date);
        if (free.length) slots.push({ start: new Date(s).toISOString(), end: new Date(s + dur).toISOString(), technicians: free.length });
      }
      return { date, closed: false, slots, reason: slots.length ? undefined : techs.length ? 'Fully booked' : 'No technician available' };
    });
    return { ...base, days };
  }

  private freeTechnicians(techs: TechWindow[], start: number, end: number, buffer: number, date: string) {
    const block = { start: start - minutes(buffer), end: end + minutes(buffer) };
    return techs
      .filter((t) => (t.jobsByDay.get(date) ?? 0) < t.maxJobsPerDay && !t.busy.some((b) => overlaps(b, block)))
      .sort((a, b) => (a.jobsByDay.get(date) ?? 0) - (b.jobsByDay.get(date) ?? 0));
  }

  /**
   * Validate and reserve a slot. Must be called inside a transaction.
   * Returns the technician and appointment times. Throws 409 if the slot is gone.
   */
  async reserve(
    tx: Tx,
    businessId: string,
    args: { serviceId: string; serviceMethod: ServiceMethod; island?: string; start: Date; technicianId?: string; ignoreHours?: boolean; ignoreAppointmentId?: string },
    now = new Date(),
  ) {
    // Serialise bookings per business: the slot check below then sees every committed booking.
    await tx.$queryRaw`SELECT id FROM \`Business\` WHERE id = ${businessId} FOR UPDATE`;
    const ctx = await this.loadContext(businessId, args.serviceId, args.serviceMethod, args.island, tx);
    const { service, tz } = ctx;
    const start = args.start.getTime();
    const end = start + minutes(service.durationMinutes);
    const date = zonedDateString(args.start, tz);

    if (!args.ignoreHours) {
      if (service.bookingSuspended) throw conflict('Online booking for this service is temporarily suspended');
      if (start < now.getTime() + ctx.leadMs) throw conflict('This time is too soon. Please choose a later slot.');
      if (date > addDays(zonedDateString(now, tz), ctx.maxDaysAhead)) throw badRequest('This date is too far ahead');
      const holiday = await tx.holiday.findFirst({ where: { businessId, date: dateOnly(date) } });
      const wh = await tx.workingHours.findFirst({ where: { businessId, weekday: weekdayOf(date) } });
      if (holiday || !wh || wh.isClosed) throw conflict('The workshop is closed on this day');
      const open = zonedToUtc(date, wh.opensAt, tz).getTime();
      const close = zonedToUtc(date, wh.closesAt, tz).getTime();
      if (start < open || end > close) throw conflict('This time is outside working hours');
      if ((start - open) % minutes(ctx.slotMinutes) !== 0) throw badRequest('Invalid slot time');
    }

    const techs = await this.loadTechnicians(
      businessId,
      args.technicianId ? [] : service.skills.map((s) => s.skillId),
      args.serviceMethod,
      new Date(start - minutes(ctx.buffer + 24 * 60)),
      new Date(end + minutes(ctx.buffer + 24 * 60)),
      tz,
      tx,
      args.technicianId ? [args.technicianId] : undefined,
    );
    if (args.ignoreAppointmentId) {
      // When moving an appointment, its own current block must not count against it.
      const own = await tx.appointment.findUnique({ where: { id: args.ignoreAppointmentId } });
      if (own?.technicianId) {
        const t = techs.find((x) => x.id === own.technicianId);
        if (t) {
          t.busy = t.busy.filter((b) => !(b.start === own.blockStart.getTime() && b.end === own.blockEnd.getTime()));
          const d = zonedDateString(own.startsAt, tz);
          t.jobsByDay.set(d, Math.max(0, (t.jobsByDay.get(d) ?? 1) - 1));
        }
      }
    }
    const free = this.freeTechnicians(techs, start, end, ctx.buffer, date);
    if (!free.length) {
      throw conflict(args.technicianId ? 'This technician is not available at that time' : 'That time slot has just been taken. Please choose another.');
    }
    return {
      technicianId: free[0]!.id,
      startsAt: new Date(start),
      endsAt: new Date(end),
      blockStart: new Date(start - minutes(ctx.buffer)),
      blockEnd: new Date(end + minutes(ctx.buffer)),
      service,
    };
  }
}
