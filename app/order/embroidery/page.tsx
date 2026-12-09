'use client';

import { useMemo, useState } from 'react';
import { SiteHeader, SiteFooter } from '@/components/site-chrome';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
  EMBROIDERY_FORMATS,
  EMBROIDERY_SOURCE_ADDONS,
  FABRIC_OPTIONS,
} from '@/lib/types';

export default function EmbroideryOrderPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [designFile, setDesignFile] = useState<File | null>(null);
  const [width, setWidth] = useState('');
  const [height, setHeight] = useState('');
  const [sizeUnit, setSizeUnit] = useState<'inches' | 'cm'>('inches');
  const [formats, setFormats] = useState<string[]>([]);
  const [sourceAddons, setSourceAddons] = useState<string[]>([]);
  const [fabrics, setFabrics] = useState<string[]>([]);
  const [fabricDetails, setFabricDetails] = useState('');
  const [instructions, setInstructions] = useState('');

  const { submitting, error, confirmation, handleSubmit } = useOrderSubmission();

  const dimensionError = useMemo(() => {
    if (width !== '' || height !== '') return null;
    return null;
  }, [width, height]);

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
            title="Embroidery Order Submitted"
            description="We've received your design. Our digitizing team will review it and send you a quote by email shortly."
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
            Embroidery Digitizing
          </h1>
          <p className="mt-2 text-muted-foreground">
            Upload your artwork and tell us the formats you need. We&apos;ll reply with a
            quote by email.
          </p>
        </div>

        <form
          onSubmit={(e) =>
            handleSubmit(
              e,
              {
                serviceType: 'embroidery',
                customerName: name,
                customerEmail: email,
                width,
                height,
                sizeUnit,
                requestedFormats: formats,
                sourceFileAddons: sourceAddons,
                fabricSelections: fabrics,
                fabricDetails,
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
              <div>
                <h3 className="text-sm font-semibold text-brand-900">Embroidery Size</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  At least one dimension (width or height) is required.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="width">Width</Label>
                  <Input
                    id="width"
                    type="number"
                    min="0"
                    step="any"
                    inputMode="decimal"
                    value={width}
                    onChange={(e) => setWidth(e.target.value)}
                    placeholder="e.g. 4"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="height">Height</Label>
                  <Input
                    id="height"
                    type="number"
                    min="0"
                    step="any"
                    inputMode="decimal"
                    value={height}
                    onChange={(e) => setHeight(e.target.value)}
                    placeholder="e.g. 6"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="unit">Unit</Label>
                  <Select value={sizeUnit} onValueChange={(v) => setSizeUnit(v as 'inches' | 'cm')}>
                    <SelectTrigger id="unit">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="inches">Inches</SelectItem>
                      <SelectItem value="cm">Centimeters</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {dimensionError ? (
                <p className="text-xs font-medium text-destructive">{dimensionError}</p>
              ) : null}

              <div className="space-y-2">
                <Label>
                  Required Embroidery Formats <span className="text-destructive">*</span>
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    Select at least one
                  </span>
                </Label>
                <ChipSelect
                  name="Required formats"
                  options={EMBROIDERY_FORMATS}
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
                  options={EMBROIDERY_SOURCE_ADDONS}
                  selected={sourceAddons}
                  onToggle={(v) => toggle(sourceAddons, v, setSourceAddons)}
                />
              </div>
            </CardContent>
          </Card>

          <Card className="border-brand-900/10 shadow-sm">
            <CardContent className="space-y-5 p-6">
              <div className="space-y-2">
                <Label>Fabric / Material</Label>
                <ChipSelect
                  name="Fabric types"
                  options={FABRIC_OPTIONS}
                  selected={fabrics}
                  onToggle={(v) => toggle(fabrics, v, setFabrics)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fabric-details">Fabric details</Label>
                <Textarea
                  id="fabric-details"
                  value={fabricDetails}
                  onChange={(e) => setFabricDetails(e.target.value)}
                  placeholder="Anything specific about the fabric or placement…"
                  rows={2}
                  maxLength={500}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="instructions">Additional Instructions</Label>
                <Textarea
                  id="instructions"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Thread colors, stitch style, deadlines…"
                  rows={3}
                  maxLength={2000}
                />
              </div>
            </CardContent>
          </Card>

          <SubmitSection
            submitting={submitting}
            error={error}
            submitLabel="Submit Embroidery Order"
          />
        </form>
      </main>
      <SiteFooter />
    </div>
  );
}
