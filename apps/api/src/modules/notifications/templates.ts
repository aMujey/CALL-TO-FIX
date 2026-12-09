/**
 * Default notification templates, seeded into NotificationTemplate and editable in Settings.
 * Placeholders use {{name}}. Every template gets {{businessName}} and {{link}}.
 */
export interface DefaultTemplate {
  event: string;
  title: string;
  subject: string;
  body: string;
  /** Notify workshop staff (in-app) instead of / as well as the customer. */
  staffPermission?: string;
  customer?: boolean;
}

export const DEFAULT_TEMPLATES: DefaultTemplate[] = [
  { event: 'account.registered', title: 'Account registration', customer: true, subject: 'Welcome to {{businessName}}', body: 'Hello {{customerName}}, your account has been created. Your customer ID is {{customerCode}}. You can now register your equipment and request services.' },
  { event: 'account.password_reset', title: 'Password reset', customer: true, subject: 'Reset your {{businessName}} password', body: 'Hello {{name}}, use this link to reset your password. It expires in 1 hour: {{resetLink}}. If you did not request this, ignore this message.' },
  { event: 'request.received', title: 'Service request received', customer: true, subject: 'Service request {{requestNumber}} received', body: 'Hello {{customerName}}, we have received your service request {{requestNumber}} for {{equipmentName}} ({{serviceName}}). {{nextStep}}' },
  { event: 'request.new_for_staff', title: 'New service request (staff)', staffPermission: 'requests.manage', subject: 'New service request {{requestNumber}}', body: '{{customerName}} submitted {{requestNumber}}: {{serviceName}} for {{equipmentName}}. Booking: {{bookingMethod}}.' },
  { event: 'appointment.confirmed', title: 'Appointment confirmed', customer: true, subject: 'Appointment {{appointmentNumber}} confirmed', body: 'Hello {{customerName}}, your appointment for {{serviceName}} is confirmed for {{appointmentTime}} ({{serviceMethod}}). Reference: {{requestNumber}}.' },
  { event: 'appointment.proposed', title: 'Appointment proposed', customer: true, subject: 'Please confirm your appointment time', body: 'Hello {{customerName}}, we have proposed {{appointmentTime}} for {{serviceName}} ({{requestNumber}}). Please accept or decline it in your portal.' },
  { event: 'appointment.rescheduled', title: 'Appointment rescheduled', customer: true, subject: 'Appointment rescheduled', body: 'Hello {{customerName}}, your appointment for {{serviceName}} has been moved to {{appointmentTime}}. Reference: {{requestNumber}}.' },
  { event: 'appointment.customer_response', title: 'Customer responded to proposal (staff)', staffPermission: 'requests.manage', subject: '{{customerName}} {{response}} the proposed time', body: '{{customerName}} {{response}} the proposed appointment for {{requestNumber}}.' },
  { event: 'request.rejected', title: 'Service request declined', customer: true, subject: 'Update on {{requestNumber}}', body: 'Hello {{customerName}}, unfortunately we cannot take on request {{requestNumber}}. Reason: {{reason}}. Please contact us for help.' },
  { event: 'job.technician_assigned', title: 'Technician assigned', customer: true, subject: 'Technician assigned to {{jobNumber}}', body: 'Hello {{customerName}}, {{technicianName}} has been assigned to your job {{jobNumber}} ({{equipmentName}}).' },
  { event: 'job.assigned_to_technician', title: 'New job assigned (technician)', subject: 'New job {{jobNumber}}', body: 'You have been assigned job {{jobNumber}}: {{serviceName}} for {{customerName}}.' },
  { event: 'job.equipment_received', title: 'Equipment received', customer: true, subject: 'We have received your {{equipmentName}}', body: 'Hello {{customerName}}, we have received your {{equipmentName}}. Job card: {{jobNumber}}. We will keep you updated.' },
  { event: 'job.inspection_completed', title: 'Inspection completed', customer: true, subject: 'Inspection completed for {{jobNumber}}', body: 'Hello {{customerName}}, the inspection of your {{equipmentName}} is complete. {{summary}}' },
  { event: 'quotation.issued', title: 'Quotation issued', customer: true, subject: 'Quotation {{quotationNumber}} for your approval', body: 'Hello {{customerName}}, quotation {{quotationNumber}} (v{{version}}) for {{equipmentName}} totals {{total}}. Please review and approve it in your portal.' },
  { event: 'quotation.responded', title: 'Customer responded to quotation (staff)', staffPermission: 'quotations.write', subject: 'Quotation {{quotationNumber}} {{response}}', body: '{{customerName}} {{response}} quotation {{quotationNumber}} v{{version}}. {{remarks}}' },
  { event: 'quotation.approved', title: 'Quotation approved', customer: true, subject: 'Thank you for approving {{quotationNumber}}', body: 'Hello {{customerName}}, thank you for approving quotation {{quotationNumber}}. We will proceed with the repair.' },
  { event: 'job.repair_started', title: 'Repair started', customer: true, subject: 'Repair started on {{equipmentName}}', body: 'Hello {{customerName}}, work has started on your {{equipmentName}} (job {{jobNumber}}).' },
  { event: 'job.parts_delay', title: 'Spare parts delay', customer: true, subject: 'Waiting for spare parts – {{jobNumber}}', body: 'Hello {{customerName}}, job {{jobNumber}} is waiting for spare parts. {{note}} We will update you as soon as they arrive.' },
  { event: 'job.repair_completed', title: 'Repair completed', customer: true, subject: 'Repair completed – {{jobNumber}}', body: 'Hello {{customerName}}, the repair of your {{equipmentName}} is complete and going through final checks.' },
  { event: 'job.ready', title: 'Equipment ready', customer: true, subject: 'Your {{equipmentName}} is ready', body: 'Hello {{customerName}}, your {{equipmentName}} is ready for collection/delivery (job {{jobNumber}}).' },
  { event: 'job.quality_pending', title: 'Job awaiting quality check (staff)', staffPermission: 'jobs.quality', subject: 'Quality check needed – {{jobNumber}}', body: 'Job {{jobNumber}} ({{equipmentName}}) has been submitted for quality approval.' },
  { event: 'invoice.issued', title: 'Invoice issued', customer: true, subject: 'Invoice {{invoiceNumber}}', body: 'Hello {{customerName}}, invoice {{invoiceNumber}} for {{total}} has been issued. Balance due: {{balance}}.' },
  { event: 'payment.received', title: 'Payment received', customer: true, subject: 'Payment received – {{receiptNumber}}', body: 'Hello {{customerName}}, we received {{amount}} for invoice {{invoiceNumber}}. Receipt: {{receiptNumber}}. Balance: {{balance}}.' },
  { event: 'warranty.expiring', title: 'Warranty expiry approaching', customer: true, subject: 'Warranty ending soon for {{equipmentName}}', body: 'Hello {{customerName}}, the {{warrantyType}} warranty on your {{equipmentName}} ends on {{endsOn}}.' },
  { event: 'warranty.claim_flagged', title: 'Possible warranty claim (staff)', staffPermission: 'warranties.manage', subject: 'Possible warranty claim on {{requestNumber}}', body: 'Request {{requestNumber}} for {{equipmentName}} may be covered by an active warranty (ends {{endsOn}}). Please review after inspection.' },
  { event: 'maintenance.due', title: 'Maintenance due', customer: true, subject: '{{serviceName}} due for {{equipmentName}}', body: 'Hello {{customerName}}, {{serviceName}} for your {{equipmentName}} is due {{dueText}}. Book it in one tap from your portal.' },
  { event: 'contact.message', title: 'Website contact form (staff)', staffPermission: 'customers.read', subject: 'New message from {{name}}', body: '{{name}} ({{contact}}) wrote: {{message}}' },
];

export function render(template: string, vars: Record<string, unknown>): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => {
    const v = vars[k];
    return v === undefined || v === null ? '' : String(v);
  }).replace(/\s+\./g, '.').trim();
}
