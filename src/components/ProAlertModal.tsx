'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Lang } from '@/lib/sources';
import { P4 } from '@/lib/i18n';
import { tap } from '@/lib/zena-telegram';

export default function ProAlertModal({ lang }: { lang: Lang }) {
  const [open, setOpen] = useState(false);
  const [simulated, setSimulated] = useState(false);
  const t = P4[lang];

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <button type="button" onClick={() => { tap(); setSimulated(false); setOpen(true); }}
        className="min-h-9 shrink-0 rounded-full border border-amber-500 px-3 text-xs font-semibold">
        {t.pill}
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center" onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label={t.title} onClick={(e) => e.stopPropagation()}
            className="max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-4 text-neutral-900 sm:rounded-2xl">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-bold">{t.title}</h2>
              <button type="button" autoFocus aria-label={t.close} onClick={() => setOpen(false)} className="min-h-10 min-w-10 text-xl">✕</button>
            </div>
            <p className="mb-3 rounded-lg bg-amber-100 p-2 text-xs">{t.notice}</p>
            {t.tiers.map((tier, i) => (
              <div key={tier.name} className="mb-3 rounded-xl border border-neutral-300 p-3">
                <h3 className="font-semibold">{tier.name}</h3>
                <p className="text-sm font-bold text-emerald-800">{tier.price}</p>
                <p className="mt-1 text-sm">{tier.body}</p>
                {i === 1 && (
                  <>
                    <button type="button" onClick={() => { tap(); setSimulated(true); }}
                      className="mt-3 min-h-11 w-full rounded-lg bg-emerald-700 px-3 text-sm font-semibold text-white">
                      {t.pay}
                    </button>
                    {simulated && <p role="status" className="mt-2 text-sm">{t.simulated}</p>}
                  </>
                )}
              </div>
            ))}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
