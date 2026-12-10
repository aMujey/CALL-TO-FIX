export interface TechnicianRef { id: string; displayName: string; color: string }

export interface JobListItem {
  id: string;
  number: string;
  status: string;
  priority: string;
  receivedAt: string;
  expectedCompletionAt: string | null;
  serviceMethod: string;
  isWarrantyJob: boolean;
  customer: { id: string; code: string; name: string; mobile: string };
  equipment: { id: string; code: string; name: string | null; brand: string; model: string; category: { name: string; icon: string } };
  service: { id: string; name: string };
  assignments: { technician: TechnicianRef; isLead: boolean; acceptedAt: string | null }[];
  serviceRequest: { id: string; number: string } | null;
}

export interface InspectionResult {
  id: string;
  section: string;
  label: string;
  responseType: 'PASS_FAIL' | 'NORMAL_ABNORMAL' | 'NUMBER' | 'TEXT' | 'PHOTO';
  value: string | null;
  numericValue: number | null;
  unit: string | null;
  comment: string;
  templateItem: { sortOrder: number; required: boolean } | null;
}

export interface Inspection {
  id: string;
  summary: string;
  remarks: string;
  startedAt: string;
  completedAt: string | null;
  results: InspectionResult[];
  technician: { displayName: string } | null;
  attachments: { id: string; fileName: string; kind: string }[];
}

export interface QuotationSummary { id: string; number: string; version: number; status: string; total: number; currency: string; sentAt: string | null; respondedAt: string | null; createdAt: string }

export interface JobDetail extends Omit<JobListItem, 'customer' | 'equipment' | 'service' | 'assignments'> {
  customer: { id: string; code: string; name: string; mobile: string; email: string | null; address: string; island: string };
  equipment: { id: string; code: string; name: string | null; brand: string; model: string; serialNumber: string | null; customFields: Record<string, unknown>; meterReading: number | null; category: { id: string; name: string; icon: string; meterType: string | null } };
  service: { id: string; name: string; warrantyDays: number | null };
  assignments: { id: string; isLead: boolean; acceptedAt: string | null; assignedAt: string; technician: TechnicianRef & { userId: string } }[];
  serviceLocation: string;
  receivingCondition: string;
  visibleDamage: string;
  accessoriesReceived: string;
  customerComplaint: string;
  customerRemarks: string;
  meterReadingIn: number | null;
  identifiedFaults: string;
  probableCause: string;
  recommendedRepair: string;
  requiredParts: string;
  estimatedLabourMinutes: number | null;
  workPerformed: string;
  technicianRemarks?: string;
  testingProcedure: string;
  testResults: string;
  completionRemarks: string;
  qualityRemarks?: string;
  qualityApprovedAt: string | null;
  workStartedAt: string | null;
  workCompletedAt: string | null;
  handoverTo: string;
  handoverAt: string | null;
  closedAt: string | null;
  inspections: Inspection[];
  activities: { id: string; type: string; message: string; isPublic: boolean; createdAt: string }[];
  quotations: QuotationSummary[];
  parts: { id: string; description: string; quantity: string; unitPrice: number; chargeable: boolean; inventoryItemId: string | null; quotationItemId: string | null; returnedAt: string | null; createdAt: string; inventoryItem: { sku: string } | null }[];
  attachments: { id: string; fileName: string; kind: string; context: string | null; createdAt: string }[];
  invoices: { id: string; number: string; status: string; paymentStatus: string; total: number; balance: number; currency: string }[];
  warranties: { id: string; type: string; startsOn: string; endsOn: string; coveredComponents: string; status: string }[];
  history: { fromStatus: string | null; toStatus: string; note: string; createdAt: string }[];
  serviceHistory: { id: string; number: string; status: string; receivedAt: string; workPerformed: string; service: { name: string } }[];
  allowedNext: string[];
  canWork?: boolean;
}

export interface QuotationItem { id?: string; kind: 'LABOUR' | 'PART' | 'CONSUMABLE' | 'TRANSPORT' | 'OTHER'; description: string; quantity: number; unitPrice: number; discount: number; taxable: boolean; lineTotal?: number; inventoryItemId?: string | null }

export interface Quotation {
  id: string;
  number: string;
  version: number;
  status: string;
  findings: string;
  recommendedRepairs: string;
  notes: string;
  currency: string;
  subtotal: number;
  labourTotal: number;
  partsTotal: number;
  otherTotal: number;
  discount: number;
  discountTotal: number;
  taxName: string;
  taxRateBps: number;
  pricesIncludeTax: boolean;
  taxTotal: number;
  total: number;
  validUntil: string | null;
  estimatedCompletionDate: string | null;
  sentAt: string | null;
  respondedAt: string | null;
  customerRemarks: string;
  createdAt: string;
  items: QuotationItem[];
  customer: { id: string; code: string; name: string; mobile: string; email: string | null; address: string; island: string };
  equipment: { id: string; code: string; name: string | null; brand: string; model: string; serialNumber: string | null; category: { name: string } };
  jobCard: { id: string; number: string; status: string };
  versions: { id: string; version: number; status: string; total: number; createdAt: string; sentAt: string | null }[];
  history: { fromStatus: string | null; toStatus: string; note: string; createdAt: string }[];
}

export interface TechnicianFull {
  id: string;
  code: string;
  displayName: string;
  phone: string | null;
  maxJobsPerDay: number;
  doesOnSite: boolean;
  color: string;
  isActive: boolean;
  skills: { skill: { id: string; name: string } }[];
  user: { id: string; email: string; mobile: string | null; status: string };
  availability: { id: string; startsAt: string; endsAt: string; reason: string }[];
  _count: { assignments: number };
}

export interface CalendarAppointment {
  id: string;
  number: string;
  startsAt: string;
  endsAt: string;
  status: string;
  serviceMethod: string;
  technician: TechnicianRef | null;
  customer: { id: string; name: string; mobile: string; island: string };
  serviceRequest: { id: string; number: string; status: string; serviceLocation: string; service: { name: string }; equipment: { name: string | null; brand: string; model: string }; jobCard: { id: string; number: string } | null };
}

export const PRIORITY_TONE: Record<string, 'slate' | 'brand' | 'amber' | 'red'> = { LOW: 'slate', NORMAL: 'brand', HIGH: 'amber', EMERGENCY: 'red' };
