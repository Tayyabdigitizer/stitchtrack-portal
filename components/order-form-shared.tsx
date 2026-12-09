'use client';

import { useState } from 'react';
import { Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { submitDesignOrderFormData } from '@/lib/actions/orders';

export function useOrderSubmission() {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{ orderNumber: string } | null>(null);

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>,
    payload: Record<string, unknown> | null,
    designFile: File | null,
    setDesignFile: (f: File | null) => void
  ) {
    event.preventDefault();
    setError(null);
    if (submitting) return;
    if (!payload) {
      setError('Please fix the highlighted fields before submitting.');
      return;
    }
    if (!designFile) {
      setError('Please upload your design file.');
      return;
    }
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('payload', JSON.stringify(payload));
      formData.append('designFile', designFile);

      const result = await submitDesignOrderFormData(formData);
      if ('ok' in result && result.ok) {
        setConfirmation({ orderNumber: result.orderNumber! });
        setDesignFile(null);
      } else if ('error' in result && result.error) {
        setError(result.error);
      }
    } catch {
      setError('Something went wrong while submitting your order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return { submitting, error, setError, confirmation, handleSubmit };
}

export function CustomerFields({
  name,
  email,
  onName,
  onEmail,
}: {
  name: string;
  email: string;
  onName: (v: string) => void;
  onEmail: (v: string) => void;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="customer-name">
          Your Name <span className="text-destructive">*</span>
        </Label>
        <Input
          id="customer-name"
          value={name}
          onChange={(e) => onName(e.target.value)}
          placeholder="Jane Smith"
          autoComplete="name"
          required
          maxLength={120}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="customer-email">
          Email Address <span className="text-destructive">*</span>
        </Label>
        <Input
          id="customer-email"
          type="email"
          value={email}
          onChange={(e) => onEmail(e.target.value)}
          placeholder="jane@example.com"
          autoComplete="email"
          required
          maxLength={200}
        />
      </div>
    </div>
  );
}

export function SubmitSection({
  submitting,
  error,
  submitLabel,
}: {
  submitting: boolean;
  error: string | null;
  submitLabel: string;
}) {
  return (
    <div className="space-y-3">
      {error ? (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>
      ) : null}
      <Button
        type="submit"
        size="lg"
        disabled={submitting}
        className="w-full rounded-xl bg-brand-800 hover:bg-brand-700 sm:w-auto"
      >
        {submitting ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Submitting…
          </>
        ) : (
          submitLabel
        )}
      </Button>
    </div>
  );
}

export function ConfirmationScreen({
  orderNumber,
  title,
  description,
}: {
  orderNumber: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
      <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" />
      <h2 className="mt-4 text-2xl font-semibold tracking-tight text-brand-900">{title}</h2>
      {description ? <p className="mt-2 text-sm text-muted-foreground">{description}</p> : null}
      <div className="mx-auto mt-6 max-w-sm rounded-xl border border-brand-200 bg-brand-50 p-5">
        <p className="text-xs font-medium uppercase tracking-widest text-brand-600">
          Your Order ID
        </p>
        <p className="mt-1 select-all text-2xl font-bold tracking-wide text-brand-900">
          {orderNumber}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          Save this Order ID — you&apos;ll need it together with your email address to track
          your order.
        </p>
      </div>
      <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
        <a href={`/track?order=${encodeURIComponent(orderNumber)}`}>
          <Button className="w-full rounded-xl bg-brand-800 hover:bg-brand-700 sm:w-auto">
            Track This Order
          </Button>
        </a>
        <a href="/">
          <Button variant="outline" className="w-full rounded-xl sm:w-auto">
            Back to Home
          </Button>
        </a>
      </div>
    </div>
  );
}