import { z } from 'zod';

const bool = z
  .string()
  .optional()
  .transform((v) => v === 'true' || v === '1');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1),
  /** Secret used to sign access tokens. Generate with: openssl rand -base64 48 */
  JWT_SECRET: z.string().min(32),
  ACCESS_TOKEN_TTL_MIN: z.coerce.number().default(15),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().default(30),
  /** Comma-separated browser origins allowed to call the API with cookies. */
  WEB_ORIGINS: z.string().default('http://localhost:3000'),
  /** Public URL of the web app (used in emails, QR codes). */
  PUBLIC_WEB_URL: z.string().default('http://localhost:3000'),
  COOKIE_SECURE: bool,
  COOKIE_DOMAIN: z.string().optional(),
  DEFAULT_BUSINESS_SLUG: z.string().default('call-to-fix'),
  // File storage
  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  STORAGE_LOCAL_DIR: z.string().default('./uploads'),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().optional(),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  MAX_IMAGE_MB: z.coerce.number().default(10),
  MAX_VIDEO_MB: z.coerce.number().default(50),
  // Email
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_SECURE: bool,
  MAIL_FROM: z.string().default('CALL TO FIX <no-reply@calltofix.mv>'),
  // WhatsApp Business Cloud API (Meta)
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  WHATSAPP_ACCESS_TOKEN: z.string().optional(),
  WHATSAPP_API_VERSION: z.string().default('v23.0'),
  WHATSAPP_TEMPLATE_LANG: z.string().default('en'),
  /** Disable background jobs (tests, or when running several API replicas). */
  DISABLE_SCHEDULER: bool,
  RATE_LIMIT_PER_MIN: z.coerce.number().default(300),
  AUTH_RATE_LIMIT_PER_MIN: z.coerce.number().default(10),
});

export type AppConfig = z.infer<typeof schema>;

let cached: AppConfig | undefined;

export function config(): AppConfig {
  if (!cached) {
    const parsed = schema.safeParse(process.env);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');
      throw new Error(`Invalid environment configuration:\n${issues}`);
    }
    cached = parsed.data;
  }
  return cached;
}

export function resetConfigForTests() {
  cached = undefined;
}
