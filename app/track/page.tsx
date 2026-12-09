'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Search,
  AlertCircle,
  Lock,
  UploadCloud,
  CheckCircle2,
  Clock,
  Download,
  ThumbsUp,
  RotateCcw,
  X,
} from 'lucide-react';
import { SiteHeader, SiteFooter } from '@/components/site-chrome';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { trackOrder, getFileUrl, uploadPaymentProof, approveOrder, requestRevision } from '@/lib/actions/orders';
import type { OrderDetail } from '@/lib/types';
import { ORDER_STATUS_STYLES, PAYMENT_STATUS_STYLES, formatFileSize } from '@/lib/types';

const PROOF_EXTENSIONS = ['png', 'jpg', 'jpeg', 'pdf'];
const REVISION_EXTENSIONS = ['png', 'jpg', 'jpeg', 'pdf', 'svg', 'ai', 'eps', 'cdr', 'zip'];

function useCountdown(deliveredAt: string | null, active: boolean) {
  const [remaining, setRemaining] = useState<number | null>(null);
  useEffect(() => {
    if (!deliveredAt || !active) {
      setRemaining(null);
      return;
    }
    const deadline = new Date(deliveredAt).getTime() + 24 * 60 * 60 * 1000;
    function tick() {
      setRemaining(Math.max(0, deadline - Date.now()));
    }
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [deliveredAt, active]);
  return remaining;
}

function Countdown({ deliveredAt }: { deliveredAt: string }) {
  const remaining = useCountdown(deliveredAt, true);
  if (remaining === null) return null;
  if (remaining === 0) {
    return (
      <p className="text-sm font-medium text-destructive">
        The 24-hour revision window has closed.
      </p>
    );
  }
  const hours = Math.floor(remaining / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  const seconds = Math.floor((remaining % 60_000) / 1000);
  return (
    <div className="flex items-center gap-2 text-sm font-medium text-brand-900">
      <Clock className="h-4 w-4 text-brand-600" />
      <span className="tabular-nums">
        {String(hours).padStart(2, '0')}:{String(minutes).padStart(2, '0')}:
        {String(seconds).padStart(2, '0')}
      </span>
      <span className="font-normal text-muted-foreground">
        left to request a free revision
      </span>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-brand-900/5 py-2.5 last:border-0 sm:flex-row sm:items-center sm:justify-between">
      <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <span className="text-sm font-medium text-brand-900 sm:text-right">{value}</span>
    </div>
  );
}

function Badge({ label, className }: { label: string; className: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${className}`}
    >
      {label}
    </span>
  );
}

function TrackForm({
  onTrack,
  loading,
  error,
  initialOrder,
}: {
  onTrack: (orderNumber: string, email: string) => void;
  loading: boolean;
  error: string | null;
  initialOrder: string;
}) {
  const [orderNumber, setOrderNumber] = useState(initialOrder);
  const [email, setEmail] = useState('');

  return (
    <Card className="border-brand-900/10 shadow-sm">
      <CardContent className="p-6 sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight text-brand-900">Track My Order</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Enter your Order ID and the email address you used when submitting.
        </p>
        <form
          className="mt-6 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            onTrack(orderNumber, email);
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="order-id">Order ID</Label>
            <Input
              id="order-id"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
              placeholder="ORD-1001"
              required
              autoComplete="off"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="track-email">Email Address</Label>
            <Input
              id="track-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              autoComplete="email"
            />
          </div>
          {error ? (
            <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </div>
          ) : null}
          <Button
            type="submit"
            size="lg"
            disabled={loading}
            className="w-full rounded-xl bg-brand-800 hover:bg-brand-700"
          >
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
            Find My Order
          </Button>
          <p className="flex items-center justify-center gap-1.5 pt-1 text-xs text-muted-foreground">
            <Lock className="h-3 w-3" />
            For privacy, orders can only be opened with both the Order ID and its email.
          </p>
        </form>
      </CardContent>
    </Card>
  );
}

function PaymentProofSection({ order, onDone }: { order: OrderDetail; onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function submit() {
    if (!file) {
      setError('Please choose a screenshot or PDF of your payment.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await uploadPaymentProof(order.orderNumber, order.customerEmail, file, notes);
      if (result.ok) {
        setFile(null);
        setNotes('');
        onDone();
      } else {
        setError(result.error);
      }
    } catch {
      setError('Upload failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="border-amber-200 bg-amber-50/40 shadow-sm">
      <CardContent className="space-y-4 p-6">
        <div>
          <h3 className="text-base font-semibold text-brand-900">Payment</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Payment is completed via the Payoneer payment link we send separately by email.
            After paying, upload your payment screenshot or receipt here so we can confirm it
            and start work.
          </p>
        </div>

        {!file ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-amber-300 bg-white/70 px-6 py-6 text-center transition hover:border-amber-500 hover:bg-amber-50"
          >
            <UploadCloud className="h-7 w-7 text-amber-600" />
            <span className="text-sm font-medium text-brand-900">
              Upload Payment Screenshot
            </span>
            <span className="text-xs text-muted-foreground">PNG, JPG, JPEG, PDF — max 25MB</span>
          </button>
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-white p-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-brand-900">{file.name}</p>
              <p className="text-xs text-muted-foreground">{formatFileSize(file.size)}</p>
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
                Replace
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setFile(null)}>
                <X className="mr-1 h-3.5 w-3.5" />
                Remove
              </Button>
            </div>
          </div>
        )}

        <input
          ref={inputRef}
          type="file"
          accept={PROOF_EXTENSIONS.map((e) => `.${e}`).join(',')}
          className="hidden"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setError(null);
            e.target.value = '';
          }}
        />

        <div className="space-y-1.5">
          <Label htmlFor="proof-notes">Notes (optional)</Label>
          <Textarea
            id="proof-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Paid via Payoneer on …"
            rows={2}
            maxLength={500}
          />
        </div>

        {error ? (
          <p className="text-xs font-medium text-destructive">{error}</p>
        ) : null}

        <Button
          type="button"
          onClick={submit}
          disabled={submitting}
          className="w-full rounded-xl bg-brand-800 hover:bg-brand-700 sm:w-auto"
        >
          {submitting ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <UploadCloud className="mr-2 h-4 w-4" />
          )}
          Submit Payment Proof
        </Button>

        {order.paymentProofs.length > 0 ? (
          <div className="space-y-1.5 pt-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Uploaded proofs
            </p>
            {order.paymentProofs.map((proof) => (
              <div
                key={proof.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-brand-900/10 bg-white px-3 py-2 text-sm"
              >
                <span className="truncate">{proof.fileName}</span>
                {proof.verified ? (
                  <Badge label="Verified" className="border-emerald-200 bg-emerald-50 text-emerald-800" />
                ) : (
                  <Badge label="Under review" className="border-amber-200 bg-amber-50 text-amber-800" />
                )}
              </div>
            ))}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function DeliverySection({ order, onDone }: { order: OrderDetail; onDone: () => void }) {
  const [busyFile, setBusyFile] = useState<string | null>(null);
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [revisionReason, setRevisionReason] = useState('');
  const [revisionFile, setRevisionFile] = useState<File | null>(null);
  const [revisionBusy, setRevisionBusy] = useState(false);
  const [revisionError, setRevisionError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [approving, setApproving] = useState(false);
  const revisionInputRef = useRef<HTMLInputElement>(null);

  const downloadFile = useCallback(
    async (fileId: string) => {
      setBusyFile(fileId);
      setActionError(null);
      try {
        const result = await getFileUrl(order.orderNumber, order.customerEmail, fileId);
        if (result.ok) {
          window.open(result.url, '_blank');
        } else {
          setActionError(result.error);
        }
      } catch {
        setActionError('Could not start the download. Please try again.');
      } finally {
        setBusyFile(null);
      }
    },
    [order.orderNumber, order.customerEmail]
  );

  async function submitRevision() {
    if (!revisionReason.trim()) {
      setRevisionError('Please explain what needs to be revised.');
      return;
    }
    setRevisionBusy(true);
    setRevisionError(null);
    try {
      const result = await requestRevision(
        order.orderNumber,
        order.customerEmail,
        revisionReason,
        revisionFile
      );
      if (result.ok) {
        setRevisionOpen(false);
        setRevisionReason('');
        setRevisionFile(null);
        onDone();
      } else {
        setRevisionError(result.error);
      }
    } catch {
      setRevisionError('Could not submit the revision. Please try again.');
    } finally {
      setRevisionBusy(false);
    }
  }

  const deliveryFiles = order.files.filter((f) => f.fileCategory === 'delivery_file');

  return (
    <>
      <Card className="border-emerald-200 shadow-sm">
        <CardContent className="space-y-4 p-6">
          <div>
            <h3 className="text-base font-semibold text-brand-900">Your files are ready</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Review the delivered files below. You have 24 hours from delivery to request a
              free revision; after that, approving completes the order.
            </p>
          </div>

          <Countdown deliveredAt={order.deliveredAt!} />

          <div className="space-y-2">
            {deliveryFiles.map((file) => (
              <div
                key={file.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-brand-900/10 bg-white px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-brand-900">{file.fileName}</p>
                  <p className="text-xs text-muted-foreground">{formatFileSize(file.fileSize)}</p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={busyFile === file.id}
                  onClick={() => downloadFile(file.id)}
                  className="rounded-lg bg-brand-800 hover:bg-brand-700"
                >
                  {busyFile === file.id ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Download
                </Button>
              </div>
            ))}
            {deliveryFiles.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Delivery files are being prepared — please check back shortly.
              </p>
            ) : null}
          </div>

          {actionError ? (
            <p className="text-xs font-medium text-destructive">{actionError}</p>
          ) : null}

          <div className="flex flex-col gap-3 pt-1 sm:flex-row">
            <Button
              type="button"
              disabled={approving}
              onClick={async () => {
                setApproving(true);
                setActionError(null);
                try {
                  const result = await approveOrder(order.orderNumber, order.customerEmail);
                  if (result.ok) {
                    onDone();
                  } else {
                    setActionError(result.error);
                  }
                } catch {
                  setActionError('Could not approve the order. Please try again.');
                } finally {
                  setApproving(false);
                }
              }}
              className="flex-1 rounded-xl bg-emerald-700 hover:bg-emerald-600"
            >
              {approving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <ThumbsUp className="mr-2 h-4 w-4" />
              )}
              Approve &amp; Complete
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRevisionOpen(true)}
              className="flex-1 rounded-xl border-amber-300 text-amber-800 hover:bg-amber-50"
            >
              <RotateCcw className="mr-2 h-4 w-4" />
              Request Revision
            </Button>
          </div>
        </CardContent>
      </Card>

      <Dialog open={revisionOpen} onOpenChange={setRevisionOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Request a Revision</DialogTitle>
            <DialogDescription>
              Tell us what needs to change. Requesting a revision pauses the countdown until
              the updated files are delivered.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="revision-reason">
                What should we change? <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="revision-reason"
                value={revisionReason}
                onChange={(e) => setRevisionReason(e.target.value)}
                placeholder="e.g. The letters are too thin at small sizes…"
                rows={4}
                maxLength={2000}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Reference image (optional)</Label>
              {!revisionFile ? (
                <button
                  type="button"
                  onClick={() => revisionInputRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-brand-200 bg-brand-50/40 px-4 py-4 text-sm text-brand-900 transition hover:border-brand-600 hover:bg-brand-50"
                >
                  <UploadCloud className="h-4 w-4 text-brand-600" />
                  Attach a reference file
                </button>
              ) : (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-brand-200 bg-white p-3">
                  <span className="truncate text-sm text-brand-900">{revisionFile.name}</span>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setRevisionFile(null)}>
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}
              <input
                ref={revisionInputRef}
                type="file"
                accept={REVISION_EXTENSIONS.map((e) => `.${e}`).join(',')}
                className="hidden"
                onChange={(e) => {
                  setRevisionFile(e.target.files?.[0] ?? null);
                  e.target.value = '';
                }}
              />
            </div>
            {revisionError ? (
              <p className="text-xs font-medium text-destructive">{revisionError}</p>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRevisionOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                onClick={submitRevision}
                disabled={revisionBusy}
                className="rounded-xl bg-brand-800 hover:bg-brand-700"
              >
                {revisionBusy ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <RotateCcw className="mr-2 h-4 w-4" />
                )}
                Submit Revision
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function OrderDetails({ order, onRefresh }: { order: OrderDetail; onRefresh: () => void }) {
  const originalFile = order.files.find((f) => f.fileCategory === 'original_design');

  return (
    <div className="space-y-6">
      <Card className="border-brand-900/10 shadow-sm">
        <CardContent className="p-6 sm:p-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-widest text-brand-600">
                Order
              </p>
              <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-brand-900">
                {order.orderNumber}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {order.serviceType === 'embroidery'
                  ? 'Embroidery Digitizing'
                  : 'Vector Tracing & Artwork'}{' '}
                · Submitted {new Date(order.createdAt).toLocaleDateString()}
              </p>
            </div>
            <div className="flex flex-col items-start gap-2 sm:items-end">
              <Badge label={order.orderStatus} className={ORDER_STATUS_STYLES[order.orderStatus]} />
              <Badge
                label={`Payment: ${order.paymentStatus}`}
                className={PAYMENT_STATUS_STYLES[order.paymentStatus]}
              />
            </div>
          </div>

          <div className="mt-6 grid gap-6 sm:grid-cols-[auto_1fr]">
            {order.previewUrl ? (
              <div className="rounded-xl border border-brand-100 bg-slate-50 p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={order.previewUrl}
                  alt="Original design preview"
                  className="h-40 w-40 rounded-lg object-contain"
                />
              </div>
            ) : null}

            <div className="flex-1">
              <DetailRow label="Customer" value={order.customerName} />
              <DetailRow label="Email" value={order.customerEmail} />
              {order.serviceType === 'embroidery' ? (
                <DetailRow
                  label="Embroidery Size"
                  value={
                    order.embroideryWidth || order.embroideryHeight
                      ? `${order.embroideryWidth ?? '—'} × ${order.embroideryHeight ?? '—'} ${
                          order.sizeUnit === 'cm' ? 'cm' : 'inches'
                        }`
                      : '—'
                  }
                />
              ) : null}
              <DetailRow label="Required Formats" value={order.requestedFormats.join(', ') || '—'} />
              {order.sourceFileRequest.length > 0 ? (
                <DetailRow label="Source File Add-on" value={order.sourceFileRequest.join(', ')} />
              ) : null}
              {order.fabricNotes ? (
                <DetailRow label="Fabric / Material" value={order.fabricNotes} />
              ) : null}
              {order.additionalInstructions ? (
                <DetailRow label="Instructions" value={order.additionalInstructions} />
              ) : null}
            </div>
          </div>

          <div className="mt-6 flex flex-col items-start justify-between gap-3 rounded-xl bg-brand-50 p-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-brand-600">
                Quoted Price (USD)
              </p>
              <p className="text-2xl font-bold text-brand-900">
                {order.quotedPrice != null ? `$${order.quotedPrice.toFixed(2)}` : 'Pending quote'}
              </p>
            </div>
            {originalFile ? (
              <p className="text-xs text-muted-foreground sm:text-right">
                Original file: {originalFile.fileName}
              </p>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {order.quotedPrice != null && order.paymentStatus !== 'Received' ? (
        <PaymentProofSection order={order} onDone={onRefresh} />
      ) : null}

      {order.orderStatus === 'Delivered' && order.deliveredAt ? (
        <DeliverySection order={order} onDone={onRefresh} />
      ) : null}

      {order.orderStatus === 'Completed' ? (
        <Card className="border-emerald-200 bg-emerald-50/50 shadow-sm">
          <CardContent className="flex items-center gap-3 p-6">
            <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
            <p className="text-sm font-medium text-brand-900">
              This order is complete. Thank you for working with us!
            </p>
          </CardContent>
        </Card>
      ) : null}

      {order.statusHistory.length > 0 ? (
        <Card className="border-brand-900/10 shadow-sm">
          <CardContent className="p-6">
            <h3 className="text-base font-semibold text-brand-900">Order Timeline</h3>
            <ol className="mt-4 space-y-4 border-l border-brand-100 pl-5">
              {order.statusHistory.map((entry) => (
                <li key={entry.id} className="relative">
                  <span className="absolute -left-[26px] top-1 h-2.5 w-2.5 rounded-full bg-brand-600 ring-4 ring-brand-50" />
                  <p className="text-sm font-medium text-brand-900">
                    {entry.oldStatus && entry.oldStatus !== entry.newStatus
                      ? `${entry.oldStatus} → ${entry.newStatus}`
                      : entry.newStatus}
                  </p>
                  {entry.note ? (
                    <p className="mt-0.5 text-xs text-muted-foreground">{entry.note}</p>
                  ) : null}
                  <p className="mt-0.5 text-xs text-muted-foreground/70">
                    {new Date(entry.createdAt).toLocaleString()}
                  </p>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

export default function TrackOrderPage() {
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [initialOrder, setInitialOrder] = useState('');
  const [credentials, setCredentials] = useState<{ orderNumber: string; email: string } | null>(null);

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get('order');
    if (param) setInitialOrder(param.toUpperCase());
  }, []);

  const doTrack = useCallback(async (orderNumber: string, email: string) => {
    setLoading(true);
    setError(null);
    try {
      const result = await trackOrder(orderNumber, email);
      if (result.ok && result.order) {
        setOrder(result.order);
        setCredentials({ orderNumber, email });
      } else {
        setError(result.error ?? 'Lookup failed.');
        setOrder(null);
      }
    } catch {
      setError('Lookup failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  function refresh() {
    if (credentials) doTrack(credentials.orderNumber, credentials.email);
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SiteHeader backHref="/" />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 sm:px-6">
        {order ? (
          <OrderDetails order={order} onRefresh={refresh} />
        ) : (
          <TrackForm
            onTrack={doTrack}
            loading={loading}
            error={error}
            initialOrder={initialOrder}
          />
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
