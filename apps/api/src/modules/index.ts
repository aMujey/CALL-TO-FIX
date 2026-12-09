import { AuthModule } from './auth/auth.module.js';
import { HealthModule } from './health/health.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';

export const FEATURE_MODULES = [HealthModule, AuthModule, NotificationsModule];
