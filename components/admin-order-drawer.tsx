'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  X,
  Loader2,
  Download,
  AlertCircle,
  DollarSign,
  CheckCircle2,
  UploadCloud,
  Send,
  History,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  getAdminOrderDetail,
  getAdminFileUrl,
  saveQuote,
  updatePaymentStatus,
  startOrderProcessing,
  deliverOrder,
} from '@/lib/actions/admin';
import type { AdminOrderDetailData } from '@/lib/actions/admin';
import { ORDER_STATUS_STYLES, PAYMENT_STATUS_STYLES, formatFileSize } from '@/lib/types';
import type { OrderStatus, PaymentStatus } from '@/lib/types';

const DELIVERY_EXTENSIONS = ['dst', 'pes', 'exp', 'jef', 'hus', 'vp3', 'xxx', 'emb', 'ofm', 'ai', 'eps', 'svg', 'pdf', 'png', 'jpg', 'jpeg', 'zip'];

interface AdminOrder {
  id: string;
  order_number: string;
  customer_name: string;
  customer_email: string;
  service_type: string;
  embroidery_width: number | string | null;
  embroidery_height: number | string | null;
  size_unit: string | null;
  requested_formats: string[];
  source_file_request: string[];
  fabric_notes: string | null;
  additional_instructions: string | null;
  quoted_price: number | string | null;
  order_status: string;
  payment_status: string;
  delivered_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-brand-900/5 py-2 last:border-0">
      <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
      <span className="text-sm font-medium text-brand-900">{value}</span>
    </div>
  );
}

function StatusBadge({ label, className }: { label: string; className: string }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${className}`}>
      {label}
    </span>
  );
}

export function AdminOrderDrawer({
  orderId,
  open,
  onClose,
  onChanged,
}: {
  orderId: string | null;
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [detail, setDetail] = useState<AdminOrderDetailData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [quoteInput, setQuoteInput] = useState('');
  const [quoteEditing, setQuoteEditing] = useState(false);
  const [paymentChoice, setPaymentChoice] = useState<string>('');
  const [deliveryFiles, setDeliveryFiles] = useState<File[]>([]);
  const [deliveryMessage, setDeliveryMessage] = useState('');
  const [confirming, setConfirming] = useState<null | 'deliver' | 'start' | 'payment'>(null);

  const order = detail?.order as AdminOrder | undefined;

  const load = useCallback(async () => {
    if (!orderId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getAdminOrderDetail(orderId);
      if (data.ok) {
        setDetail(data);
        setPaymentChoice((data.order as unknown as AdminOrder)?.payment_status ?? '');
      } else {
        setError(data.error ?? 'Could not load the order.');
      }
    } catch {
      setError('Could not load the order.');
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    if (open && orderId) {
      setDetail(null);
      setDeliveryFiles([]);
      setDeliveryMessage('');
      setQuoteEditing(false);
      setConfirming(null);
      load();
    }
  }, [open, orderId, load]);

  function runAction(key: string, fn: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    return async () => {
      setActionBusy(key);
      setActionError(null);
      try {
        const result = await fn();
        if (result.ok) {
          setConfirming(null);
          await load();
          onChanged();
        } else {
          setActionError(result.error);
        }
      } catch {
        setActionError('Action failed. Please try again.');
      } finally {
        setActionBusy(null);
      }
    };
  }

  async function submitQuote() {
    if (!orderId) return;
    const value = Number(quoteInput);
    setActionBusy('quote');
    setActionError(null);
    try {
      const result = await saveQuote(orderId, value);
      if (result.ok) {
        setQuoteEditing(false);
        await load();
        onChanged();
      } else {
        setActionError(result.error);
      }
    } catch {
      setActionError('Could not save the quote.');
    } finally {
      setActionBusy(null);
    }
  }

  async function download(filePath: string, bucket: string) {
    try {
      const result = await getAdminFileUrl(filePath, bucket);
      if (result.ok) window.open(result.url, '_blank');
      else setActionError(result.error);
    } catch {
      setActionError('Could not start the download.');
    }
  }

  async function submitDelivery() {
    if (!orderId || deliveryFiles.length === 0) {
      setActionError('Please attach at least one delivery file.');
      return;
    }
    setActionBusy('deliver');
    setActionError(null);
    try {
      const result = await deliverOrder(orderId, deliveryFiles, deliveryMessage);
      if (result.ok) {
        setDeliveryFiles([]);
        setDeliveryMessage('');
        await load();
        onChanged();
      } else {
        setActionError(result.error);
      }
    } catch {
      setActionError('Delivery failed. Please try again.');
    } finally {
      setActionBusy(null);
    }
  }

  const bucketForCategory = (category: string) =>
    category === 'delivery_file' ? 'delivery-files' : 'customer-uploads';

  const files = detail?.files ?? [];
  const originalFiles = files.filter((f) => f.fileCategory === 'original_design');
  const deliveryFileList = files.filter((f) => f.fileCategory === 'delivery_file');
  const referenceFiles = files.filter((f) => f.fileCategory === 'revision_reference');

  return (
    <Dialog open={open} onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Manage Order
          </DialogTitle>
          <DialogDescription>
            Review details, quote, payment, and deliver finished files.
          </DialogDescription>
        </DialogHeader>

        {loading && !order ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
          </div>
        ) : error ? (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </div>
        ) : order ? (
          <div className="space-y-6">
            <section className="space-y-1 rounded-xl border border-brand-900/10 bg-brand-50/50 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-lg font-bold text-brand-900">{order.order_number}</span>
                <StatusBadge label={order.order_status} className={ORDER_STATUS_STYLES[order.order_status as OrderStatus] ?? ''} />
                <StatusBadge label={`Payment: ${order.payment_status}`} className={PAYMENT_STATUS_STYLES[order.payment_status as PaymentStatus] ?? ''} />
              </div>
              <div className="grid gap-x-6 sm:grid-cols-2">
                <DetailRow label="Customer" value={order.customer_name} />
                <DetailRow label="Email" value={order.customer_email} />
                <DetailRow label="Service" value={order.service_type === 'embroidery' ? 'Embroidery Digitizing' : 'Vector Tracing'} />
                <DetailRow
                  label="Requested Size"
                  value={
                    order.service_type === 'embroidery' && (order.embroidery_width || order.embroidery_height)
                      ? `${order.embroidery_width ?? '—'} × ${order.embroidery_height ?? '—'} ${order.size_unit === 'cm' ? 'cm' : 'inches'}`
                      : '—'
                  }
                />
                <DetailRow label="Formats" value={order.requested_formats?.join(', ') || '—'} />
                <DetailRow label="Source File Add-on" value={order.source_file_request?.join(', ') || '—'} />
                {order.fabric_notes ? <DetailRow label="Fabric" value={order.fabric_notes} /> : null}
                {order.additional_instructions ? (
                  <DetailRow label="Instructions" value={order.additional_instructions} />
                ) : null}
              </div>
            </section>

            <section className="space-y-2">
              <h4 className="text-sm font-semibold text-brand-900">Original Design Files</h4>
              {originalFiles.length === 0 ? (
                <p className="text-sm text-muted-foreground">No files uploaded.</p>
              ) : (
                originalFiles.map((f) => (
                  <div key={f.id} className="flex items-center justify-between gap-3 rounded-xl border border-brand-900/10 bg-white px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-brand-900">{f.fileName}</p>
                      <p className="text-xs text-muted-foreground">{formatFileSize(f.fileSize)}</p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => download(f.filePath, bucketForCategory(f.fileCategory))}>
                      <Download className="mr-1.5 h-3.5 w-3.5" />
                      Download
                    </Button>
                  </div>
                ))
              )}
            </section>

            <section className="space-y-3 rounded-xl border border-brand-900/10 p-4">
              <h4 className="flex items-center gap-1.5 text-sm font-semibold text-brand-900">
                <DollarSign className="h-4 w-4 text-brand-600" />
                Quotation
              </h4>
              {quoteEditing ? (
                <div className="flex items-end gap-2">
                  <div className="flex-1 space-y-1">
                    <Label htmlFor="quote-input">Price (USD)</Label>
                    <Input
                      id="quote-input"
                      type="number"
                      min="0"
                      step="0.01"
                      value={quoteInput}
                      onChange={(e) => setQuoteInput(e.target.value)}
                      placeholder="25.00"
                    />
                  </div>
                  <Button
                    size="sm"
                    className="rounded-lg bg-brand-800 hover:bg-brand-700"
                    disabled={actionBusy === 'quote' || !(Number(quoteInput) >= 0) || quoteInput === ''}
                    onClick={submitQuote}
                  >
                    {actionBusy === 'quote' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save Quote'}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setQuoteEditing(false)}>
                    Cancel
                  </Button>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <span className="text-xl font-bold text-brand-900">
                    {order.quoted_price != null ? `$${Number(order.quoted_price).toFixed(2)}` : 'Not quoted yet'}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setQuoteInput(order.quoted_price != null ? String(order.quoted_price) : '');
                      setQuoteEditing(true);
                    }}
                  >
                    {order.quoted_price != null ? 'Edit Price' : 'Add Quote'}
                  </Button>
                </div>
              )}
            </section>

            <section className="space-y-3 rounded-xl border border-brand-900/10 p-4">
              <h4 className="text-sm font-semibold text-brand-900">Payment Verification (Payoneer)</h4>
              {(detail?.paymentProofs ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">No payment proof uploaded yet.</p>
              ) : (
                (detail?.paymentProofs ?? []).map((p) => (
                  <div key={p.id} className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/50 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-brand-900">{p.fileName}</p>
                        <p className="text-xs text-muted-foreground">
                          Uploaded {new Date(p.createdAt).toLocaleString()}
                          {p.notes ? ` — ${p.notes}` : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        {p.verified ? (
                          <StatusBadge label="Verified" className="border-emerald-200 bg-emerald-50 text-emerald-800" />
                        ) : (
                          <StatusBadge label="Under review" className="border-amber-200 bg-amber-50 text-amber-800" />
                        )}
                        <Button size="sm" variant="outline" onClick={() => download(p.filePath, 'payment-proofs')}>
                          <Download className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                    {!p.verified ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                        disabled={actionBusy === `verify-${p.id}`}
                        onClick={async () => {
                          setActionBusy(`verify-${p.id}`);
                          try {
                            const { markProofVerified } = await import('@/lib/actions/admin');
                            const result = await markProofVerified(p.id);
                            if (result.ok) await load();
                            else setActionError(result.error);
                          } finally {
                            setActionBusy(null);
                          }
                        }}
                      >
                        <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                        Verify This Proof
                      </Button>
                    ) : null}
                  </div>
                ))
              )}

              <div className="flex items-end gap-2">
                <div className="flex-1 space-y-1">
                  <Label>Payment Status</Label>
                  <Select value={paymentChoice} onValueChange={setPaymentChoice}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {['Unquoted', 'Pending', 'Proof Uploaded', 'Received'].map((s) => (
                        <SelectItem key={s} value={s}>{s}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={paymentChoice === order.payment_status}
                  onClick={() => setConfirming('payment')}
                >
                  Update
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Marking <strong>Received</strong> also verifies the latest payment proof.
              </p>
            </section>

            {order.order_status !== 'In Process' && order.order_status !== 'Delivered' ? (
              <section className="rounded-xl border border-sky-200 bg-sky-50/50 p-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h4 className="text-sm font-semibold text-brand-900">Start Processing</h4>
                    <p className="text-xs text-muted-foreground">
                      Move this order to In Process. Payment can still be pending.
                    </p>
                  </div>
                  <Button size="sm" onClick={() => setConfirming('start')} className="rounded-lg bg-sky-700 hover:bg-sky-600">
                    Start Order
                  </Button>
                </div>
              </section>
            ) : null}

            <section className="space-y-3 rounded-xl border border-brand-900/10 p-4">
              <h4 className="flex items-center gap-1.5 text-sm font-semibold text-brand-900">
                <Send className="h-4 w-4 text-brand-600" />
                Delivery
              </h4>
              {deliveryFileList.length > 0 ? (
                <div className="space-y-1">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Previously delivered
                  </p>
                  {deliveryFileList.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => download(f.filePath, 'delivery-files')}
                      className="flex w-full items-center justify-between gap-2 rounded-lg border border-brand-900/10 bg-white px-3 py-2 text-left text-sm transition hover:bg-brand-50"
                    >
                      <span className="truncate">{f.fileName}</span>
                      <Download className="h-3.5 w-3.5 shrink-0 text-brand-600" />
                    </button>
                  ))}
                </div>
              ) : null}

              <div>
                <Label>Attach files (.dst .pes .exp .jef .hus .vp3 .xxx .emb .ofm .ai .eps .svg .pdf .png .jpg .jpeg .zip)</Label>
                <input
                  type="file"
                  multiple
                  className="mt-1.5 block w-full text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-brand-800 hover:file:bg-brand-100"
                  onChange={(e) => {
                    const selected = Array.from(e.target.files ?? []);
                    setDeliveryFiles((prev) => {
                      const names = new Set(prev.map((f) => `${f.name}:${f.size}`));
                      return [...prev, ...selected.filter((f) => !names.has(`${f.name}:${f.size}`))];
                    });
                    e.target.value = '';
                  }}
                />
                {deliveryFiles.length > 0 ? (
                  <div className="mt-2 space-y-1.5">
                    {deliveryFiles.map((f, idx) => (
                      <div key={`${f.name}-${idx}`} className="flex items-center justify-between gap-2 rounded-lg border border-brand-900/10 bg-white px-3 py-1.5 text-sm">
                        <span className="truncate">{f.name} <span className="text-muted-foreground">({formatFileSize(f.size)})</span></span>
                        <button
                          type="button"
                          onClick={() => setDeliveryFiles((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-xs font-medium text-destructive hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="space-y-1">
                <Label htmlFor="delivery-message">Delivery message (optional)</Label>
                <Textarea
                  id="delivery-message"
                  value={deliveryMessage}
                  onChange={(e) => setDeliveryMessage(e.target.value)}
                  rows={2}
                  maxLength={500}
                  placeholder="A short note included with the delivery…"
                />
              </div>

              <Button
                type="button"
                className="w-full rounded-xl bg-emerald-700 hover:bg-emerald-600 sm:w-auto"
                disabled={deliveryFiles.length === 0 || actionBusy === 'deliver'}
                onClick={() => setConfirming('deliver')}
              >
                {actionBusy === 'deliver' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                Deliver Order
              </Button>
              <p className="text-xs text-muted-foreground">
                Delivering marks the order Delivered, stamps the delivery time, and resets the customer&apos;s 24-hour review window.
              </p>
            </section>

            <section className="space-y-2">
              <h4 className="flex items-center gap-1.5 text-sm font-semibold text-brand-900">
                <History className="h-4 w-4 text-brand-600" />
                Revision History
              </h4>
              {(detail?.revisions ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">No revisions requested.</p>
              ) : (
                (detail?.revisions ?? []).map((r) => (
                  <div key={r.id} className="rounded-xl border border-orange-200 bg-orange-50/50 p-3">
                    <p className="text-sm font-semibold text-brand-900">Round {r.roundNumber}</p>
                    <p className="mt-0.5 text-sm text-brand-900">{r.reason}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{new Date(r.createdAt).toLocaleString()}</p>
                    {r.referenceFilePath ? (
                      <Button size="sm" variant="outline" className="mt-2" onClick={() => download(r.referenceFilePath!, 'customer-uploads')}>
                        <Download className="mr-1.5 h-3.5 w-3.5" />
                        Reference file
                      </Button>
                    ) : null}
                  </div>
                ))
              )}
            </section>

            <section className="space-y-2">
              <h4 className="text-sm font-semibold text-brand-900">Status History</h4>
              <ol className="space-y-3 border-l border-brand-100 pl-5">
                {(detail?.statusHistory ?? []).map((h) => (
                  <li key={h.id} className="relative">
                    <span className="absolute -left-[26px] top-1 h-2.5 w-2.5 rounded-full bg-brand-600 ring-4 ring-brand-50" />
                    <p className="text-sm font-medium text-brand-900">
                      {h.oldStatus && h.oldStatus !== h.newStatus ? `${h.oldStatus} → ${h.newStatus}` : h.newStatus}
                    </p>
                    {h.note ? <p className="text-xs text-muted-foreground">{h.note}</p> : null}
                    <p className="text-xs text-muted-foreground/70">
                      {new Date(h.createdAt).toLocaleString()} · {h.changedBy}
                    </p>
                  </li>
                ))}
              </ol>
            </section>

            {actionError ? (
              <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                {actionError}
              </div>
            ) : null}
          </div>
        ) : null}

        <Dialog open={confirming !== null} onOpenChange={(o) => (!o ? setConfirming(null) : undefined)}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>
                {confirming === 'deliver' && 'Deliver this order?'}
                {confirming === 'start' && 'Start processing?'}
                {confirming === 'payment' && 'Update payment status?'}
              </DialogTitle>
              <DialogDescription>
                {confirming === 'deliver' &&
                  `${deliveryFiles.length} file(s) will be delivered, the order becomes Delivered, and the 24-hour review clock starts now.`}
                {confirming === 'start' && 'The order status will change to In Process.'}
                {confirming === 'payment' &&
                  `Payment status will change to "${paymentChoice}". This does not change the order status.`}
              </DialogDescription>
            </DialogHeader>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setConfirming(null)}>
                Cancel
              </Button>
              <Button
                className="rounded-lg bg-brand-800 hover:bg-brand-700"
                disabled={actionBusy !== null}
                onClick={() => {
                  if (!orderId) return;
                  if (confirming === 'deliver') {
                    submitDelivery();
                  } else if (confirming === 'start') {
                    setActionBusy('start');
                    startOrderProcessing(orderId)
                      .then((r) => {
                        if (r.ok) {
                          setConfirming(null);
                          return load().then(onChanged);
                        }
                        setActionError(r.error);
                      })
                      .catch(() => setActionError('Action failed.'))
                      .finally(() => setActionBusy(null));
                  } else if (confirming === 'payment') {
                    setActionBusy('payment');
                    updatePaymentStatus(orderId, paymentChoice)
                      .then((r) => {
                        if (r.ok) {
                          setConfirming(null);
                          return load().then(onChanged);
                        }
                        setActionError(r.error);
                      })
                      .catch(() => setActionError('Action failed.'))
                      .finally(() => setActionBusy(null));
                  }
                }}
              >
                {actionBusy !== null ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Confirm
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}
