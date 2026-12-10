import type { QuotationItem } from './workshop-types';

export interface InventoryItem {
  id: string; sku: string; description: string; category: string; brand: string; compatibleEquipment: string; unit: string;
  purchasePrice: number; sellingPrice: number; currentStock: number; minimumStock: number; storageLocation: string;
  isConsumable: boolean; isActive: boolean; isLow: boolean; supplierId: string | null; supplier: { id: string; name: string } | null;
}
export interface Supplier { id: string; name: string; contact: string; phone: string; email: string; address: string; isActive: boolean; _count?: { items: number; purchases: number } }

export interface Payment {
  id: string; receiptNumber: string; amount: number; currency: string; method: string; reference: string; isAdvance: boolean;
  status: 'VALID' | 'REVERSED'; receivedAt: string; reversedAt?: string | null; reversalReason?: string | null; notes?: string;
}
export interface Refund { id: string; amount: number; method: string; reference: string; reason: string; refundedAt: string; paymentId: string | null }

export interface Invoice {
  id: string; number: string | null; status: 'DRAFT' | 'ISSUED' | 'VOID'; paymentStatus: string; currency: string;
  subtotal: number; labourTotal: number; partsTotal: number; otherTotal: number; discount: number; discountTotal: number;
  taxName: string; taxRateBps: number; pricesIncludeTax: boolean; taxTotal: number; total: number;
  amountPaid: number; amountRefunded: number; balance: number; notes: string; issuedAt: string | null; dueAt: string | null;
  voidedAt: string | null; voidReason: string | null; createdAt: string;
  items: (QuotationItem & { id: string; lineTotal: number })[];
  customer: { id: string; code: string; name: string; mobile: string; email: string | null; address: string; island: string; companyName: string | null };
  equipment: { id: string; code: string; name: string | null; brand: string; model: string; serialNumber: string | null; category: { name: string } } | null;
  jobCard: { id: string; number: string; status: string } | null;
  quotation: { id: string; number: string; version: number } | null;
  payments: Payment[];
  refunds: Refund[];
  history: { fromStatus: string | null; toStatus: string; note: string; createdAt: string }[];
  business: { name: string; legalName: string | null; address: string | null; phone: string | null; email: string | null; taxRegistrationNo: string | null; logoUrl: string | null };
}
export interface InvoiceRow {
  id: string; number: string | null; status: string; paymentStatus: string; currency: string; total: number; amountPaid: number; amountRefunded: number; balance: number;
  issuedAt: string | null; dueAt: string | null; createdAt: string; customer: { id: string; name: string; mobile: string }; jobCard: { id: string; number: string } | null;
}
export interface Receipt extends Payment {
  methodName: string; receivedBy: string; notes: string;
  invoice: { id: string; number: string | null; status: string; total: number; balance: number; currency: string; customer: { id: string; name: string; mobile: string; code: string } };
  business: { name: string; address: string | null; phone: string | null; taxRegistrationNo: string | null };
}
export interface PaymentMethod { code: string; name: string }
