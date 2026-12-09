/**
 * Controlled status machines (Part 24).
 * The API is the only place transitions are applied; the web app uses these
 * maps only to decide which actions to offer.
 */

export const ServiceRequestStatus = {
  NEW: 'NEW',
  UNDER_REVIEW: 'UNDER_REVIEW',
  ACCEPTED: 'ACCEPTED',
  REJECTED: 'REJECTED',
  APPOINTMENT_PROPOSED: 'APPOINTMENT_PROPOSED',
  APPOINTMENT_CONFIRMED: 'APPOINTMENT_CONFIRMED',
  CONVERTED: 'CONVERTED',
  CANCELLED: 'CANCELLED',
} as const;
export type ServiceRequestStatus = (typeof ServiceRequestStatus)[keyof typeof ServiceRequestStatus];

export const SERVICE_REQUEST_TRANSITIONS: Record<ServiceRequestStatus, ServiceRequestStatus[]> = {
  NEW: ['UNDER_REVIEW', 'ACCEPTED', 'REJECTED', 'APPOINTMENT_PROPOSED', 'APPOINTMENT_CONFIRMED', 'CANCELLED'],
  UNDER_REVIEW: ['ACCEPTED', 'REJECTED', 'APPOINTMENT_PROPOSED', 'APPOINTMENT_CONFIRMED', 'CANCELLED'],
  ACCEPTED: ['APPOINTMENT_PROPOSED', 'APPOINTMENT_CONFIRMED', 'CONVERTED', 'CANCELLED'],
  APPOINTMENT_PROPOSED: ['APPOINTMENT_PROPOSED', 'APPOINTMENT_CONFIRMED', 'UNDER_REVIEW', 'CANCELLED'],
  APPOINTMENT_CONFIRMED: ['APPOINTMENT_PROPOSED', 'APPOINTMENT_CONFIRMED', 'CONVERTED', 'CANCELLED'],
  REJECTED: [],
  CONVERTED: [],
  CANCELLED: [],
};

export const JobCardStatus = {
  EQUIPMENT_RECEIVED: 'EQUIPMENT_RECEIVED',
  AWAITING_INSPECTION: 'AWAITING_INSPECTION',
  INSPECTION_IN_PROGRESS: 'INSPECTION_IN_PROGRESS',
  AWAITING_QUOTATION: 'AWAITING_QUOTATION',
  AWAITING_CUSTOMER_APPROVAL: 'AWAITING_CUSTOMER_APPROVAL',
  AWAITING_SPARE_PARTS: 'AWAITING_SPARE_PARTS',
  REPAIR_IN_PROGRESS: 'REPAIR_IN_PROGRESS',
  TESTING: 'TESTING',
  QUALITY_CHECK: 'QUALITY_CHECK',
  READY_FOR_COLLECTION: 'READY_FOR_COLLECTION',
  DELIVERED: 'DELIVERED',
  CLOSED: 'CLOSED',
  CANCELLED: 'CANCELLED',
} as const;
export type JobCardStatus = (typeof JobCardStatus)[keyof typeof JobCardStatus];

export const JOB_CARD_TRANSITIONS: Record<JobCardStatus, JobCardStatus[]> = {
  EQUIPMENT_RECEIVED: ['AWAITING_INSPECTION', 'CANCELLED'],
  AWAITING_INSPECTION: ['INSPECTION_IN_PROGRESS', 'CANCELLED'],
  INSPECTION_IN_PROGRESS: ['AWAITING_QUOTATION', 'REPAIR_IN_PROGRESS', 'CANCELLED'],
  AWAITING_QUOTATION: ['AWAITING_CUSTOMER_APPROVAL', 'CANCELLED'],
  AWAITING_CUSTOMER_APPROVAL: ['AWAITING_QUOTATION', 'AWAITING_SPARE_PARTS', 'REPAIR_IN_PROGRESS', 'READY_FOR_COLLECTION', 'CANCELLED'],
  AWAITING_SPARE_PARTS: ['REPAIR_IN_PROGRESS', 'CANCELLED'],
  REPAIR_IN_PROGRESS: ['AWAITING_SPARE_PARTS', 'AWAITING_QUOTATION', 'TESTING'],
  TESTING: ['REPAIR_IN_PROGRESS', 'QUALITY_CHECK'],
  QUALITY_CHECK: ['REPAIR_IN_PROGRESS', 'READY_FOR_COLLECTION'],
  READY_FOR_COLLECTION: ['DELIVERED'],
  DELIVERED: ['CLOSED'],
  CLOSED: [],
  CANCELLED: [],
};

export const PaymentStatus = {
  UNPAID: 'UNPAID',
  PARTIALLY_PAID: 'PARTIALLY_PAID',
  PAID: 'PAID',
  REFUNDED: 'REFUNDED',
  CANCELLED: 'CANCELLED',
} as const;
export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export const QuotationStatus = {
  DRAFT: 'DRAFT',
  SENT: 'SENT',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  CLARIFICATION_REQUESTED: 'CLARIFICATION_REQUESTED',
  SUPERSEDED: 'SUPERSEDED',
  EXPIRED: 'EXPIRED',
} as const;
export type QuotationStatus = (typeof QuotationStatus)[keyof typeof QuotationStatus];

export const QUOTATION_TRANSITIONS: Record<QuotationStatus, QuotationStatus[]> = {
  DRAFT: ['SENT', 'SUPERSEDED'],
  SENT: ['APPROVED', 'REJECTED', 'CLARIFICATION_REQUESTED', 'SUPERSEDED', 'EXPIRED'],
  CLARIFICATION_REQUESTED: ['SUPERSEDED', 'SENT'],
  APPROVED: [],
  REJECTED: ['SUPERSEDED'],
  SUPERSEDED: [],
  EXPIRED: ['SUPERSEDED'],
};

export const AppointmentStatus = {
  PROPOSED: 'PROPOSED',
  CONFIRMED: 'CONFIRMED',
  DECLINED: 'DECLINED',
  RESCHEDULED: 'RESCHEDULED',
  CHECKED_IN: 'CHECKED_IN',
  COMPLETED: 'COMPLETED',
  NO_SHOW: 'NO_SHOW',
  CANCELLED: 'CANCELLED',
} as const;
export type AppointmentStatus = (typeof AppointmentStatus)[keyof typeof AppointmentStatus];

/** Appointment statuses that occupy a technician's time. */
export const BLOCKING_APPOINTMENT_STATUSES: AppointmentStatus[] = ['PROPOSED', 'CONFIRMED', 'CHECKED_IN'];

export function canTransition<S extends string>(map: Record<S, S[]>, from: S, to: S): boolean {
  return (map[from] ?? []).includes(to);
}

export const STATUS_LABELS: Record<string, string> = {
  NEW: 'New',
  UNDER_REVIEW: 'Under review',
  ACCEPTED: 'Accepted',
  REJECTED: 'Rejected',
  APPOINTMENT_PROPOSED: 'Appointment proposed',
  APPOINTMENT_CONFIRMED: 'Appointment confirmed',
  CONVERTED: 'Job card created',
  CANCELLED: 'Cancelled',
  EQUIPMENT_RECEIVED: 'Equipment received',
  AWAITING_INSPECTION: 'Awaiting inspection',
  INSPECTION_IN_PROGRESS: 'Inspection in progress',
  AWAITING_QUOTATION: 'Awaiting quotation',
  AWAITING_CUSTOMER_APPROVAL: 'Awaiting customer approval',
  AWAITING_SPARE_PARTS: 'Awaiting spare parts',
  REPAIR_IN_PROGRESS: 'Repair in progress',
  TESTING: 'Testing',
  QUALITY_CHECK: 'Quality check',
  READY_FOR_COLLECTION: 'Ready for collection',
  DELIVERED: 'Delivered',
  CLOSED: 'Closed',
  UNPAID: 'Unpaid',
  PARTIALLY_PAID: 'Partially paid',
  PAID: 'Paid',
  REFUNDED: 'Refunded',
  DRAFT: 'Draft',
  SENT: 'Awaiting approval',
  APPROVED: 'Approved',
  CLARIFICATION_REQUESTED: 'Clarification requested',
  SUPERSEDED: 'Superseded',
  EXPIRED: 'Expired',
  PROPOSED: 'Proposed',
  CONFIRMED: 'Confirmed',
  DECLINED: 'Declined',
  RESCHEDULED: 'Rescheduled',
  CHECKED_IN: 'Checked in',
  COMPLETED: 'Completed',
  NO_SHOW: 'No show',
};
