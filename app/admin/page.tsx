'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Loader2,
  AlertCircle,
  RefreshCw,
  Inbox,
  RotateCcw,
  FileText,
  DollarSign,
  CheckCircle2,
  BadgeDollarSign,
  Truck,
  Search,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { AdminOrderDrawer } from '@/components/admin-order-drawer';
import { getAdminDashboard } from '@/lib/actions/admin';
import type { AdminQueueOrder } from '@/lib/actions/admin';
import { ORDER_STATUS_STYLES, PAYMENT_STATUS_STYLES, formatFileSize } from '@/lib/types';
import type { OrderStatus, PaymentStatus } from '@/lib/types';

interface Summary {
  activeOrders: number;
  revisionRequested: number;
  submitted: number;
  quoted: number;
  inProcess: number;
  delivered: number;
  totalQuoted: number;
  completedValue: number;
  receivedPayments: number;
}

function SummaryCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
}) {
  return (
    <Card className="border-brand-900/10 shadow-sm">
      <CardContent className="flex items-center gap-3 p-4">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone}`}>
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          <p className="truncate text-lg font-bold tracking-tight text-brand-900">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function StatusBadge({ label, className }: { label: string; className: string }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${className}`}>
      {label}
    </span>
  );
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<AdminQueueOrder[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getAdminDashboard();
      if (result.ok && result.orders && result.summary) {
        setData(result.orders);
        setSummary(result.summary);
      } else {
        setError(result.error ?? 'Could not load the dashboard.');
      }
    } catch {
      setError('Could not load the dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = data.filter((o) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      o.orderNumber.toLowerCase().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      o.customerEmail.toLowerCase().includes(q)
    );
  });

  const summaryCards = summary
    ? [
        { label: 'Total Active Orders', value: String(summary.activeOrders), icon: Inbox, tone: 'bg-brand-50 text-brand-700' },
        { label: 'Revision Requested', value: String(summary.revisionRequested), icon: RotateCcw, tone: 'bg-orange-50 text-orange-700' },
        { label: 'Submitted', value: String(summary.submitted), icon: FileText, tone: 'bg-slate-100 text-slate-700' },
        { label: 'Quoted', value: String(summary.quoted), icon: DollarSign, tone: 'bg-amber-50 text-amber-700' },
        { label: 'In Process', value: String(summary.inProcess), icon: RefreshCw, tone: 'bg-sky-50 text-sky-700' },
        { label: 'Delivered', value: String(summary.delivered), icon: Truck, tone: 'bg-emerald-50 text-emerald-700' },
        { label: 'Total Quoted', value: `$${summary.totalQuoted.toFixed(2)}`, icon: BadgeDollarSign, tone: 'bg-brand-50 text-brand-700' },
        { label: 'Completed Value', value: `$${summary.completedValue.toFixed(2)}`, icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-700' },
        { label: 'Received Payments', value: `$${summary.receivedPayments.toFixed(2)}`, icon: BadgeDollarSign, tone: 'bg-sky-50 text-sky-700' },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-brand-900">Order Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Active orders sorted by priority — revisions first, newest activity on top.
          </p>
        </div>
        <Button variant="outline" onClick={load} disabled={loading} className="rounded-xl">
          <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {summary ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {summaryCards.map((c) => (
            <SummaryCard key={c.label} {...c} />
          ))}
        </div>
      ) : null}

      {error ? (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>
      ) : null}

      <Card className="border-brand-900/10 shadow-sm">
        <CardContent className="p-4 sm:p-6">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-semibold text-brand-900">
              Active Orders Queue
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                ({filtered.length})
              </span>
            </h2>
            <div className="relative sm:w-72">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search order, name, or email…"
                className="pl-9"
              />
            </div>
          </div>

          {loading && data.length === 0 ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No active orders right now.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1100px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-brand-900/10 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="py-2.5 pr-3 font-medium">Order</th>
                    <th className="py-2.5 pr-3 font-medium">Customer</th>
                    <th className="py-2.5 pr-3 font-medium">Service</th>
                    <th className="py-2.5 pr-3 font-medium">Preview</th>
                    <th className="py-2.5 pr-3 font-medium">Size</th>
                    <th className="py-2.5 pr-3 font-medium">Formats</th>
                    <th className="py-2.5 pr-3 font-medium">Source File</th>
                    <th className="py-2.5 pr-3 font-medium">Fabric</th>
                    <th className="py-2.5 pr-3 font-medium">Submitted</th>
                    <th className="py-2.5 pr-3 font-medium">Updated</th>
                    <th className="py-2.5 pr-3 font-medium">Status</th>
                    <th className="py-2.5 pr-3 font-medium">Payment</th>
                    <th className="py-2.5 pr-3 font-medium">Price</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((o) => (
                    <tr
                      key={o.id}
                      onClick={() => {
                        setSelectedOrderId(o.id);
                        setDrawerOpen(true);
                      }}
                      className="cursor-pointer border-b border-brand-900/5 transition hover:bg-brand-50/60"
                    >
                      <td className="py-3 pr-3 font-semibold text-brand-900">{o.orderNumber}</td>
                      <td className="py-3 pr-3">
                        <div className="font-medium text-brand-900">{o.customerName}</div>
                        <div className="text-xs text-muted-foreground">{o.customerEmail}</div>
                      </td>
                      <td className="py-3 pr-3">
                        <StatusBadge
                          label={o.serviceType === 'embroidery' ? 'Embroidery' : 'Vector'}
                          className={
                            o.serviceType === 'embroidery'
                              ? 'border-brand-200 bg-brand-50 text-brand-800'
                              : 'border-sky-200 bg-sky-50 text-sky-800'
                          }
                        />
                      </td>
                      <td className="py-3 pr-3">
                        {o.previewUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={o.previewUrl}
                            alt="Design"
                            className="h-10 w-10 rounded-lg border border-brand-100 bg-slate-50 object-cover"
                          />
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-xs">
                        {o.serviceType === 'embroidery' && (o.embroideryWidth || o.embroideryHeight)
                          ? `${o.embroideryWidth ?? '—'} × ${o.embroideryHeight ?? '—'} ${o.sizeUnit === 'cm' ? 'cm' : 'in'}`
                          : '—'}
                      </td>
                      <td className="py-3 pr-3 text-xs">{o.requestedFormats.join(', ') || '—'}</td>
                      <td className="py-3 pr-3 text-xs">{o.sourceFileRequest.join(', ') || '—'}</td>
                      <td className="max-w-[140px] truncate py-3 pr-3 text-xs text-muted-foreground" title={o.fabricNotes ?? ''}>
                        {o.fabricNotes || '—'}
                      </td>
                      <td className="py-3 pr-3 text-xs text-muted-foreground">
                        {new Date(o.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 pr-3 text-xs text-muted-foreground">
                        {new Date(o.updatedAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 pr-3">
                        <StatusBadge label={o.orderStatus} className={ORDER_STATUS_STYLES[o.orderStatus as OrderStatus] ?? ''} />
                      </td>
                      <td className="py-3 pr-3">
                        <StatusBadge
                          label={o.paymentStatus}
                          className={PAYMENT_STATUS_STYLES[o.paymentStatus as PaymentStatus] ?? ''}
                        />
                      </td>
                      <td className="py-3 pr-3 font-semibold text-brand-900">
                        {o.quotedPrice != null ? `$${Number(o.quotedPrice).toFixed(2)}` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <AdminOrderDrawer
        orderId={selectedOrderId}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onChanged={load}
      />
    </div>
  );
}
