/**
 * Permission catalogue. Keys are stable; roles map to sets of keys and are editable by admins.
 * The API checks permissions on every protected endpoint (never rely on hidden buttons).
 */
export const PERMISSIONS = {
  'dashboard.view': 'View workshop dashboard',
  'customers.read': 'View customers',
  'customers.write': 'Create and edit customers',
  'equipment.read': 'View all equipment',
  'equipment.write': 'Create and edit equipment',
  'requests.read': 'View service requests',
  'requests.manage': 'Accept, reject, assign and reschedule requests',
  'appointments.read': 'View appointment calendar',
  'appointments.manage': 'Create and move appointments',
  'jobs.read': 'View all job cards',
  'jobs.manage': 'Create job cards, assign technicians, change status',
  'jobs.work': 'Work on assigned jobs (technician)',
  'jobs.quality': 'Approve quality checks',
  'inspections.configure': 'Configure inspection checklists',
  'quotations.read': 'View quotations',
  'quotations.write': 'Prepare and send quotations',
  'inventory.read': 'View inventory',
  'inventory.write': 'Manage inventory items',
  'inventory.adjust': 'Adjust stock (damage, corrections)',
  'purchases.manage': 'Record purchases and receive stock',
  'invoices.read': 'View invoices',
  'invoices.write': 'Create and issue invoices',
  'invoices.void': 'Void invoices',
  'payments.record': 'Record payments',
  'payments.correct': 'Correct payments and record refunds',
  'warranties.manage': 'Manage warranties and claims',
  'maintenance.manage': 'Manage maintenance schedules',
  'technicians.manage': 'Manage technician profiles, skills and availability',
  'reports.service': 'Service reports',
  'reports.financial': 'Financial reports',
  'reports.inventory': 'Inventory reports',
  'reports.technician': 'Technician reports',
  'settings.manage': 'Change business settings and catalogue',
  'users.manage': 'Manage staff users and roles',
  'audit.read': 'View audit log',
  'notifications.manage': 'Manage notification templates',
} as const;
export type PermissionKey = keyof typeof PERMISSIONS;

const ALL = Object.keys(PERMISSIONS) as PermissionKey[];

export const DEFAULT_ROLES: Record<string, { name: string; staff: boolean; permissions: PermissionKey[] }> = {
  OWNER: { name: 'Owner', staff: true, permissions: ALL },
  ADMIN: { name: 'Administrator', staff: true, permissions: ALL },
  MANAGER: {
    name: 'Manager',
    staff: true,
    permissions: ALL.filter((p) => !['users.manage', 'invoices.void', 'payments.correct'].includes(p)),
  },
  RECEPTIONIST: {
    name: 'Receptionist',
    staff: true,
    permissions: [
      'dashboard.view', 'customers.read', 'customers.write', 'equipment.read', 'equipment.write',
      'requests.read', 'requests.manage', 'appointments.read', 'appointments.manage',
      'jobs.read', 'jobs.manage', 'quotations.read', 'quotations.write', 'inventory.read',
      'invoices.read', 'invoices.write', 'payments.record', 'warranties.manage', 'maintenance.manage',
      'reports.service',
    ],
  },
  TECHNICIAN: {
    name: 'Technician',
    staff: true,
    permissions: ['jobs.work', 'inventory.read'],
  },
  ACCOUNTANT: {
    name: 'Accountant',
    staff: true,
    permissions: [
      'dashboard.view', 'customers.read', 'invoices.read', 'invoices.write', 'invoices.void',
      'payments.record', 'payments.correct', 'quotations.read', 'inventory.read', 'purchases.manage',
      'reports.financial', 'reports.inventory', 'audit.read',
    ],
  },
  CUSTOMER: { name: 'Customer', staff: false, permissions: [] },
};
