'use server';

import { revalidatePath } from 'next/cache';
import { getSupabaseAdmin } from '@/lib/supabase-server';
import { rateLimit } from '@/lib/rate-limit';
import { ADMIN_COOKIE, getAdminEmail, requireAdmin, actionError } from '@/lib/admin-auth';
import { cookies } from 'next/headers';
import {
  sendQuotationEmail,
  sendPaymentReceivedEmail,
  sendOrderInProcessEmail,
  sendOrderDeliveredEmail,
  sendOrderCompletedEmails,
} from '@/lib/email-service';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface AdminAuthResult {
  ok: boolean;
  error?: string;
}

export async function adminSignIn(email: string, password: string): Promise<AdminAuthResult> {
  if (!rateLimit('admin-login', 10, 60_000)) {
    return { ok: false, error: 'Too many sign-in attempts. Please wait a minute.' };
  }

  const emailClean = (email ?? '').trim().toLowerCase();
  const passwordClean = password ?? '';
  if (!EMAIL_RE.test(emailClean) || !passwordClean) {
    return { ok: false, error: 'Please enter your email and password.' };
  }

  const admin = getSupabaseAdmin();
  const { data: profile } = await admin
    .from('admin_profiles')
    .select('id')
    .eq('email', emailClean)
    .maybeSingle();

  if (!profile) {
    return { ok: false, error: 'This account is not authorized for admin access.' };
  }

  const { data: sessionData, error: signInError } = await admin.auth.signInWithPassword({
    email: emailClean,
    password: passwordClean,
  });

  if (signInError || !sessionData.session) {
    return { ok: false, error: 'Incorrect email or password.' };
  }

  cookies().set(ADMIN_COOKIE, sessionData.session.access_token, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    maxAge: 60 * 60 * 24,
    path: '/',
  });

  return { ok: true };
}

export async function adminSignOut(): Promise<void> {
  cookies().delete(ADMIN_COOKIE);
}

export async function assertAdminSession(): Promise<AdminAuthResult> {
  const email = await getAdminEmail();
  return email ? { ok: true } : { ok: false, error: 'Session expired.' };
}

export interface AdminQueueOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  serviceType: string;
  embroideryWidth: number | null;
  embroideryHeight: number | null;
  sizeUnit: string | null;
  requestedFormats: string[];
  sourceFileRequest: string[];
  fabricNotes: string | null;
  orderStatus: string;
  paymentStatus: string;
  quotedPrice: number | null;
  createdAt: string;
  updatedAt: string;
  previewUrl: string | null;
  originalFileId: string | null;
  originalFileName: string | null;
  originalFilePath: string | null;
  originalMimeType: string | null;
  originalFileSize: number | null;
}

export interface AdminDashboardData {
  ok: boolean;
  error?: string;
  summary?: {
    activeOrders: number;
    revisionRequested: number;
    submitted: number;
    quoted: number;
    inProcess: number;
    delivered: number;
    totalQuoted: number;
    completedValue: number;
    receivedPayments: number;
  };
  orders?: AdminQueueOrder[];
}

export async function getAdminDashboard(): Promise<AdminDashboardData> {
  try {
    await requireAdmin();
    const admin = getSupabaseAdmin();

    void dispatchPendingCompletionEmails().catch(() => {});

    const { data: orders, error } = await admin
      .from('orders')
      .select('*')
      .neq('order_status', 'Completed')
      .order('updated_at', { ascending: false });

    if (error) return { ok: false, error: 'Could not load orders.' };

    const priorityOrder = ['Revision Requested', 'Submitted', 'Quoted', 'In Process', 'Delivered'];
    const sorted = [...(orders ?? [])].sort(
      (a, b) => priorityOrder.indexOf(a.order_status) - priorityOrder.indexOf(b.order_status)
    );

    const allPriced = (orders ?? []).filter((o) => o.quoted_price != null);
    const totalQuoted = allPriced.reduce((sum, o) => sum + Number(o.quoted_price), 0);
    const completedValue = (orders ?? [])
      .filter((o) => o.order_status === 'Completed' && o.quoted_price != null)
      .reduce((sum, o) => sum + Number(o.quoted_price), 0);
    const receivedPayments = (orders ?? [])
      .filter((o) => o.payment_status === 'Received' && o.quoted_price != null)
      .reduce((sum, o) => sum + Number(o.quoted_price), 0);

    const count = (s: string) => (orders ?? []).filter((o) => o.order_status === s).length;

    const activeOrderIds = (sorted ?? []).map((o) => o.id as string);
    let originalFiles: Record<string, Record<string, unknown>> = {};
    if (activeOrderIds.length > 0) {
      const { data: files } = await admin
        .from('order_files')
        .select('*')
        .eq('file_category', 'original_design')
        .in('order_id', activeOrderIds);
      originalFiles = Object.fromEntries(
        (files ?? []).map((f) => [f.order_id as string, f as unknown as Record<string, unknown>])
      );
    }

    const result: AdminQueueOrder[] = [];
    for (const o of sorted) {
      const file = originalFiles[o.id as string];
      let previewUrl: string | null = null;
      if (file) {
        const mime = (file.mime_type as string) || '';
        const name = (file.file_name as string) || '';
        const isPreviewable =
          mime.startsWith('image/') || name.toLowerCase().endsWith('.svg');
        if (isPreviewable) {
          const { data: urlData } = await admin.storage
            .from('customer-uploads')
            .createSignedUrl(file.file_path as string, 3600);
          previewUrl = urlData?.signedUrl ?? null;
        }
      }
      result.push({
        id: o.id as string,
        orderNumber: o.order_number as string,
        customerName: o.customer_name as string,
        customerEmail: o.customer_email as string,
        serviceType: o.service_type as string,
        embroideryWidth: o.embroidery_width != null ? Number(o.embroidery_width) : null,
        embroideryHeight: o.embroidery_height != null ? Number(o.embroidery_height) : null,
        sizeUnit: (o.size_unit as string | null) ?? null,
        requestedFormats: (o.requested_formats as string[]) ?? [],
        sourceFileRequest: (o.source_file_request as string[]) ?? [],
        fabricNotes: (o.fabric_notes as string | null) ?? null,
        orderStatus: o.order_status as string,
        paymentStatus: o.payment_status as string,
        quotedPrice: o.quoted_price != null ? Number(o.quoted_price) : null,
        createdAt: o.created_at as string,
        updatedAt: o.updated_at as string,
        previewUrl,
        originalFileId: file ? (file.id as string) : null,
        originalFileName: file ? (file.file_name as string) : null,
        originalFilePath: file ? (file.file_path as string) : null,
        originalMimeType: file ? (file.mime_type as string | null) : null,
        originalFileSize: file ? (file.file_size as number | null) : null,
      });
    }

    return {
      ok: true,
      summary: {
        activeOrders: (orders ?? []).length,
        revisionRequested: count('Revision Requested'),
        submitted: count('Submitted'),
        quoted: count('Quoted'),
        inProcess: count('In Process'),
        delivered: count('Delivered'),
        totalQuoted,
        completedValue,
        receivedPayments,
      },
      orders: result,
    };
  } catch (err) {
    return actionError(err);
  }
}

export interface AdminOrderDetailData {
  ok: boolean;
  error?: string;
  order?: Record<string, unknown>;
  files?: {
    id: string;
    fileCategory: string;
    fileName: string;
    filePath: string;
    mimeType: string | null;
    fileSize: number | null;
    revisionRound: number;
    uploadedBy: string;
    createdAt: string;
  }[];
  paymentProofs?: {
    id: string;
    fileName: string;
    filePath: string;
    mimeType: string | null;
    notes: string | null;
    verified: boolean;
    verifiedAt: string | null;
    createdAt: string;
  }[];
  revisions?: {
    id: string;
    roundNumber: number;
    reason: string;
    referenceFilePath: string | null;
    createdAt: string;
  }[];
  statusHistory?: {
    id: string;
    oldStatus: string | null;
    newStatus: string;
    changedBy: string;
    note: string | null;
    createdAt: string;
  }[];
}

export async function getAdminOrderDetail(orderId: string): Promise<AdminOrderDetailData> {
  try {
    await requireAdmin();
    const admin = getSupabaseAdmin();

    const { data: order } = await admin
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .maybeSingle();
    if (!order) return { ok: false, error: 'Order not found.' };

    const [filesRes, proofsRes, revisionsRes, historyRes] = await Promise.all([
      admin.from('order_files').select('*').eq('order_id', orderId).order('created_at', { ascending: true }),
      admin.from('payment_proofs').select('*').eq('order_id', orderId).order('created_at', { ascending: false }),
      admin.from('order_revisions').select('*').eq('order_id', orderId).order('round_number', { ascending: false }),
      admin.from('order_status_history').select('*').eq('order_id', orderId).order('created_at', { ascending: true }),
    ]);

    return {
      ok: true,
      order,
      files: (filesRes.data ?? []).map((f) => ({
        id: f.id as string,
        fileCategory: f.file_category as string,
        fileName: f.file_name as string,
        filePath: f.file_path as string,
        mimeType: f.mime_type as string | null,
        fileSize: f.file_size as number | null,
        revisionRound: f.revision_round as number,
        uploadedBy: f.uploaded_by as string,
        createdAt: f.created_at as string,
      })),
      paymentProofs: (proofsRes.data ?? []).map((p) => ({
        id: p.id as string,
        fileName: p.file_name as string,
        filePath: p.file_path as string,
        mimeType: p.mime_type as string | null,
        notes: p.notes as string | null,
        verified: p.verified as boolean,
        verifiedAt: p.verified_at as string | null,
        createdAt: p.created_at as string,
      })),
      revisions: (revisionsRes.data ?? []).map((r) => ({
        id: r.id as string,
        roundNumber: r.round_number as number,
        reason: r.reason as string,
        referenceFilePath: (r.reference_file_path as string | null) ?? null,
        createdAt: r.created_at as string,
      })),
      statusHistory: (historyRes.data ?? []).map((h) => ({
        id: h.id as string,
        oldStatus: h.old_status as string | null,
        newStatus: h.new_status as string,
        changedBy: h.changed_by as string,
        note: h.note as string | null,
        createdAt: h.created_at as string,
      })),
    };
  } catch (err) {
    return actionError(err) as AdminOrderDetailData;
  }
}

export async function getAdminFileUrl(
  filePath: string,
  bucket: string
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  try {
    await requireAdmin();
    const admin = getSupabaseAdmin();
    const { data, error } = await admin.storage.from(bucket).createSignedUrl(filePath, 300);
    if (error || !data) return { ok: false, error: 'Could not generate a download link.' };
    return { ok: true, url: data.signedUrl };
  } catch (err) {
    return actionError(err);
  }
}

export async function saveQuote(
  orderId: string,
  quotedPrice: number
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await requireAdmin();
    const admin = getSupabaseAdmin();
    if (!Number.isFinite(quotedPrice) || quotedPrice < 0 || quotedPrice > 1_000_000) {
      return { ok: false, error: 'Please enter a valid USD amount.' };
    }

    const { data: order } = await admin
      .from('orders')
      .select('id, order_status, payment_status')
      .eq('id', orderId)
      .maybeSingle();
    if (!order) return { ok: false, error: 'Order not found.' };

    const newOrderStatus =
      order.order_status === 'Submitted' ? 'Quoted' : order.order_status;
    const newPaymentStatus =
      order.payment_status === 'Unquoted' ? 'Pending' : order.payment_status;

    const { error: updateError } = await admin
      .from('orders')
      .update({
        quoted_price: Math.round(quotedPrice * 100) / 100,
        order_status: newOrderStatus,
        payment_status: newPaymentStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('id', orderId);

    if (updateError) return { ok: false, error: 'Could not save the quote. Please try again.' };

    await admin.from('order_status_history').insert({
      order_id: orderId,
      old_status: order.order_status,
      new_status: newOrderStatus,
      changed_by: 'admin',
      note: `Quote set to ${(Math.round(quotedPrice * 100) / 100).toFixed(2)}.`,
    });

    const { data: recipient } = await admin
      .from('orders')
      .select('order_number, customer_name, customer_email')
      .eq('id', orderId)
      .maybeSingle();
    if (recipient) {
      void sendQuotationEmail({
        orderNumber: recipient.order_number,
        customerName: recipient.customer_name,
        customerEmail: recipient.customer_email,
        quotedPrice: Math.round(quotedPrice * 100) / 100,
      }).catch(() => {});
    }

    revalidatePath('/admin');
    return { ok: true };
  } catch (err) {
    return actionError(err);
  }
}

export async function updatePaymentStatus(
  orderId: string,
  newPaymentStatus: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await requireAdmin();
    const admin = getSupabaseAdmin();
    const allowed = ['Unquoted', 'Pending', 'Proof Uploaded', 'Received'];
    if (!allowed.includes(newPaymentStatus)) {
      return { ok: false, error: 'Invalid payment status.' };
    }

    const { data: order } = await admin
      .from('orders')
      .select('order_status, payment_status, quoted_price, order_number, customer_name, customer_email')
      .eq('id', orderId)
      .maybeSingle();
    if (!order) return { ok: false, error: 'Order not found.' };

    const wasReceived = order.payment_status === 'Received';

    const { error: updateError } = await admin
      .from('orders')
      .update({ payment_status: newPaymentStatus, updated_at: new Date().toISOString() })
      .eq('id', orderId);

    if (updateError) return { ok: false, error: 'Could not update the payment status.' };

    if (newPaymentStatus === 'Received') {
      await admin
        .from('payment_proofs')
        .update({ verified: true, verified_at: new Date().toISOString() })
        .eq('order_id', orderId)
        .eq('verified', false);

      if (!wasReceived && order.quoted_price != null) {
        void sendPaymentReceivedEmail({
          orderNumber: order.order_number,
          customerName: order.customer_name,
          customerEmail: order.customer_email,
          amount: Number(order.quoted_price),
        }).catch(() => {});
      }
    }

    revalidatePath('/admin');
    return { ok: true };
  } catch (err) {
    return actionError(err);
  }
}

export async function startOrderProcessing(
  orderId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await requireAdmin();
    const admin = getSupabaseAdmin();

    const { data: order } = await admin
      .from('orders')
      .select('order_status, order_number, customer_name, customer_email')
      .eq('id', orderId)
      .maybeSingle();
    if (!order) return { ok: false, error: 'Order not found.' };

    const { error: updateError } = await admin
      .from('orders')
      .update({ order_status: 'In Process', updated_at: new Date().toISOString() })
      .eq('id', orderId);

    if (updateError) return { ok: false, error: 'Could not start processing.' };

    await admin.from('order_status_history').insert({
      order_id: orderId,
      old_status: order.order_status,
      new_status: 'In Process',
      changed_by: 'admin',
      note: 'Work started by admin.',
    });

    void sendOrderInProcessEmail({
      orderNumber: order.order_number,
      customerName: order.customer_name,
      customerEmail: order.customer_email,
    }).catch(() => {});

    revalidatePath('/admin');
    return { ok: true };
  } catch (err) {
    return actionError(err);
  }
}

export async function markProofVerified(
  proofId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await requireAdmin();
    const admin = getSupabaseAdmin();
    const { error } = await admin
      .from('payment_proofs')
      .update({ verified: true, verified_at: new Date().toISOString() })
      .eq('id', proofId);
    if (error) return { ok: false, error: 'Could not verify the proof.' };
    revalidatePath('/admin');
    return { ok: true };
  } catch (err) {
    return actionError(err);
  }
}

const DELIVERY_EXTENSIONS = [
  'dst', 'pes', 'exp', 'jef', 'hus', 'vp3', 'xxx', 'emb', 'ofm',
  'ai', 'eps', 'svg', 'pdf', 'png', 'jpg', 'jpeg', 'zip',
];

export async function deliverOrder(
  orderId: string,
  deliveryFiles: File[],
  message: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await requireAdmin();
    const admin = getSupabaseAdmin();

    if (!deliveryFiles || deliveryFiles.length === 0) {
      return { ok: false, error: 'Please attach at least one delivery file.' };
    }
    if (deliveryFiles.length > 20) {
      return { ok: false, error: 'A maximum of 20 files can be delivered at once.' };
    }

    const { data: order } = await admin
      .from('orders')
      .select('order_status, order_number, customer_name, customer_email')
      .eq('id', orderId)
      .maybeSingle();
    if (!order) return { ok: false, error: 'Order not found.' };

    for (const file of deliveryFiles) {
      if (file.size > 25 * 1024 * 1024) {
        return { ok: false, error: `"${file.name}" exceeds the 25MB limit.` };
      }
      const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
      if (!DELIVERY_EXTENSIONS.includes(ext)) {
        return { ok: false, error: `"${file.name}" has a file type not allowed for delivery.` };
      }
    }

    for (const file of deliveryFiles) {
      const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
      const storagePath = `${orderId}/deliveries/${Date.now()}-${crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await admin.storage
        .from('delivery-files')
        .upload(storagePath, file, {
          contentType: file.type || 'application/octet-stream',
          upsert: false,
        });
      if (uploadError) {
        return { ok: false, error: `Upload of "${file.name}" failed: ${uploadError.message}` };
      }

      await admin.from('order_files').insert({
        order_id: orderId,
        file_category: 'delivery_file',
        file_name: file.name.slice(0, 255),
        file_path: storagePath,
        mime_type: file.type || null,
        file_size: file.size,
        revision_round: 0,
        uploaded_by: 'admin',
      });
    }

    const now = new Date().toISOString();
    const { error: updateError } = await admin
      .from('orders')
      .update({
        order_status: 'Delivered',
        delivered_at: now,
        updated_at: now,
      })
      .eq('id', orderId);

    if (updateError) return { ok: false, error: 'Could not mark the order as delivered.' };

    await admin.from('order_status_history').insert({
      order_id: orderId,
      old_status: order.order_status,
      new_status: 'Delivered',
      changed_by: 'admin',
      note: message ? message.slice(0, 500) : 'Delivery files uploaded by admin.',
    });

    void sendOrderDeliveredEmail({
      orderNumber: order.order_number,
      customerName: order.customer_name,
      customerEmail: order.customer_email,
    }).catch(() => {});

    revalidatePath('/admin');
    return { ok: true };
  } catch (err) {
    return actionError(err);
  }
}

export interface CompletedArchiveResult {
  ok: boolean;
  error?: string;
  orders?: {
    id: string;
    orderNumber: string;
    customerName: string;
    customerEmail: string;
    serviceType: string;
    quotedPrice: number | null;
    paymentStatus: string;
    completedAt: string | null;
    createdAt: string;
  }[];
  total?: number;
  page?: number;
  totalPages?: number;
}

export async function getCompletedArchive(
  page: number,
  search: string,
  serviceType: string,
  dateFilter: string,
  customFrom: string,
  customTo: string
): Promise<CompletedArchiveResult> {
  try {
    await requireAdmin();
    const admin = getSupabaseAdmin();

    let query = admin
      .from('orders')
      .select('id, order_number, customer_name, customer_email, service_type, quoted_price, payment_status, completed_at, created_at', { count: 'exact' })
      .eq('order_status', 'Completed');

    const searchClean = (search ?? '').trim();
    if (searchClean) {
      query = query.or(
        `order_number.ilike.%${searchClean}%,customer_name.ilike.%${searchClean}%,customer_email.ilike.%${searchClean}%`
      );
    }
    if (serviceType === 'embroidery' || serviceType === 'vector') {
      query = query.eq('service_type', serviceType);
    }

    const now = new Date();
    const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
    let rangeFrom: string | null = null;
    let rangeTo: string | null = null;

    if (dateFilter === 'today') {
      rangeFrom = startOfDay(now).toISOString();
    } else if (dateFilter === 'week') {
      const d = new Date(now);
      d.setDate(d.getDate() - 7);
      rangeFrom = startOfDay(d).toISOString();
    } else if (dateFilter === 'month') {
      const d = new Date(now);
      d.setDate(1);
      d.setMonth(d.getMonth() - 1);
      rangeFrom = startOfDay(d).toISOString();
    } else if (dateFilter === 'custom') {
      const fromDate = customFrom ? new Date(customFrom) : null;
      const toDate = customTo ? new Date(customTo) : null;
      if (fromDate && !Number.isNaN(fromDate.getTime())) {
        rangeFrom = startOfDay(fromDate).toISOString();
      }
      if (toDate && !Number.isNaN(toDate.getTime())) {
        const endOfDay = new Date(toDate);
        endOfDay.setHours(23, 59, 59, 999);
        rangeTo = endOfDay.toISOString();
      }
    }

    if (rangeFrom) query = query.gte('completed_at', rangeFrom);
    if (rangeTo) query = query.lte('completed_at', rangeTo);

    query = query.order('completed_at', { ascending: false });

    const perPage = 25;
    const safePage = Math.max(1, Math.floor(page));
    query = query.range((safePage - 1) * perPage, safePage * perPage - 1);

    const { data, count, error } = await query;
    if (error) return { ok: false, error: 'Could not load the archive.' };

    const totalPages = Math.max(1, Math.ceil((count ?? 0) / perPage));

    return {
      ok: true,
      orders: (data ?? []).map((o) => ({
        id: o.id as string,
        orderNumber: o.order_number as string,
        customerName: o.customer_name as string,
        customerEmail: o.customer_email as string,
        serviceType: o.service_type as string,
        quotedPrice: o.quoted_price != null ? Number(o.quoted_price) : null,
        paymentStatus: o.payment_status as string,
        completedAt: (o.completed_at as string | null) ?? null,
        createdAt: o.created_at as string,
      })),
      total: count ?? 0,
      page: safePage,
      totalPages,
    };
  } catch (err) {
    return actionError(err) as CompletedArchiveResult;
  }
}

export async function getAdminCompletedDetail(
  orderId: string
): Promise<AdminOrderDetailData> {
  return getAdminOrderDetail(orderId);
}

export async function dispatchPendingCompletionEmails(): Promise<void> {
  try {
    await requireAdmin();
    const admin = getSupabaseAdmin();

    const { data: pending } = await admin
      .from('orders')
      .select('id, order_number, customer_name, customer_email, quoted_price, completion_email_sent')
      .eq('order_status', 'Completed')
      .eq('completion_email_sent', false)
      .limit(10);

    for (const o of pending ?? []) {
      const { error: flagError } = await admin
        .from('orders')
        .update({ completion_email_sent: true })
        .eq('id', o.id)
        .eq('completion_email_sent', false);
      if (flagError) continue;

      void sendOrderCompletedEmails({
        orderNumber: o.order_number,
        customerName: o.customer_name,
        customerEmail: o.customer_email,
        amount: o.quoted_price != null ? Number(o.quoted_price) : null,
      }).catch(() => {});
    }
  } catch {
    // Emails are best-effort; never block the dashboard.
  }
}
