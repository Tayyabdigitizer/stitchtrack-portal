'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Loader2,
  AlertCircle,
  Search,
  ChevronLeft,
  ChevronRight,
  Archive,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getCompletedArchive } from '@/lib/actions/admin';
import { AdminOrderDrawer } from '@/components/admin-order-drawer';

interface ArchiveOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  serviceType: string;
  quotedPrice: number | null;
  paymentStatus: string;
  completedAt: string | null;
  createdAt: string;
}

function StatusBadge({ label, className }: { label: string; className: string }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${className}`}>
      {label}
    </span>
  );
}

const PAYMENT_STYLES: Record<string, string> = {
  Unquoted: 'bg-slate-100 text-slate-700 border-slate-200',
  Pending: 'bg-amber-50 text-amber-800 border-amber-200',
  'Proof Uploaded': 'bg-sky-50 text-sky-800 border-sky-200',
  Received: 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

export default function CompletedArchivePage() {
  const [orders, setOrders] = useState<ArchiveOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [serviceType, setServiceType] = useState('all');
  const [dateFilter, setDateFilter] = useState('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getCompletedArchive(page, search, serviceType, dateFilter, customFrom, customTo);
      if (result.ok && result.orders) {
        setOrders(result.orders);
        setTotalPages(result.totalPages ?? 1);
        setTotal(result.total ?? 0);
      } else {
        setError(result.error ?? 'Could not load the archive.');
      }
    } catch {
      setError('Could not load the archive.');
    } finally {
      setLoading(false);
    }
  }, [page, search, serviceType, dateFilter, customFrom, customTo]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-brand-900">Completed Orders</h1>
        <p className="text-sm text-muted-foreground">
          Permanent records of finished work — {total} order{total === 1 ? '' : 's'} in the archive.
        </p>
      </div>

      <Card className="border-brand-900/10 shadow-sm">
        <CardContent className="p-4 sm:p-6">
          <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setPage(1);
                    setSearch(searchInput);
                  }
                }}
                placeholder="Search order, name, or email…"
                className="pl-9"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Service Type</Label>
              <Select
                value={serviceType}
                onValueChange={(v) => {
                  setServiceType(v);
                  setPage(1);
                }}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="embroidery">Embroidery</SelectItem>
                  <SelectItem value="vector">Vector</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Completed</Label>
              <Select
                value={dateFilter}
                onValueChange={(v) => {
                  setDateFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All time</SelectItem>
                  <SelectItem value="today">Today</SelectItem>
                  <SelectItem value="week">This Week</SelectItem>
                  <SelectItem value="month">This Month</SelectItem>
                  <SelectItem value="custom">Custom Range</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {dateFilter === 'custom' ? (
              <div className="flex items-end gap-2">
                <div className="flex-1 space-y-1">
                  <Label className="text-xs text-muted-foreground">From</Label>
                  <Input type="date" value={customFrom} onChange={(e) => { setCustomFrom(e.target.value); setPage(1); }} />
                </div>
                <div className="flex-1 space-y-1">
                  <Label className="text-xs text-muted-foreground">To</Label>
                  <Input type="date" value={customTo} onChange={(e) => { setCustomTo(e.target.value); setPage(1); }} />
                </div>
              </div>
            ) : (
              <Button
                variant="outline"
                className="rounded-xl"
                onClick={() => {
                  setPage(1);
                  setSearch(searchInput);
                }}
              >
                Apply Search
              </Button>
            )}
          </div>

          {error ? (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </div>
          ) : null}

          {loading && orders.length === 0 ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
            </div>
          ) : orders.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-14 text-center">
              <Archive className="h-8 w-8 text-muted-foreground/50" />
              <p className="text-sm text-muted-foreground">
                No completed orders match these filters.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-brand-900/10 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="py-2.5 pr-3 font-medium">Order</th>
                    <th className="py-2.5 pr-3 font-medium">Customer</th>
                    <th className="py-2.5 pr-3 font-medium">Service</th>
                    <th className="py-2.5 pr-3 font-medium">Price</th>
                    <th className="py-2.5 pr-3 font-medium">Payment</th>
                    <th className="py-2.5 pr-3 font-medium">Completed</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => (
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
                      <td className="py-3 pr-3 font-semibold text-brand-900">
                        {o.quotedPrice != null ? `$${Number(o.quotedPrice).toFixed(2)}` : '—'}
                      </td>
                      <td className="py-3 pr-3">
                        <StatusBadge
                          label={o.paymentStatus}
                          className={PAYMENT_STYLES[o.paymentStatus] ?? ''}
                        />
                      </td>
                      <td className="py-3 pr-3 text-xs text-muted-foreground">
                        {o.completedAt ? new Date(o.completedAt).toLocaleDateString() : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {totalPages > 1 ? (
            <div className="mt-5 flex items-center justify-between">
              <p className="text-xs text-muted-foreground">
                Page {page} of {totalPages}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ) : null}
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
