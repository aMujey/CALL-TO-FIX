import { AuthModule } from './auth/auth.module.js';
import { BookingModule } from './booking/booking.module.js';
import { EquipmentModule } from './equipment/equipment.module.js';
import { FilesModule } from './files/files.controller.js';
import { HealthModule } from './health/health.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { PortalModule } from './portal/portal.controller.js';
import { PublicModule } from './public/public.controller.js';
import { ServiceRequestsModule } from './service-requests/service-requests.module.js';

export const FEATURE_MODULES = [
  HealthModule, AuthModule, NotificationsModule, PublicModule, PortalModule, FilesModule,
  BookingModule, EquipmentModule, ServiceRequestsModule,
];
