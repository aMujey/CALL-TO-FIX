/**
 * Idempotent reference-data seed: business, roles/permissions, catalogue, schedules,
 * templates. Contains NO customer or transactional sample data.
 * Safe to run on every deploy: existing rows are left as configured by the admin.
 */
import { DEFAULT_ROLES, PERMISSIONS, type FieldDefinition } from '@ctf/shared';
import type { PrismaClient } from '../generated/prisma/client.js';
import { DEFAULT_TEMPLATES } from '../modules/notifications/templates.js';

type Cat = {
  slug: string;
  name: string;
  icon: string;
  description: string;
  meterType?: 'NONE' | 'MILEAGE_KM' | 'RUNNING_HOURS';
  types: string[];
  fields: FieldDefinition[];
  inspection: { section: string; label: string; type: 'PASS_FAIL' | 'NORMAL_ABNORMAL' | 'NUMBER' | 'TEXT' | 'PHOTO'; unit?: string }[];
  services: {
    name: string;
    description: string;
    minutes: number;
    priceType?: 'FIXED' | 'FROM' | 'ON_INSPECTION';
    price?: number;
    booking?: 'AUTOMATIC' | 'CONFIRMATION_REQUIRED' | 'REQUEST_ONLY' | 'EMERGENCY';
    methods?: ('WORKSHOP' | 'ON_SITE' | 'PICKUP_DELIVERY')[];
    warrantyDays?: number;
    maintenance?: { type: 'DAYS' | 'MONTHS' | 'MILEAGE_KM' | 'RUNNING_HOURS'; value: number };
  }[];
};

const f = (key: string, label: string, type: FieldDefinition['type'], extra: Partial<FieldDefinition> = {}): FieldDefinition => ({
  key, label, type, required: false, ...extra,
});

export const CATALOGUE: Cat[] = [
  {
    slug: 'motorbikes', name: 'Motorbikes & Scooters', icon: 'bike', meterType: 'MILEAGE_KM',
    description: 'Servicing and repairs for motorbikes and scooters.',
    types: ['Scooter', 'Motorbike', 'Electric scooter'],
    fields: [
      f('registrationNumber', 'Registration number', 'text', { required: true }),
      f('engineNumber', 'Engine number', 'text'),
      f('chassisNumber', 'Chassis number', 'text'),
      f('modelYear', 'Model year', 'number'),
      f('mileage', 'Current mileage', 'number', { unit: 'km' }),
    ],
    inspection: [
      { section: 'Engine', label: 'Engine condition', type: 'NORMAL_ABNORMAL' },
      { section: 'Engine', label: 'Oil condition', type: 'NORMAL_ABNORMAL' },
      { section: 'Brakes', label: 'Front brake', type: 'PASS_FAIL' },
      { section: 'Brakes', label: 'Rear brake', type: 'PASS_FAIL' },
      { section: 'Tyres', label: 'Front tyre tread', type: 'NUMBER', unit: 'mm' },
      { section: 'Tyres', label: 'Rear tyre tread', type: 'NUMBER', unit: 'mm' },
      { section: 'Electrical', label: 'Battery voltage', type: 'NUMBER', unit: 'V' },
      { section: 'Electrical', label: 'Lights and horn', type: 'PASS_FAIL' },
      { section: 'Transmission', label: 'Transmission / belt / chain', type: 'NORMAL_ABNORMAL' },
      { section: 'General', label: 'Technician notes', type: 'TEXT' },
    ],
    services: [
      { name: 'General servicing', description: 'Full periodic service: oil, filters, brakes, chain/belt and safety check.', minutes: 90, priceType: 'FROM', price: 35000, booking: 'AUTOMATIC', warrantyDays: 30, maintenance: { type: 'MILEAGE_KM', value: 3000 } },
      { name: 'Oil change', description: 'Engine oil and oil filter replacement.', minutes: 30, priceType: 'FROM', price: 15000, booking: 'AUTOMATIC' },
      { name: 'Brake servicing', description: 'Brake pads, shoes, fluid and adjustment.', minutes: 60, priceType: 'FROM', price: 20000, booking: 'AUTOMATIC', warrantyDays: 30 },
      { name: 'Battery replacement', description: 'Battery test and replacement.', minutes: 30, priceType: 'FROM', price: 10000, booking: 'AUTOMATIC', methods: ['WORKSHOP', 'ON_SITE'] },
      { name: 'Tyre replacement', description: 'Tyre and tube replacement and balancing.', minutes: 45, priceType: 'FROM', price: 10000, booking: 'AUTOMATIC' },
      { name: 'Engine troubleshooting', description: 'Diagnosis of starting, power, noise or smoke problems.', minutes: 120, booking: 'CONFIRMATION_REQUIRED' },
      { name: 'Electrical repairs', description: 'Wiring, lights, starter, charging system.', minutes: 120, booking: 'CONFIRMATION_REQUIRED' },
      { name: 'Transmission repairs', description: 'CVT, clutch, chain and sprocket repairs.', minutes: 180, booking: 'CONFIRMATION_REQUIRED' },
      { name: 'Other mechanical repairs', description: 'Any other mechanical issue.', minutes: 120, booking: 'REQUEST_ONLY' },
    ],
  },
  {
    slug: 'air-conditioners', name: 'Air Conditioning', icon: 'air-vent',
    description: 'AC servicing, repairs and installation for homes and businesses.',
    types: ['Split', 'Cassette', 'Window', 'Ducted', 'Portable', 'VRF'],
    fields: [
      f('capacityBtu', 'Capacity (BTU)', 'number', { required: true, unit: 'BTU' }),
      f('acType', 'AC type', 'select', { options: ['Split', 'Cassette', 'Window', 'Ducted', 'Portable', 'VRF', 'Inverter split'] }),
      f('refrigerantType', 'Refrigerant type', 'select', { options: ['R32', 'R410A', 'R22', 'R134a', 'Other'] }),
      f('installationLocation', 'Installation location', 'text'),
    ],
    inspection: [
      { section: 'Performance', label: 'Cooling performance', type: 'NORMAL_ABNORMAL' },
      { section: 'Performance', label: 'Supply air temperature', type: 'NUMBER', unit: '°C' },
      { section: 'Refrigerant', label: 'Refrigerant pressure', type: 'NUMBER', unit: 'psi' },
      { section: 'Indoor unit', label: 'Filters', type: 'NORMAL_ABNORMAL' },
      { section: 'Indoor unit', label: 'Evaporator coil', type: 'NORMAL_ABNORMAL' },
      { section: 'Outdoor unit', label: 'Condenser coil', type: 'NORMAL_ABNORMAL' },
      { section: 'Outdoor unit', label: 'Compressor', type: 'PASS_FAIL' },
      { section: 'Drainage', label: 'Drain line', type: 'PASS_FAIL' },
      { section: 'Electrical', label: 'Electrical components', type: 'PASS_FAIL' },
      { section: 'Electrical', label: 'Running current', type: 'NUMBER', unit: 'A' },
      { section: 'General', label: 'Technician notes', type: 'TEXT' },
    ],
    services: [
      { name: 'AC general servicing', description: 'Filter cleaning, coil wash, drain check and performance test.', minutes: 60, priceType: 'FROM', price: 40000, booking: 'AUTOMATIC', methods: ['ON_SITE'], warrantyDays: 30, maintenance: { type: 'MONTHS', value: 3 } },
      { name: 'AC filter cleaning', description: 'Quick filter clean for better airflow.', minutes: 30, priceType: 'FIXED', price: 20000, booking: 'AUTOMATIC', methods: ['ON_SITE'] },
      { name: 'AC chemical cleaning', description: 'Deep chemical wash of indoor and outdoor coils.', minutes: 120, priceType: 'FROM', price: 75000, booking: 'AUTOMATIC', methods: ['ON_SITE'], warrantyDays: 30 },
      { name: 'Gas charging', description: 'Refrigerant top-up after leak check.', minutes: 60, priceType: 'ON_INSPECTION', booking: 'CONFIRMATION_REQUIRED', methods: ['ON_SITE'], warrantyDays: 30 },
      { name: 'Refrigerant leak detection', description: 'Locate and report refrigerant leaks.', minutes: 90, booking: 'CONFIRMATION_REQUIRED', methods: ['ON_SITE'] },
      { name: 'Compressor replacement', description: 'Compressor diagnosis and replacement.', minutes: 240, booking: 'CONFIRMATION_REQUIRED', methods: ['ON_SITE', 'WORKSHOP'], warrantyDays: 90 },
      { name: 'AC electrical troubleshooting', description: 'PCB, capacitor, sensor and wiring faults.', minutes: 90, booking: 'CONFIRMATION_REQUIRED', methods: ['ON_SITE'] },
      { name: 'AC installation', description: 'New or relocated AC installation.', minutes: 240, booking: 'CONFIRMATION_REQUIRED', methods: ['ON_SITE'], warrantyDays: 90 },
      { name: 'AC preventive maintenance', description: 'Scheduled maintenance visit.', minutes: 60, priceType: 'FROM', price: 40000, booking: 'AUTOMATIC', methods: ['ON_SITE'] },
      { name: 'AC emergency breakdown', description: 'Urgent breakdown call-out.', minutes: 90, booking: 'EMERGENCY', methods: ['ON_SITE'] },
    ],
  },
  {
    slug: 'washing-machines', name: 'Washing Machines & Dryers', icon: 'washing-machine',
    description: 'Repairs and servicing for washing machines and dryers.',
    types: ['Front load washer', 'Top load washer', 'Washer dryer', 'Tumble dryer'],
    fields: [
      f('capacityKg', 'Capacity (kg)', 'number', { unit: 'kg' }),
      f('loadType', 'Front load / Top load', 'select', { options: ['Front load', 'Top load'] }),
    ],
    inspection: [
      { section: 'Supply', label: 'Power supply', type: 'PASS_FAIL' },
      { section: 'Supply', label: 'Water inlet', type: 'PASS_FAIL' },
      { section: 'Mechanical', label: 'Drainage', type: 'PASS_FAIL' },
      { section: 'Mechanical', label: 'Motor', type: 'NORMAL_ABNORMAL' },
      { section: 'Mechanical', label: 'Drum', type: 'NORMAL_ABNORMAL' },
      { section: 'Mechanical', label: 'Bearings', type: 'NORMAL_ABNORMAL' },
      { section: 'Electronics', label: 'Control board', type: 'PASS_FAIL' },
      { section: 'General', label: 'Leakage', type: 'PASS_FAIL' },
      { section: 'General', label: 'Technician notes', type: 'TEXT' },
    ],
    services: [
      { name: 'Washing machine inspection', description: 'General inspection and fault diagnosis.', minutes: 60, priceType: 'FIXED', price: 25000, booking: 'AUTOMATIC', methods: ['ON_SITE', 'WORKSHOP'] },
      { name: 'Drainage problem repair', description: 'Blocked drain, pump or hose problems.', minutes: 60, booking: 'CONFIRMATION_REQUIRED', methods: ['ON_SITE', 'WORKSHOP'] },
      { name: 'Water leakage repair', description: 'Door seal, hose and tub leaks.', minutes: 90, booking: 'CONFIRMATION_REQUIRED', methods: ['ON_SITE', 'WORKSHOP'] },
      { name: 'Motor repair', description: 'Motor diagnosis, brushes and replacement.', minutes: 120, booking: 'CONFIRMATION_REQUIRED', methods: ['WORKSHOP', 'PICKUP_DELIVERY'], warrantyDays: 90 },
      { name: 'Bearing replacement', description: 'Drum bearing and seal replacement.', minutes: 180, booking: 'CONFIRMATION_REQUIRED', methods: ['WORKSHOP', 'PICKUP_DELIVERY'], warrantyDays: 90 },
      { name: 'Control board repair', description: 'PCB diagnosis, repair or replacement.', minutes: 120, booking: 'CONFIRMATION_REQUIRED', methods: ['WORKSHOP', 'PICKUP_DELIVERY'], warrantyDays: 90 },
      { name: 'Pump replacement', description: 'Drain pump replacement.', minutes: 60, priceType: 'FROM', price: 30000, booking: 'CONFIRMATION_REQUIRED', methods: ['ON_SITE', 'WORKSHOP'], warrantyDays: 90 },
      { name: 'Washing machine servicing', description: 'Drum clean, filter clean, hoses and performance check.', minutes: 60, priceType: 'FROM', price: 30000, booking: 'AUTOMATIC', methods: ['ON_SITE'], maintenance: { type: 'MONTHS', value: 6 } },
    ],
  },
  {
    slug: 'home-appliances', name: 'Home Appliances', icon: 'refrigerator',
    description: 'Refrigerators, freezers, water dispensers, dishwashers and other appliances.',
    types: ['Refrigerator', 'Freezer', 'Water dispenser', 'Dishwasher', 'Microwave', 'Other electrical appliance'],
    fields: [f('capacity', 'Capacity', 'text'), f('powerRating', 'Power rating', 'text', { unit: 'W' })],
    inspection: [
      { section: 'General', label: 'Power supply', type: 'PASS_FAIL' },
      { section: 'General', label: 'Operation test', type: 'PASS_FAIL' },
      { section: 'Cooling', label: 'Temperature reading', type: 'NUMBER', unit: '°C' },
      { section: 'General', label: 'Physical condition', type: 'NORMAL_ABNORMAL' },
      { section: 'General', label: 'Technician notes', type: 'TEXT' },
    ],
    services: [
      { name: 'Refrigerator repair', description: 'Cooling, compressor, thermostat and gas problems.', minutes: 120, booking: 'CONFIRMATION_REQUIRED', methods: ['ON_SITE', 'WORKSHOP'], warrantyDays: 30 },
      { name: 'Freezer repair', description: 'Freezer cooling and electrical faults.', minutes: 120, booking: 'CONFIRMATION_REQUIRED', methods: ['ON_SITE', 'WORKSHOP'], warrantyDays: 30 },
      { name: 'Water dispenser service', description: 'Cleaning, cooling and heating repairs.', minutes: 60, priceType: 'FROM', price: 20000, booking: 'AUTOMATIC', methods: ['ON_SITE', 'WORKSHOP'] },
      { name: 'Dishwasher repair', description: 'Drainage, heating and spray arm problems.', minutes: 90, booking: 'CONFIRMATION_REQUIRED', methods: ['ON_SITE'] },
      { name: 'Other appliance repair', description: 'Any other household electrical appliance.', minutes: 60, booking: 'REQUEST_ONLY', methods: ['WORKSHOP', 'ON_SITE', 'PICKUP_DELIVERY'] },
    ],
  },
  {
    slug: 'industrial', name: 'Industrial Equipment', icon: 'factory', meterType: 'RUNNING_HOURS',
    description: 'Pumps, motors, generators and other industrial machinery.',
    types: ['Pump', 'Electric motor', 'Generator', 'Electrical equipment', 'Mechanical equipment', 'Other machinery'],
    fields: [
      f('manufacturer', 'Equipment manufacturer', 'text'),
      f('ratedCapacity', 'Rated capacity', 'text'),
      f('motorRating', 'Motor rating', 'text', { unit: 'kW' }),
      f('operatingHours', 'Operating hours', 'number', { unit: 'h' }),
    ],
    inspection: [
      { section: 'General', label: 'Visual condition', type: 'NORMAL_ABNORMAL' },
      { section: 'Electrical', label: 'Insulation resistance', type: 'NUMBER', unit: 'MΩ' },
      { section: 'Electrical', label: 'Running current', type: 'NUMBER', unit: 'A' },
      { section: 'Mechanical', label: 'Vibration / noise', type: 'NORMAL_ABNORMAL' },
      { section: 'Mechanical', label: 'Bearings', type: 'NORMAL_ABNORMAL' },
      { section: 'Mechanical', label: 'Oil / coolant level', type: 'PASS_FAIL' },
      { section: 'General', label: 'Operating hours reading', type: 'NUMBER', unit: 'h' },
      { section: 'General', label: 'Technician notes', type: 'TEXT' },
    ],
    services: [
      { name: 'Pump repair', description: 'Pump inspection, seal and impeller repairs.', minutes: 180, booking: 'CONFIRMATION_REQUIRED', methods: ['ON_SITE', 'WORKSHOP'], warrantyDays: 90 },
      { name: 'Motor rewinding & repair', description: 'Electric motor testing, rewinding and bearings.', minutes: 240, booking: 'CONFIRMATION_REQUIRED', methods: ['WORKSHOP', 'PICKUP_DELIVERY'], warrantyDays: 90 },
      { name: 'Generator servicing', description: 'Oil, filters, coolant and load test.', minutes: 180, booking: 'CONFIRMATION_REQUIRED', methods: ['ON_SITE'], warrantyDays: 30, maintenance: { type: 'RUNNING_HOURS', value: 250 } },
      { name: 'Electrical equipment repair', description: 'Panels, controls and electrical machinery.', minutes: 180, booking: 'REQUEST_ONLY', methods: ['ON_SITE', 'WORKSHOP'] },
      { name: 'Industrial breakdown call-out', description: 'Emergency response for critical equipment.', minutes: 180, booking: 'EMERGENCY', methods: ['ON_SITE'] },
    ],
  },
];

const slugify = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export async function seedReferenceData(prisma: PrismaClient, slug = 'call-to-fix') {
  const business = await prisma.business.upsert({
    where: { slug },
    update: {},
    create: {
      slug,
      name: 'CALL TO FIX',
      tagline: 'Your Trusted Partner for Repair & Maintenance.',
      phone: '',
      whatsapp: '',
      email: '',
      address: 'Malé, Maldives',
    },
  });
  const businessId = business.id;

  // Permissions and roles
  for (const [key, description] of Object.entries(PERMISSIONS)) {
    await prisma.permission.upsert({ where: { key }, update: { description }, create: { key, description } });
  }
  for (const [key, r] of Object.entries(DEFAULT_ROLES)) {
    const existing = await prisma.role.findUnique({ where: { businessId_key: { businessId, key } } });
    if (existing) continue; // keep admin edits
    await prisma.role.create({
      data: {
        businessId, key, name: r.name, isSystem: true, isStaff: r.staff,
        permissions: { create: r.permissions.map((permissionKey) => ({ permissionKey })) },
      },
    });
  }
  // Owner/Admin always get every permission (new permissions added in later releases).
  for (const key of ['OWNER', 'ADMIN']) {
    const role = await prisma.role.findUniqueOrThrow({ where: { businessId_key: { businessId, key } } });
    await prisma.rolePermission.createMany({
      data: Object.keys(PERMISSIONS).map((permissionKey) => ({ roleId: role.id, permissionKey })),
      skipDuplicates: true,
    });
  }

  // Working hours: Sat–Thu 08:30–17:00 (confirmed by owner 2026-12-09), Friday closed.
  for (let weekday = 0; weekday < 7; weekday++) {
    await prisma.workingHours.upsert({
      where: { businessId_weekday: { businessId, weekday } },
      update: {},
      create: { businessId, weekday, opensAt: '08:30', closesAt: '17:00', isClosed: weekday === 5 },
    });
  }

  const locations = [
    { name: 'Malé', atoll: 'Kaafu', travelBufferMinutes: 30 },
    { name: 'Hulhumalé', atoll: 'Kaafu', travelBufferMinutes: 45 },
    { name: 'Villimalé', atoll: 'Kaafu', travelBufferMinutes: 45 },
    { name: 'Other island', atoll: null, travelBufferMinutes: 120 },
  ];
  for (const [i, l] of locations.entries()) {
    await prisma.location.upsert({
      where: { businessId_name: { businessId, name: l.name } },
      update: {},
      create: { businessId, ...l, sortOrder: i, onSiteAvailable: l.name !== 'Other island' },
    });
  }

  const methods = [
    { code: 'CASH', name: 'Cash' },
    { code: 'BANK_TRANSFER', name: 'Bank transfer' },
    { code: 'CARD', name: 'Card' },
    { code: 'ONLINE', name: 'Online payment' },
    { code: 'OTHER', name: 'Other' },
  ];
  for (const [i, m] of methods.entries()) {
    await prisma.paymentMethod.upsert({
      where: { businessId_code: { businessId, code: m.code } },
      update: {},
      create: { businessId, ...m, sortOrder: i, isActive: m.code !== 'ONLINE' },
    });
  }

  const settings: Record<string, unknown> = {
    'booking.slotMinutes': 30,
    'booking.leadTimeHours': 2,
    'booking.maxDaysAhead': 30,
    'booking.defaultTravelBufferMinutes': 30,
    'quotation.validityDays': 14,
    'warranty.defaultLabourDays': 30,
    'warranty.defaultPartsDays': 90,
    'invoice.dueDays': 7,
    'business.operatingHoursText': 'Saturday – Thursday, 8:30 AM – 5:00 PM',
    'website.testimonialsEnabled': true,
  };
  for (const [key, value] of Object.entries(settings)) {
    await prisma.setting.upsert({ where: { businessId_key: { businessId, key } }, update: {}, create: { businessId, key, value: value as never } });
  }

  // Skills = one per equipment category by default.
  for (const [i, c] of CATALOGUE.entries()) {
    const skill = await prisma.skill.upsert({ where: { businessId_name: { businessId, name: c.name } }, update: {}, create: { businessId, name: c.name } });
    let eqCat = await prisma.equipmentCategory.findUnique({ where: { businessId_slug: { businessId, slug: c.slug } } });
    if (!eqCat) {
      eqCat = await prisma.equipmentCategory.create({
        data: {
          businessId, slug: c.slug, name: c.name, icon: c.icon, description: c.description, sortOrder: i,
          fieldDefinitions: c.fields as never, meterType: c.meterType ?? 'NONE',
          types: { create: c.types.map((name) => ({ businessId, name })) },
        },
      });
      await prisma.inspectionTemplate.create({
        data: {
          businessId, equipmentCategoryId: eqCat.id, name: `${c.name} inspection`,
          items: { create: c.inspection.map((it, idx) => ({ section: it.section, label: it.label, responseType: it.type, unit: it.unit, sortOrder: idx })) },
        },
      });
    }
    let svcCat = await prisma.serviceCategory.findUnique({ where: { businessId_slug: { businessId, slug: c.slug } } });
    if (!svcCat) {
      svcCat = await prisma.serviceCategory.create({
        data: { businessId, slug: c.slug, name: c.name, description: c.description, icon: c.icon, equipmentCategoryId: eqCat.id, sortOrder: i },
      });
    }
    for (const [j, s] of c.services.entries()) {
      const sslug = slugify(`${c.slug}-${s.name}`);
      let svc = await prisma.service.findUnique({ where: { businessId_slug: { businessId, slug: sslug } } });
      if (!svc) {
        svc = await prisma.service.create({
          data: {
            businessId, categoryId: svcCat.id, slug: sslug, name: s.name, description: s.description,
            durationMinutes: s.minutes, priceType: s.priceType ?? 'ON_INSPECTION', price: s.price ?? null,
            bookingMethod: s.booking ?? 'CONFIRMATION_REQUIRED', serviceMethods: s.methods ?? ['WORKSHOP'],
            warrantyDays: s.warrantyDays ?? null, sortOrder: j,
            skills: { create: { skillId: skill.id } },
          },
        });
        if (s.maintenance) {
          await prisma.maintenancePlan.create({
            data: {
              businessId, name: `${s.name} – every ${s.maintenance.value} ${s.maintenance.type.toLowerCase().replace('_', ' ')}`,
              equipmentCategoryId: eqCat.id, serviceId: svc.id, intervalType: s.maintenance.type, intervalValue: s.maintenance.value,
            },
          });
        }
      }
    }
  }

  // Notification templates
  for (const t of DEFAULT_TEMPLATES) {
    for (const channel of ['IN_APP', 'EMAIL'] as const) {
      if (t.staffPermission && channel === 'EMAIL') continue;
      await prisma.notificationTemplate.upsert({
        where: { businessId_event_channel: { businessId, event: t.event, channel } },
        update: {},
        create: { businessId, event: t.event, channel, subject: t.subject, body: t.body },
      });
    }
    // WhatsApp templates must be approved by Meta first; they are created inactive.
    if (t.customer) {
      await prisma.notificationTemplate.upsert({
        where: { businessId_event_channel: { businessId, event: t.event, channel: 'WHATSAPP' } },
        update: {},
        create: { businessId, event: t.event, channel: 'WHATSAPP', subject: '', body: t.body, isActive: false },
      });
    }
  }
  return business;
}
