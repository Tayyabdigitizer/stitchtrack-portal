export type ServiceType = 'embroidery' | 'vector';

export type OrderStatus =
  | 'Submitted'
  | 'Quoted'
  | 'Revision Requested'
  | 'In Process'
  | 'Delivered'
  | 'Completed';

export type PaymentStatus = 'Unquoted' | 'Pending' | 'Proof Uploaded' | 'Received';

export const EMBROIDERY_FORMATS = ['DST', 'PES', 'EXP', 'JEF', 'HUS', 'VP3', 'XXX'] as const;

export const VECTOR_FORMATS = ['PNG', 'JPEG', 'EPS', 'SVG', 'PDF'] as const;

export const EMBROIDERY_SOURCE_ADDONS = ['EMB (Wilcom)', 'OFM (Melco)'] as const;

export const VECTOR_SOURCE_ADDONS = ['Adobe Illustrator (.AI) File'] as const;

export const FABRIC_OPTIONS = [
  'Cap',
  'Polo Shirt',
  'T-Shirt',
  'Jacket',
  'Hoodie',
  'Denim',
  'Towel',
  'Other',
] as const;

export const DESIGN_ACCEPTED_EXTENSIONS = [
  'png',
  'jpg',
  'jpeg',
  'pdf',
  'svg',
  'ai',
  'eps',
  'cdr',
  'zip',
] as const;

export const PROOF_ACCEPTED_EXTENSIONS = ['png', 'jpg', 'jpeg', 'pdf'] as const;

export const MAX_FILE_SIZE_MB = 25;

export interface OrderDetailFile {
  id: string;
  fileName: string;
  fileCategory: 'original_design' | 'delivery_file' | 'revision_reference';
  mimeType: string | null;
  fileSize: number | null;
  uploadedBy: 'customer' | 'admin';
  revisionRound: number;
  createdAt: string;
}

export interface OrderDetail {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  serviceType: ServiceType;
  embroideryWidth: number | null;
  embroideryHeight: number | null;
  sizeUnit: 'inches' | 'cm' | null;
  requestedFormats: string[];
  sourceFileRequest: string[];
  fabricNotes: string | null;
  additionalInstructions: string | null;
  quotedPrice: number | null;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  deliveredAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  files: OrderDetailFile[];
  paymentProofs: {
    id: string;
    fileName: string;
    verified: boolean;
    createdAt: string;
  }[];
  revisions: {
    id: string;
    roundNumber: number;
    reason: string;
    createdAt: string;
  }[];
  statusHistory: {
    id: string;
    oldStatus: string | null;
    newStatus: string;
    changedBy: 'customer' | 'admin' | 'system';
    note: string | null;
    createdAt: string;
  }[];
  previewUrl: string | null;
}

export const ORDER_STATUS_STYLES: Record<OrderStatus, string> = {
  Submitted: 'bg-slate-100 text-slate-700 border-slate-200',
  Quoted: 'bg-amber-50 text-amber-800 border-amber-200',
  'Revision Requested': 'bg-orange-50 text-orange-800 border-orange-200',
  'In Process': 'bg-sky-50 text-sky-800 border-sky-200',
  Delivered: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Completed: 'bg-brand-50 text-brand-800 border-brand-200',
};

export const PAYMENT_STATUS_STYLES: Record<PaymentStatus, string> = {
  Unquoted: 'bg-slate-100 text-slate-700 border-slate-200',
  Pending: 'bg-amber-50 text-amber-800 border-amber-200',
  'Proof Uploaded': 'bg-sky-50 text-sky-800 border-sky-200',
  Received: 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

export function formatFileSize(bytes: number | null): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
