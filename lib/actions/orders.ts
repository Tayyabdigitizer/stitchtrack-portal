'use server';

import { revalidatePath } from 'next/cache';
import { getSupabaseAdmin } from '@/lib/supabase-server';
import { rateLimit } from '@/lib/rate-limit';
import {
  DESIGN_ACCEPTED_EXTENSIONS,
  MAX_FILE_SIZE_MB,
  OrderDetail,
  PROOF_ACCEPTED_EXTENSIONS,
} from '@/lib/types';
import {
  sendNewOrderEmails,
  sendPaymentProofAlert,
  sendRevisionAlert,
  sendOrderCompletedEmails,
} from '@/lib/email-service';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function bucketFor(category: string): string {
  switch (category) {
    case 'original_design':
      return 'customer-uploads';
    case 'delivery_file':
      return 'delivery-files';
    case 'revision_reference':
      return 'customer-uploads';
    case 'payment_proof':
      return 'payment-proofs';
    default:
      return 'customer-uploads';
  }
}

function getExtension(name: string): string {
  const parts = name.split('.');
  return parts.length > 1 ? parts[parts.length - 1].toLowerCase() : '';
}

function cleanText(value: unknown, maxLen = 2000): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function getNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0 || n > 10000) return null;
  return Math.round(n * 100) / 100;
}

export interface SubmitDesignPayload {
  serviceType: 'embroidery' | 'vector';
  customerName: string;
  customerEmail: string;
  width?: string;
  height?: string;
  sizeUnit?: string;
  requestedFormats: string[];
  sourceFileAddons: string[];
  fabricSelections?: string[];
  fabricDetails?: string;
  additionalInstructions?: string;
}

export interface SubmitDesignResult {
  ok: boolean;
  error?: string;
  orderNumber?: string;
  orderId?: string;
}

export interface SignedFile {
  id: string;
  fileName: string;
  url: string;
}

export interface ActionError {
  ok: false;
  error: string;
}

async function uploadOrderFile(
  file: File,
  bucket: string,
  path: string
): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const admin = getSupabaseAdmin();
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const { error } = await admin.storage.from(bucket).upload(path, buffer, {
    contentType: file.type || 'application/octet-stream',
    upsert: false,
  });
  if (error) return { ok: false, error: `Upload failed: ${error.message}` };
  return { ok: true, path };
}

export async function submitDesignOrderFormData(
  formData: FormData
): Promise<SubmitDesignResult | ActionError> {
  const rawPayload = formData.get('payload');
  const file = formData.get('designFile');
  if (
    typeof rawPayload !== 'string' ||
    !file ||
    typeof (file as File).arrayBuffer !== 'function'
  ) {
    return { ok: false, error: 'Please upload your design file.' };
  }
  let payload: SubmitDesignPayload;
  try {
    payload = JSON.parse(rawPayload) as SubmitDesignPayload;
  } catch {
    return { ok: false, error: 'Invalid form submission.' };
  }
  return submitDesignOrder(payload, file as File);
}

export async function submitDesignOrder(
  payload: SubmitDesignPayload,
  designFile: File
): Promise<SubmitDesignResult | ActionError> {
  if (!rateLimit('submit-ip', 10, 60_000)) {
    return { ok: false, error: 'Too many submissions. Please wait a minute and try again.' };
  }

  const serviceType = payload.serviceType;
  if (serviceType !== 'embroidery' && serviceType !== 'vector') {
    return { ok: false, error: 'Invalid service type.' };
  }

  const customerName = cleanText(payload.customerName, 120);
  const customerEmail = cleanText(payload.customerEmail, 200).toLowerCase();
  if (!customerName) return { ok: false, error: 'Please enter your name.' };
  if (!EMAIL_RE.test(customerEmail)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }

  if (!designFile || typeof designFile.arrayBuffer !== 'function' || designFile.size === 0) {
    return { ok: false, error: 'Please upload your design file.' };
  }
  if (designFile.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
    return { ok: false, error: `File exceeds the ${MAX_FILE_SIZE_MB}MB limit.` };
  }
  if (!DESIGN_ACCEPTED_EXTENSIONS.includes(getExtension(designFile.name) as never)) {
    return {
      ok: false,
      error:
        'This file type is not accepted. Allowed: PNG, JPG, JPEG, PDF, SVG, AI, EPS, CDR, ZIP.',
    };
  }

  let width: number | null = null;
  let height: number | null = null;
  let sizeUnit: string | null = null;

  if (serviceType === 'embroidery') {
    width = getNumber(payload.width);
    height = getNumber(payload.height);
    if (width === null && height === null) {
      return {
        ok: false,
        error: 'Please enter at least one embroidery dimension (width or height).',
      };
    }
    if ((payload.width && width === null) || (payload.height && height === null)) {
      return { ok: false, error: 'Dimensions must be positive numbers.' };
    }
    sizeUnit = payload.sizeUnit === 'cm' ? 'cm' : 'inches';
    if (!sizeUnit) {
      return { ok: false, error: 'Please select a unit.' };
    }
  }

  const requestedFormats = Array.isArray(payload.requestedFormats)
    ? payload.requestedFormats.filter((f) => typeof f === 'string').slice(0, 10)
    : [];
  if (requestedFormats.length === 0) {
    return { ok: false, error: 'Please select at least one required format.' };
  }

  const sourceFileRequest = Array.isArray(payload.sourceFileAddons)
    ? payload.sourceFileAddons.filter((f) => typeof f === 'string').slice(0, 5)
    : [];

  const fabricNotes =
    serviceType === 'embroidery'
      ? [
          Array.isArray(payload.fabricSelections)
            ? payload.fabricSelections
                .filter((f) => typeof f === 'string')
                .slice(0, 10)
                .join(', ')
            : '',
          cleanText(payload.fabricDetails, 500),
        ]
          .filter(Boolean)
          .join(' — ') || null
      : null;

  const additionalInstructions = cleanText(payload.additionalInstructions, 2000) || null;

  const admin = getSupabaseAdmin();

  const { data: order, error: orderError } = await admin
    .from('orders')
    .insert({
      customer_name: customerName,
      customer_email: customerEmail,
      service_type: serviceType,
      embroidery_width: width,
      embroidery_height: height,
      size_unit: sizeUnit,
      requested_formats: requestedFormats,
      source_file_request: sourceFileRequest,
      fabric_notes: fabricNotes,
      additional_instructions: additionalInstructions,
      order_status: 'Submitted',
      payment_status: 'Unquoted',
    })
    .select('id, order_number')
    .single();

  if (orderError || !order) {
    // Diagnostics remain in server logs. Never expose credentials or SQL details
    // to the customer-facing response.
    console.error('Order insert failed:', {
      code: orderError?.code,
      message: orderError?.message,
      details: orderError?.details,
      hint: orderError?.hint,
      status: (orderError as unknown as { status?: number } | null)?.status,
    });
    return { ok: false, error: 'Could not create the order. Please try again.' };
  }

  const ext = getExtension(designFile.name);
  const storagePath = `${order.id}/original/${Date.now()}-${crypto.randomUUID()}.${ext}`;
  const upload = await uploadOrderFile(designFile, bucketFor('original_design'), storagePath);
  if (!upload.ok) {
    await admin.from('orders').delete().eq('id', order.id);
    return { ok: false, error: upload.error };
  }

  const { error: fileError } = await admin.from('order_files').insert({
    order_id: order.id,
    file_category: 'original_design',
    file_name: designFile.name.slice(0, 255),
    file_path: upload.path,
    mime_type: designFile.type || null,
    file_size: designFile.size,
    revision_round: 0,
    uploaded_by: 'customer',
  });

  if (fileError) {
    return {
      ok: false,
      error: 'Order created but the design file could not be linked. Please contact support.',
    };
  }

  const { error: historyError } = await admin.from('order_status_history').insert({
    order_id: order.id,
    old_status: null,
    new_status: 'Submitted',
    changed_by: 'customer',
    note: 'Order submitted by customer.',
  });

  if (historyError) {
    console.error('status history insert failed', historyError);
  }

  void sendNewOrderEmails({
    orderNumber: order.order_number,
    customerName,
    customerEmail,
    serviceType,
  }).catch(() => {});

  revalidatePath('/track');
  return { ok: true, orderNumber: order.order_number, orderId: order.id };
}

export interface TrackOrderResult {
  ok: boolean;
  error?: string;
  order?: OrderDetail;
}

function mapOrder(
  row: Record<string, unknown>,
  files: {
    id: string;
    file_name: string;
    file_category: string;
    mime_type: string | null;
    file_size: number | null;
    uploaded_by: string;
    revision_round: number;
    created_at: string;
  }[],
  proofs: { id: string; file_name: string; verified: boolean; created_at: string }[],
  revisions: { id: string; round_number: number; reason: string; created_at: string }[],
  history: {
    id: string;
    old_status: string | null;
    new_status: string;
    changed_by: string;
    note: string | null;
    created_at: string;
  }[],
  previewUrl: string | null
): import('@/lib/types').OrderDetail {
  return {
    id: row.id as string,
    orderNumber: row.order_number as string,
    customerName: row.customer_name as string,
    customerEmail: row.customer_email as string,
    serviceType: row.service_type as 'embroidery' | 'vector',
    embroideryWidth: row.embroidery_width != null ? Number(row.embroidery_width) : null,
    embroideryHeight: row.embroidery_height != null ? Number(row.embroidery_height) : null,
    sizeUnit: (row.size_unit as 'inches' | 'cm' | null) ?? null,
    requestedFormats: (row.requested_formats as string[]) ?? [],
    sourceFileRequest: (row.source_file_request as string[]) ?? [],
    fabricNotes: (row.fabric_notes as string | null) ?? null,
    additionalInstructions: (row.additional_instructions as string | null) ?? null,
    quotedPrice: row.quoted_price != null ? Number(row.quoted_price) : null,
    orderStatus: row.order_status as import('@/lib/types').OrderStatus,
    paymentStatus: row.payment_status as import('@/lib/types').PaymentStatus,
    deliveredAt: (row.delivered_at as string | null) ?? null,
    completedAt: (row.completed_at as string | null) ?? null,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
    files: files.map((f) => ({
      id: f.id,
      fileName: f.file_name,
      fileCategory: f.file_category as import('@/lib/types').OrderDetailFile['fileCategory'],
      mimeType: f.mime_type,
      fileSize: f.file_size,
      uploadedBy: f.uploaded_by as 'customer' | 'admin',
      revisionRound: f.revision_round,
      createdAt: f.created_at,
    })),
    paymentProofs: proofs.map((p) => ({
      id: p.id,
      fileName: p.file_name,
      verified: p.verified,
      createdAt: p.created_at,
    })),
    revisions: revisions.map((r) => ({
      id: r.id,
      roundNumber: r.round_number,
      reason: r.reason,
      createdAt: r.created_at,
    })),
    statusHistory: history.map((h) => ({
      id: h.id,
      oldStatus: h.old_status,
      newStatus: h.new_status,
      changedBy: h.changed_by as 'customer' | 'admin' | 'system',
      note: h.note,
      createdAt: h.created_at,
    })),
    previewUrl,
  };
}

export async function trackOrder(
  orderNumberRaw: string,
  emailRaw: string
): Promise<TrackOrderResult | ActionError> {
  if (!rateLimit('track-ip', 20, 60_000)) {
    return { ok: false, error: 'Too many attempts. Please wait a minute and try again.' };
  }

  const orderNumber = cleanText(orderNumberRaw, 40).toUpperCase();
  const email = cleanText(emailRaw, 200).toLowerCase();
  if (!orderNumber || !EMAIL_RE.test(email)) {
    return {
      ok: false,
      error: 'Please enter your Order ID and the email address used for the order.',
    };
  }

  const admin = getSupabaseAdmin();

  const { data: row, error } = await admin
    .from('orders')
    .select('*')
    .eq('order_number', orderNumber)
    .eq('customer_email', email)
    .maybeSingle();

  if (error) {
    return { ok: false, error: 'Lookup failed. Please try again.' };
  }
  if (!row) {
    return { ok: false, error: 'No order found for that Order ID and email combination.' };
  }

  const [filesRes, proofsRes, revisionsRes, historyRes] = await Promise.all([
    admin
      .from('order_files')
      .select('*')
      .eq('order_id', row.id)
      .order('created_at', { ascending: true }),
    admin
      .from('payment_proofs')
      .select('id, file_name, verified, created_at')
      .eq('order_id', row.id)
      .order('created_at', { ascending: false }),
    admin
      .from('order_revisions')
      .select('id, round_number, reason, created_at')
      .eq('order_id', row.id)
      .order('round_number', { ascending: false }),
    admin
      .from('order_status_history')
      .select('*')
      .eq('order_id', row.id)
      .order('created_at', { ascending: true }),
  ]);

  let previewUrl: string | null = null;
  const original = (filesRes.data ?? []).find(
    (f: Record<string, unknown>) => f.file_category === 'original_design'
  );
  if (original) {
    const mime = (original.mime_type as string) || '';
    if (
      mime.startsWith('image/') ||
      (original.file_name as string).toLowerCase().endsWith('.svg')
    ) {
      const bucket = bucketFor('original_design');
      const { data: urlData } = await admin.storage
        .from(bucket)
        .createSignedUrl(original.file_path as string, 600);
      if (urlData) previewUrl = urlData.signedUrl;
    }
  }

  return {
    ok: true,
    order: mapOrder(
      row,
      (filesRes.data ?? []) as never,
      (proofsRes.data ?? []) as never,
      (revisionsRes.data ?? []) as never,
      (historyRes.data ?? []) as never,
      previewUrl
    ),
  };
}

export async function getFileUrl(
  orderNumber: string,
  email: string,
  fileId: string
): Promise<{ ok: true; url: string } | ActionError> {
  if (!rateLimit('file-ip', 30, 60_000)) {
    return { ok: false, error: 'Too many download attempts. Please wait a minute.' };
  }

  const admin = getSupabaseAdmin();
  const orderNumberClean = cleanText(orderNumber, 40).toUpperCase();
  const emailClean = cleanText(email, 200).toLowerCase();
  if (!orderNumberClean || !EMAIL_RE.test(emailClean)) {
    return { ok: false, error: 'Invalid request.' };
  }

  const { data: order } = await admin
    .from('orders')
    .select('id')
    .eq('order_number', orderNumberClean)
    .eq('customer_email', emailClean)
    .maybeSingle();

  if (!order) return { ok: false, error: 'Order not found.' };

  const { data: file } = await admin
    .from('order_files')
    .select('file_path, file_category')
    .eq('id', fileId)
    .eq('order_id', order.id)
    .maybeSingle();

  if (!file) return { ok: false, error: 'File not found.' };

  const bucket = bucketFor(file.file_category);
  const { data: urlData, error: urlError } = await admin.storage
    .from(bucket)
    .createSignedUrl(file.file_path, 300);

  if (urlError || !urlData) return { ok: false, error: 'Could not generate a download link.' };
  return { ok: true, url: urlData.signedUrl };
}

export async function uploadPaymentProof(
  orderNumber: string,
  email: string,
  file: File,
  notes: string
): Promise<{ ok: true } | ActionError> {
  if (!rateLimit('proof-ip', 10, 60_000)) {
    return { ok: false, error: 'Too many uploads. Please wait a minute and try again.' };
  }

  const admin = getSupabaseAdmin();
  const orderNumberClean = cleanText(orderNumber, 40).toUpperCase();
  const emailClean = cleanText(email, 200).toLowerCase();
  if (!orderNumberClean || !EMAIL_RE.test(emailClean)) {
    return { ok: false, error: 'Invalid request.' };
  }

  if (!file || typeof file.arrayBuffer !== 'function' || file.size === 0) {
    return { ok: false, error: 'Please choose a screenshot or PDF of your payment.' };
  }
  if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
    return { ok: false, error: `File exceeds the ${MAX_FILE_SIZE_MB}MB limit.` };
  }
  if (!PROOF_ACCEPTED_EXTENSIONS.includes(getExtension(file.name) as never)) {
    return { ok: false, error: 'Only PNG, JPG, JPEG, or PDF files are accepted.' };
  }

  const { data: order } = await admin
    .from('orders')
    .select('id, order_number, customer_name, customer_email, quoted_price, payment_status')
    .eq('order_number', orderNumberClean)
    .eq('customer_email', emailClean)
    .maybeSingle();

  if (!order) return { ok: false, error: 'Order not found.' };
  if (order.quoted_price == null) {
    return { ok: false, error: 'This order has not been quoted yet, so no payment is due.' };
  }

  const ext = getExtension(file.name);
  const storagePath = `${order.id}/proofs/${Date.now()}-${crypto.randomUUID()}.${ext}`;
  const upload = await uploadOrderFile(file, 'payment-proofs', storagePath);
  if (!upload.ok) return { ok: false, error: upload.error };

  const { error: proofError } = await admin.from('payment_proofs').insert({
    order_id: order.id,
    file_name: file.name.slice(0, 255),
    file_path: upload.path,
    mime_type: file.type || null,
    notes: cleanText(notes, 500) || null,
  });

  if (proofError)
    return { ok: false, error: 'Upload saved but could not be linked. Please contact support.' };

  if (order.payment_status === 'Unquoted' || order.payment_status === 'Pending') {
    await admin
      .from('orders')
      .update({ payment_status: 'Proof Uploaded', updated_at: new Date().toISOString() })
      .eq('id', order.id);
  }

  const { data: current } = await admin
    .from('orders')
    .select('order_status')
    .eq('id', order.id)
    .maybeSingle();
  if (current) {
    await admin.from('order_status_history').insert({
      order_id: order.id,
      old_status: current.order_status,
      new_status: current.order_status,
      changed_by: 'customer',
      note: 'Payment proof uploaded by customer.',
    });
  }

  void sendPaymentProofAlert({
    orderNumber: order.order_number,
    customerName: order.customer_name,
    customerEmail: order.customer_email,
    proofFileName: file.name.slice(0, 255),
  }).catch(() => {});

  return { ok: true };
}

export async function approveOrder(
  orderNumber: string,
  email: string
): Promise<{ ok: true } | ActionError> {
  if (!rateLimit('approve-ip', 10, 60_000)) {
    return { ok: false, error: 'Too many attempts. Please wait a minute.' };
  }

  const admin = getSupabaseAdmin();
  const orderNumberClean = cleanText(orderNumber, 40).toUpperCase();
  const emailClean = cleanText(email, 200).toLowerCase();

  const { data: order } = await admin
    .from('orders')
    .select('id, order_number, customer_name, customer_email, quoted_price, order_status')
    .eq('order_number', orderNumberClean)
    .eq('customer_email', emailClean)
    .maybeSingle();

  if (!order) return { ok: false, error: 'Order not found.' };
  if (order.order_status !== 'Delivered') {
    return { ok: false, error: 'Only delivered orders can be approved.' };
  }

  const now = new Date().toISOString();
  const { error: updateError } = await admin
    .from('orders')
    .update({
      order_status: 'Completed',
      completed_at: now,
      updated_at: now,
      completion_email_sent: true,
    })
    .eq('id', order.id)
    .eq('order_status', 'Delivered');

  if (updateError) return { ok: false, error: 'Could not complete the order. Please try again.' };

  await admin.from('order_status_history').insert({
    order_id: order.id,
    old_status: 'Delivered',
    new_status: 'Completed',
    changed_by: 'customer',
    note: 'Customer approved the delivery.',
  });

  void sendOrderCompletedEmails({
    orderNumber: order.order_number,
    customerName: order.customer_name,
    customerEmail: order.customer_email,
    amount: order.quoted_price != null ? Number(order.quoted_price) : null,
  }).catch(() => {});

  return { ok: true };
}

export async function requestRevision(
  orderNumber: string,
  email: string,
  reason: string,
  referenceFile?: File | null
): Promise<{ ok: true } | ActionError> {
  if (!rateLimit('revision-ip', 10, 60_000)) {
    return { ok: false, error: 'Too many attempts. Please wait a minute.' };
  }

  const admin = getSupabaseAdmin();
  const orderNumberClean = cleanText(orderNumber, 40).toUpperCase();
  const emailClean = cleanText(email, 200).toLowerCase();
  const reasonClean = cleanText(reason, 2000);
  if (!reasonClean) return { ok: false, error: 'Please explain what needs to be revised.' };

  const { data: order } = await admin
    .from('orders')
    .select('id, order_number, customer_name, customer_email, order_status')
    .eq('order_number', orderNumberClean)
    .eq('customer_email', emailClean)
    .maybeSingle();

  if (!order) return { ok: false, error: 'Order not found.' };
  if (order.order_status !== 'Delivered') {
    return { ok: false, error: 'Revisions can only be requested right after delivery.' };
  }

  let referencePath: string | null = null;
  if (
    referenceFile &&
    typeof referenceFile.arrayBuffer === 'function' &&
    referenceFile.size > 0
  ) {
    if (referenceFile.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      return { ok: false, error: `Reference file exceeds the ${MAX_FILE_SIZE_MB}MB limit.` };
    }
    if (!DESIGN_ACCEPTED_EXTENSIONS.includes(getExtension(referenceFile.name) as never)) {
      return { ok: false, error: 'Reference file type is not accepted.' };
    }
    const ext = getExtension(referenceFile.name);
    const storagePath = `${order.id}/revisions/${Date.now()}-${crypto.randomUUID()}.${ext}`;
    const upload = await uploadOrderFile(referenceFile, 'customer-uploads', storagePath);
    if (!upload.ok) return { ok: false, error: upload.error };
    referencePath = upload.path;
  }

  const { data: lastRev } = await admin
    .from('order_revisions')
    .select('round_number')
    .eq('order_id', order.id)
    .order('round_number', { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextRound = (lastRev?.round_number ?? 0) + 1;

  const { error: revError } = await admin.from('order_revisions').insert({
    order_id: order.id,
    round_number: nextRound,
    reason: reasonClean,
    reference_file_path: referencePath,
  });

  if (revError) return { ok: false, error: 'Could not record the revision. Please try again.' };

  if (referencePath) {
    await admin.from('order_files').insert({
      order_id: order.id,
      file_category: 'revision_reference',
      file_name: referenceFile!.name.slice(0, 255),
      file_path: referencePath,
      mime_type: referenceFile!.type || null,
      file_size: referenceFile!.size,
      revision_round: nextRound,
      uploaded_by: 'customer',
    });
  }

  const now = new Date().toISOString();
  await admin
    .from('orders')
    .update({ order_status: 'Revision Requested', updated_at: now })
    .eq('id', order.id);

  await admin.from('order_status_history').insert({
    order_id: order.id,
    old_status: order.order_status,
    new_status: 'Revision Requested',
    changed_by: 'customer',
    note: `Revision round ${nextRound}: ${reasonClean.slice(0, 200)}`,
  });

  void sendRevisionAlert({
    orderNumber: order.order_number,
    customerName: order.customer_name,
    customerEmail: order.customer_email,
    roundNumber: nextRound,
    reason: reasonClean,
  }).catch(() => {});

  revalidatePath('/track');
  return { ok: true };
}