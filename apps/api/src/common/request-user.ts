import type { PermissionKey } from '@ctf/shared';

export interface RequestUser {
  id: string;
  businessId: string;
  kind: 'STAFF' | 'CUSTOMER';
  name: string;
  email: string;
  roles: string[];
  permissions: Set<PermissionKey>;
  /** Present when the user is a customer. */
  customerId: string | null;
  /** Present when the user is a technician. */
  technicianId: string | null;
  ip?: string;
  userAgent?: string;
}

export function hasPermission(user: RequestUser | undefined, p: PermissionKey) {
  return !!user && user.permissions.has(p);
}
