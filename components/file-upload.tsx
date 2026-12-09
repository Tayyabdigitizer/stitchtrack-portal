'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { UploadCloud, X, File as FileIcon, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatFileSize, MAX_FILE_SIZE_MB } from '@/lib/types';

interface FileUploadProps {
  label: string;
  required?: boolean;
  acceptedExtensions: readonly string[];
  file: File | null;
  onChange: (file: File | null) => void;
  error?: string;
}

function isImagePreviewable(name: string): boolean {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return ['png', 'jpg', 'jpeg', 'svg'].includes(ext);
}

export function FileUpload({
  label,
  required,
  acceptedExtensions,
  file,
  onChange,
  error,
}: FileUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const acceptAttr = acceptedExtensions.map((e) => `.${e}`).join(',');

  useEffect(() => {
    if (file && isImagePreviewable(file.name)) {
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setPreviewUrl(null);
  }, [file]);

  const handleFile = useCallback(
    (candidate: File) => {
      const ext = candidate.name.split('.').pop()?.toLowerCase() ?? '';
      if (!acceptedExtensions.includes(ext)) {
        setLocalError(`"${candidate.name}" is not an accepted file type.`);
        return;
      }
      if (candidate.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
        setLocalError(`"${candidate.name}" is larger than ${MAX_FILE_SIZE_MB}MB.`);
        return;
      }
      setLocalError(null);
      onChange(candidate);
    },
    [acceptedExtensions, onChange]
  );

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-brand-900">
        {label}
        {required ? <span className="ml-1 text-destructive">*</span> : null}
      </label>

      {!file ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) handleFile(dropped);
          }}
          className={cn(
            'flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-8 text-center transition',
            dragging
              ? 'border-brand-600 bg-brand-50'
              : 'border-brand-200 bg-brand-50/40 hover:border-brand-600 hover:bg-brand-50'
          )}
        >
          <UploadCloud className="h-8 w-8 text-brand-600" />
          <span className="text-sm font-medium text-brand-900">
            Click to upload or drag & drop
          </span>
          <span className="text-xs text-muted-foreground">
            {acceptedExtensions.map((e) => e.toUpperCase()).join(', ')} — max {MAX_FILE_SIZE_MB}MB
          </span>
        </button>
      ) : (
        <div className="rounded-xl border border-brand-200 bg-white p-3 shadow-sm">
          <div className="flex items-center gap-3">
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt="Design preview"
                className="h-16 w-16 rounded-lg border border-brand-100 bg-slate-50 object-contain"
              />
            ) : (
              <span className="flex h-16 w-16 items-center justify-center rounded-lg border border-brand-100 bg-brand-50">
                <FileIcon className="h-7 w-7 text-brand-600" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-brand-900" title={file.name}>
                {file.name}
              </p>
              <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                Ready ({formatFileSize(file.size)})
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => inputRef.current?.click()}
              >
                Replace
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-destructive hover:text-destructive"
                onClick={() => {
                  setLocalError(null);
                  onChange(null);
                }}
              >
                <X className="mr-1 h-3.5 w-3.5" />
                Remove
              </Button>
            </div>
          </div>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={acceptAttr}
        className="hidden"
        onChange={(e) => {
          const selected = e.target.files?.[0];
          if (selected) handleFile(selected);
          e.target.value = '';
        }}
      />

      {(localError || error) && (
        <p className="text-xs font-medium text-destructive">{localError || error}</p>
      )}
    </div>
  );
}
