import { Injectable } from '@nestjs/common';
import type { JobCardStatus as JCS } from '@ctf/shared';
import type { RequestUser } from '../../common/request-user.js';
import type { Tx } from '../../core/prisma.service.js';

/**
 * Side effects of job status changes that belong to other modules
 * (warranties, maintenance schedules, stock). Runs inside the status-change
 * transaction so everything commits or rolls back together.
 * Stage 5 adds warranty creation and maintenance scheduling on DELIVERED.
 */
@Injectable()
export class JobHooks {
  private readonly handlers: ((tx: Tx, user: RequestUser, jobId: string, from: JCS, to: JCS) => Promise<void>)[] = [];

  register(handler: (tx: Tx, user: RequestUser, jobId: string, from: JCS, to: JCS) => Promise<void>) {
    this.handlers.push(handler);
  }

  async onStatusChanged(tx: Tx, user: RequestUser, jobId: string, from: JCS, to: JCS) {
    if (to === 'CANCELLED') {
      // A cancelled job frees any appointment still blocking a technician.
      const job = await tx.jobCard.findUniqueOrThrow({ where: { id: jobId }, select: { serviceRequestId: true } });
      if (job.serviceRequestId) {
        await tx.appointment.updateMany({ where: { serviceRequestId: job.serviceRequestId, status: { in: ['PROPOSED', 'CONFIRMED', 'CHECKED_IN'] } }, data: { status: 'CANCELLED' } });
      }
    }
    if (to === 'DELIVERED' || to === 'CLOSED') {
      const job = await tx.jobCard.findUniqueOrThrow({ where: { id: jobId }, select: { serviceRequestId: true } });
      if (job.serviceRequestId) {
        await tx.appointment.updateMany({ where: { serviceRequestId: job.serviceRequestId, status: 'CHECKED_IN' }, data: { status: 'COMPLETED' } });
      }
    }
    for (const h of this.handlers) await h(tx, user, jobId, from, to);
  }
}
