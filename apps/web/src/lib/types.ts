import type { FieldDefinition } from '@ctf/shared';

export interface EquipmentCategory {
  id: string;
  name: string;
  slug: string;
  icon: string;
  meterType: string;
  fieldDefinitions: FieldDefinition[];
  types: { id: string; name: string }[];
}

export interface EquipmentSummary {
  id: string;
  code: string;
  name: string | null;
  brand: string;
  model: string;
  serialNumber: string;
  location: string;
  isActive: boolean;
  category: { id: string; name: string; icon: string; slug: string; meterType: string };
  type: { id: string; name: string } | null;
  customer: { id: string; code: string; name: string; mobile: string };
  attachments: { id: string }[];
  _count: { jobCards: number; serviceRequests: number };
}

export interface EquipmentDetail extends Omit<EquipmentSummary, 'attachments' | 'category'> {
  category: EquipmentSummary['category'] & { fieldDefinitions: FieldDefinition[] };
  typeId: string | null;
  categoryId: string;
  purchaseDate: string | null;
  installationDate: string | null;
  warrantyExpiry: string | null;
  remarks: string;
  customFields: Record<string, string | number | boolean>;
  meterReading: number | null;
  qrUrl: string;
  attachments: { id: string; fileName: string; kind: string; mimeType: string; createdAt: string }[];
  serviceRequests: { id: string; number: string; status: string; createdAt: string; problemDescription: string; service: { name: string } }[];
  jobCards: {
    id: string; number: string; status: string; receivedAt: string; closedAt: string | null; workPerformed: string; identifiedFaults: string;
    service: { name: string };
    parts: { id: string; description: string; quantity: string; createdAt: string }[];
    inspections: { id: string; completedAt: string; summary: string }[];
  }[];
  invoices: { id: string; number: string; total: number; balance: number; paymentStatus: string; issuedAt: string; currency: string }[];
  warranties: { id: string; type: string; startsOn: string; endsOn: string; coveredComponents: string; status: string; jobCard: { number: string } }[];
  maintenanceSchedules: { id: string; intervalType: string; intervalValue: number; nextDueOn: string | null; nextDueMeter: number | null; lastServiceOn: string | null; service: { id: string; name: string } | null; plan: { name: string } | null }[];
}

export interface CatalogueService {
  id: string;
  name: string;
  slug: string;
  description: string;
  durationMinutes: number;
  priceType: string;
  price: number | null;
  bookingMethod: string;
  bookingSuspended: boolean;
  serviceMethods: string[];
  warrantyDays: number | null;
}
export interface CatalogueCategory {
  id: string;
  name: string;
  slug: string;
  icon: string;
  description: string;
  equipmentCategoryId: string | null;
  services: CatalogueService[];
}

export interface Appointment {
  id: string;
  number: string;
  startsAt: string;
  endsAt: string;
  status: string;
  serviceMethod: string;
  technician: { id: string; displayName: string } | null;
}

export interface ServiceRequest {
  id: string;
  number: string;
  status: string;
  priority: string;
  bookingMethod: string;
  serviceMethod: string;
  serviceLocation: string;
  problemDescription: string;
  comments: string;
  preferredDate: string | null;
  preferredTime: string | null;
  source: string;
  warrantyFlag: boolean;
  rejectionReason: string | null;
  createdAt: string;
  customer: { id: string; code: string; name: string; mobile: string; email: string | null; island: string };
  equipment: { id: string; code: string; name: string | null; brand: string; model: string; category: { id: string; name: string; icon: string } };
  service: { id: string; name: string; durationMinutes: number; bookingMethod: string; category: { id: string; name: string } };
  appointments: Appointment[];
  jobCard: { id: string; number: string; status: string } | null;
  attachments: { id: string; fileName: string; mimeType: string; kind: string }[];
  warrantyClaims: { id: string; status: string; warranty: { id: string; type: string; endsOn: string; coveredComponents: string } }[];
  history?: { fromStatus: string | null; toStatus: string; note: string; createdAt: string }[];
}

export interface Availability {
  bookingMethod: string;
  suspended: boolean;
  durationMinutes: number;
  days: { date: string; closed: boolean; reason?: string; slots: { start: string; end: string; technicians: number }[] }[];
}
