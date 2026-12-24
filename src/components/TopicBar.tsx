'use client';

import { SECTORS, type Lang, type Sector } from '@/lib/sources';
import { P4, UI } from '@/lib/i18n';

interface Props { lang: Lang; followed: Sector[]; onToggle: (sector: Sector) => void }

export default function TopicBar({ lang, followed, onToggle }: Props) {
  return (
    <section className="py-2">
      <h2 className="mb-2 text-sm font-semibold">{P4[lang].follow}</h2>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {SECTORS.map((sector) => {
          const on = followed.includes(sector);
          return (
            <button
              key={sector}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(sector)}
              className={`min-h-10 shrink-0 rounded-full border px-4 text-sm ${on ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-neutral-400/60'}`}
            >
              {on ? '✓ ' : '+ '}{UI[lang].sectors[sector]}
            </button>
          );
        })}
      </div>
    </section>
  );
}
