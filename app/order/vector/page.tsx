'use client';

import { useState } from 'react';
import { SiteHeader, SiteFooter } from '@/components/site-chrome';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { FileUpload } from '@/components/file-upload';
import { ChipSelect } from '@/components/chip-select';
import {
  ConfirmationScreen,
  CustomerFields,
  SubmitSection,
  useOrderSubmission,
} from '@/components/order-form-shared';
import {
  DESIGN_ACCEPTED_EXTENSIONS,
  VECTOR_FORMATS,
  VECTOR_SOURCE_ADDONS,
} from '@/lib/types';

export default function VectorOrderPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [designFile, setDesignFile] = useState<File | null>(null);
  const [formats, setFormats] = useState<string[]>([]);
  const [sourceAddons, setSourceAddons] = useState<string[]>([]);
  const [instructions, setInstructions] = useState('');

  const { submitting, error, confirmation, handleSubmit } = useOrderSubmission();

  function toggle(list: string[], value: string, setter: (v: string[]) => void) {
    setter(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  }

  if (confirmation) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <SiteHeader />
        <main className="mx-auto flex w-full max-w-2xl flex-1 items-center px-4 py-10 sm:px-6">
          <ConfirmationScreen
            orderNumber={confirmation.orderNumber}
            title="Vector Order Submitted"
            description="We've received your artwork. Our tracing team will review it and send you a quote by email shortly."
          />
        </main>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SiteHeader backHref="/" />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 sm:px-6">
        <div className="mb-8">
          <p className="text-sm font-medium uppercase tracking-widest text-brand-600">
            New Order
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-brand-900">
            Vector Tracing & Artwork
          </h1>
          <p className="mt-2 text-muted-foreground">
            Upload your artwork and pick the output formats you need. We&apos;ll reply with a
            quote by email.
          </p>
        </div>

        <form
          onSubmit={(e) =>
            handleSubmit(
              e,
              {
                serviceType: 'vector',
                customerName: name,
                customerEmail: email,
                requestedFormats: formats,
                sourceFileAddons: sourceAddons,
                additionalInstructions: instructions,
              },
              designFile,
              setDesignFile
            )
          }
          className="space-y-6"
        >
          <Card className="border-brand-900/10 shadow-sm">
            <CardContent className="space-y-5 p-6">
              <CustomerFields name={name} email={email} onName={setName} onEmail={setEmail} />

              <FileUpload
                label="Design Upload"
                required
                acceptedExtensions={DESIGN_ACCEPTED_EXTENSIONS}
                file={designFile}
                onChange={setDesignFile}
              />
            </CardContent>
          </Card>

          <Card className="border-brand-900/10 shadow-sm">
            <CardContent className="space-y-5 p-6">
              <div className="space-y-2">
                <Label>
                  Required Output Formats <span className="text-destructive">*</span>
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    Select at least one
                  </span>
                </Label>
                <ChipSelect
                  name="Required output formats"
                  options={VECTOR_FORMATS}
                  selected={formats}
                  onToggle={(v) => toggle(formats, v, setFormats)}
                />
              </div>

              <div className="space-y-2">
                <Label>
                  Source File Add-on
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    Optional
                  </span>
                </Label>
                <ChipSelect
                  name="Source file add-ons"
                  options={VECTOR_SOURCE_ADDONS}
                  selected={sourceAddons}
                  onToggle={(v) => toggle(sourceAddons, v, setSourceAddons)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="instructions">Additional Instructions</Label>
                <Textarea
                  id="instructions"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Colors, layers, sizing, deadlines…"
                  rows={3}
                  maxLength={2000}
                />
              </div>
            </CardContent>
          </Card>

          <SubmitSection
            submitting={submitting}
            error={error}
            submitLabel="Submit Vector Order"
          />
        </form>
      </main>
      <SiteFooter />
    </div>
  );
}
