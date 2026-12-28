/**
 * Material berishda: brigada va smeta ishini RO'YXATDAN tanlash (yozilmaydi) + ekranda qabul qiluvchi imzosi.
 * Brigada → «кому отпущено», ish → izoh (М-11 da ko'rinadi). Ro'yxat o'qilmasa maydon ko'rsatilmaydi — qo'lda yozish qoladi.
 */
import { useEffect, useState } from 'react';
import { t } from '../../i18n/til';
import { brigadalarOl, ishlarOl } from '../../api/t2-maydon';
import { hujjatYukla } from '../../api/t2-hujjat-canonical';
import type { MBrigada, MIsh } from '../../lib/quruvchi/maydon';

export const brigadaMatni = (b: MBrigada): string => `Бригада «${b.nom}»${b.brigadir ? ` (${b.brigadir})` : ''}`;
export const ishMatni = (i: MIsh): string => `Работа: ${i.kod ? `${i.kod} ` : ''}${i.nom}`;

export function BerishMalumot({ kompaniyaId, obyektId, onBrigada, onIsh }: {
  kompaniyaId: number; obyektId: number; onBrigada: (matn: string) => void; onIsh: (matn: string) => void;
}) {
  const [brigadalar, setBrigadalar] = useState<MBrigada[] | null>(null);
  const [ishlar, setIshlar] = useState<MIsh[] | null>(null);
  const [qidir, setQidir] = useState('');
  const [ish, setIsh] = useState<MIsh | null>(null);
  useEffect(() => {
    let faol = true;
    setBrigadalar(null); setIsh(null); setQidir(''); onBrigada(''); onIsh('');
    void (async () => {
      try { const r = await brigadalarOl(kompaniyaId, { obyektId }); if (faol && r.ok) setBrigadalar(r.brigadalar.filter((b) => b.holat === 'faol')); } catch { /* maydon ko'rsatilmaydi */ }
    })();
    return () => { faol = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kompaniyaId, obyektId]);
  useEffect(() => {
    let faol = true;
    setIshlar(null);
    const id = setTimeout(() => {
      void (async () => {
        try { const r = await ishlarOl(kompaniyaId, obyektId, qidir.trim()); if (faol && r.ok) setIshlar(r.qatorlar); } catch { /* maydon ko'rsatilmaydi */ }
      })();
    }, qidir ? 300 : 0);
    return () => { faol = false; clearTimeout(id); };
  }, [kompaniyaId, obyektId, qidir]);
  const cls = 'min-h-[48px] w-full rounded-md border border-[var(--border-strong)] bg-bg px-3 text-[14px] text-text';
  return <div className="flex flex-col gap-2" data-testid="berish-malumot">
    {!!brigadalar?.length && <label className="flex flex-col gap-1 text-[12px] text-text-dim">{t('Brigada')}
      <select className={cls} defaultValue="" onChange={(e) => { const b = brigadalar.find((x) => String(x.id) === e.target.value); onBrigada(b ? brigadaMatni(b) : ''); }}>
        <option value="">{t('Tanlanmagan')}</option>
        {brigadalar.map((b) => <option key={b.id} value={b.id}>{b.nom}{b.brigadir ? ` — ${b.brigadir}` : ''}</option>)}
      </select></label>}
    {(ishlar != null || qidir) && <div className="flex flex-col gap-1 text-[12px] text-text-dim">
      <span>{t('Qaysi ishga (smeta qatori)')}</span>
      {ish ? <span className="flex items-center justify-between gap-2 rounded-md border border-border p-2 text-[13px] text-text"><span className="min-w-0 break-words">{ish.kod} {ish.nom}</span>
        <button type="button" className="fz-btn min-h-[40px]" onClick={() => { setIsh(null); onIsh(''); }}>{t('O‘zgartirish')}</button></span>
        : <><input type="search" className={cls} value={qidir} onChange={(e) => setQidir(e.target.value)} aria-label={t('Ishni qidirish')} placeholder={t('Ishni qidirish')} />
          {!!ishlar?.length && <span className="flex max-h-[160px] flex-col gap-1 overflow-y-auto">{ishlar.slice(0, 20).map((i) => <button key={i.qator_id} type="button" className="min-h-[44px] rounded-md border border-border px-3 text-left text-[13px] text-text" onClick={() => { setIsh(i); onIsh(ishMatni(i)); }}>{i.kod} {i.nom}</button>)}</span>}</>}
    </div>}
  </div>;
}

/** Imzo PNG ini hujjat sifatida saqlash. false — saqlanmadi (chaqiruvchi aytadi). */
export async function imzoSaqla(blob: Blob, p: { kompaniyaId: number; obyektId: number | null; harakatId: number }): Promise<boolean> {
  try {
    const file = new File([blob], `imzo-M11-${p.harakatId}.png`, { type: 'image/png' });
    const r = await hujjatYukla({ file, kompaniyaId: p.kompaniyaId, obyektId: p.obyektId, documentType: 'hujjat' });
    return r.ok;
  } catch { return false; }
}
