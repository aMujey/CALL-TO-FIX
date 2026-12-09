import { z } from 'zod';

/** Maldivian mobile numbers are 7 digits; allow international format too. */
export const phoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ''))
  .pipe(z.string().regex(/^\+?\d{7,15}$/, 'Enter a valid phone number'));

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address'));

export const passwordSchema = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(128)
  .regex(/[A-Za-z]/, 'Include at least one letter')
  .regex(/\d/, 'Include at least one number');

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(120),
  mobile: phoneSchema,
  email: emailSchema,
  address: z.string().trim().max(300).optional().default(''),
  island: z.string().trim().min(1, 'Select your island / location').max(120),
  customerType: z.enum(['INDIVIDUAL', 'COMPANY']).default('INDIVIDUAL'),
  companyName: z.string().trim().max(160).optional(),
  password: passwordSchema,
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  /** Email or mobile number. */
  identifier: z.string().trim().min(3).max(160),
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({ email: emailSchema });
export const resetPasswordSchema = z.object({ token: z.string().min(20).max(200), password: passwordSchema });
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1), newPassword: passwordSchema });

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  mobile: phoneSchema.optional(),
  email: emailSchema.optional(),
  address: z.string().trim().max(300).optional(),
  island: z.string().trim().min(1).max(120).optional(),
  customerType: z.enum(['INDIVIDUAL', 'COMPANY']).optional(),
  companyName: z.string().trim().max(160).nullable().optional(),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(120).optional(),
});
export type Pagination = z.infer<typeof paginationSchema>;

/** Admin-defined custom field definition for an equipment category. */
export const fieldDefinitionSchema = z.object({
  key: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,40}$/),
  label: z.string().min(1).max(80),
  type: z.enum(['text', 'number', 'date', 'select', 'boolean']),
  required: z.boolean().default(false),
  options: z.array(z.string().max(80)).optional(),
  unit: z.string().max(20).optional(),
});
export type FieldDefinition = z.infer<typeof fieldDefinitionSchema>;

/** Validate custom field values against definitions; returns cleaned values. */
export function validateCustomFields(defs: FieldDefinition[], values: Record<string, unknown> | undefined) {
  const out: Record<string, string | number | boolean | null> = {};
  const errors: Record<string, string> = {};
  const input = values ?? {};
  for (const d of defs) {
    const raw = input[d.key];
    const empty = raw === undefined || raw === null || raw === '';
    if (empty) {
      if (d.required) errors[d.key] = `${d.label} is required`;
      continue;
    }
    switch (d.type) {
      case 'number': {
        const n = Number(raw);
        if (!Number.isFinite(n)) errors[d.key] = `${d.label} must be a number`;
        else out[d.key] = n;
        break;
      }
      case 'boolean':
        out[d.key] = raw === true || raw === 'true';
        break;
      case 'date': {
        const s = String(raw);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s))) errors[d.key] = `${d.label} must be a date`;
        else out[d.key] = s;
        break;
      }
      case 'select': {
        const s = String(raw);
        if (d.options && !d.options.includes(s)) errors[d.key] = `${d.label} has an invalid option`;
        else out[d.key] = s;
        break;
      }
      default:
        out[d.key] = String(raw).slice(0, 300);
    }
  }
  return { values: out, errors, valid: Object.keys(errors).length === 0 };
}

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

export const equipmentSchema = z.object({
  categoryId: z.string().uuid(),
  typeId: z.string().uuid().optional().nullable(),
  name: z.string().trim().max(120).optional(),
  brand: z.string().trim().max(80).optional().default(''),
  model: z.string().trim().max(80).optional().default(''),
  serialNumber: z.string().trim().max(80).optional().default(''),
  purchaseDate: dateOnly.optional().nullable(),
  installationDate: dateOnly.optional().nullable(),
  warrantyExpiry: dateOnly.optional().nullable(),
  location: z.string().trim().max(200).optional().default(''),
  remarks: z.string().trim().max(1000).optional().default(''),
  customFields: z.record(z.string(), z.unknown()).optional().default({}),
});
export type EquipmentInput = z.infer<typeof equipmentSchema>;

export const ServiceMethod = z.enum(['WORKSHOP', 'ON_SITE', 'PICKUP_DELIVERY']);
export const BookingMethod = z.enum(['AUTOMATIC', 'CONFIRMATION_REQUIRED', 'REQUEST_ONLY', 'EMERGENCY']);

export const serviceRequestSchema = z.object({
  equipmentId: z.string().uuid(),
  serviceId: z.string().uuid(),
  problemDescription: z.string().trim().min(5, 'Please describe the problem').max(3000),
  preferredDate: dateOnly.optional().nullable(),
  preferredTime: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(),
  serviceMethod: ServiceMethod,
  serviceLocation: z.string().trim().max(300).optional().default(''),
  comments: z.string().trim().max(2000).optional().default(''),
  /** For automatic booking: the slot the customer picked (ISO start time). */
  slotStart: z.iso.datetime({ offset: true }).optional(),
  attachmentIds: z.array(z.string().uuid()).max(10).optional().default([]),
});
export type ServiceRequestInput = z.infer<typeof serviceRequestSchema>;

export const availabilityQuerySchema = z.object({
  serviceId: z.string().uuid(),
  from: dateOnly,
  days: z.coerce.number().int().min(1).max(31).default(7),
  serviceMethod: ServiceMethod.default('WORKSHOP'),
  island: z.string().max(120).optional(),
});
