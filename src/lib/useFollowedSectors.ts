'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { SECTORS, type Sector } from './sources';
import { tap, telegramUserId } from './zena-telegram';

interface Saved { sectors: Sector[]; synced: boolean }

const keyFor = (id: string | null) => `zena:prefs:${id ?? 'guest'}`;

function readLocal(id: string | null): Saved | null {
  try {
    const value = JSON.parse(localStorage.getItem(keyFor(id)) ?? 'null') as Saved | null;
    return value && Array.isArray(value.sectors) ? value : null;
  } catch {
    return null;
  }
}

function writeLocal(id: string | null, value: Saved) {
  try { localStorage.setItem(keyFor(id), JSON.stringify(value)); } catch { /* storage blocked */ }
}

export function useFollowedSectors() {
  const [followed, setFollowed] = useState<Sector[]>([]);
  const current = useRef<Sector[]>([]);
  const touched = useRef(false);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const apply = (sectors: Sector[]) => {
    current.current = sectors;
    setFollowed(sectors);
  };

  // Saves run one at a time so quick taps cannot arrive out of order.
  const push = useCallback((id: string, sectors: Sector[]) => {
    queue.current = queue.current.then(async () => {
      try {
        const res = await fetch('/api/prefs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: id, sectors }),
        });
        if (res.ok && current.current.join() === sectors.join()) writeLocal(id, { sectors, synced: true });
      } catch { /* kept locally, retried on next open */ }
    });
  }, []);

  useEffect(() => {
    const id = telegramUserId();
    const local = readLocal(id);
    if (local) apply(local.sectors);
    if (!id) return;
    if (local && !local.synced) {
      push(id, local.sectors);
      return;
    }
    fetch(`/api/prefs?userId=${id}`)
      .then((res) => (res.ok ? (res.json() as Promise<{ sectors: Sector[] | null }>) : null))
      .then((data) => {
        if (!data?.sectors || touched.current) return;
        apply(data.sectors);
        writeLocal(id, { sectors: data.sectors, synced: true });
      })
      .catch(() => { /* offline: local copy stands */ });
  }, [push]);

  const toggle = useCallback((sector: Sector) => {
    tap();
    touched.current = true;
    const next = SECTORS.filter((s) => (s === sector) !== current.current.includes(s));
    apply(next);
    const id = telegramUserId();
    writeLocal(id, { sectors: next, synced: false });
    if (id) push(id, next);
  }, [push]);

  return { followed, toggle };
}
