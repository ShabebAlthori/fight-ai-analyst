'use client';
import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

export function CopyField({ value, label, copiedLabel }: { value: string; label: string; copiedLabel: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex gap-2">
      <input readOnly value={value} aria-label={label} className="field min-w-0 flex-1 font-mono text-xs" dir="ltr" onFocus={(e) => e.currentTarget.select()} />
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            /* clipboard unavailable: the field stays selectable */
          }
        }}
        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-line-strong px-3 text-sm text-ink-2 hover:border-muted hover:text-ink"
      >
        {copied ? <Check className="size-4 text-win" aria-hidden /> : <Copy className="size-4" aria-hidden />}
        <span aria-live="polite">{copied ? copiedLabel : label}</span>
      </button>
    </div>
  );
}
