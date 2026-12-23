/** Superadmin: bugungi Google marshrut so'rovlari soni va kunlik chegara (/api/xarita). */
import { useEffect, useState } from 'react';
import { t } from '../../../i18n/til';

export function hisobOqiJavob(x: unknown): { google: boolean; bugun: number; chegara: number } | null {
  const o = x as { ok?: unknown; provayder?: unknown; hisob?: { bugun?: unknown; chegara?: unknown } } | null;
  const h = o?.hisob;
  return o?.ok === true && h && typeof h.bugun === 'number' && typeof h.chegara === 'number' ? { google: o.provayder === 'google', bugun: h.bugun, chegara: h.chegara } : null;
}

export function XaritaHisobi() {
  const [h, setH] = useState<ReturnType<typeof hisobOqiJavob>>(null);
  useEffect(() => {
    let tirik = true;
    void (async () => {
      try { const j = await (await fetch('/api/xarita')).json(); if (tirik) setH(hisobOqiJavob(j)); } catch { /* hisob ko'rinmaydi */ }
    })();
    return () => { tirik = false; };
  }, []);
  if (!h) return null;
  return (
    <section className="rounded-xl border border-border p-4" aria-label={t('Xarita xarajati')}>
      <h2 className="m-0 text-[15px] font-semibold">{t('Xarita xarajati')}</h2>
      <p className="m-0 mt-1 text-[14px]">{h.google ? t('Bugungi marshrut so‘rovlari: {n} / {c}', { n: h.bugun, c: h.chegara }) : t('Google Maps yoqilmagan: xarita OpenStreetMap da ishlayapti.')}</p>
    </section>
  );
}
