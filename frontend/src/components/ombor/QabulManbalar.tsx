/**
 * «Qabul qilish» uchun tayyor manbalar (qayta yozilmaydi): ta'minotchi yozgan xarid (kelishi kutilmoqda).
 * Darvozadan kirgan mashinalar — DarvozaKutmoqda.tsx. O'qib bo'lmasa — ro'yxat ko'rsatilmaydi, qo'lda qabul ishlayveradi.
 */
import { useCallback, useEffect, useState } from 'react';
import { t, raqamFormatla } from '../../i18n/til';
import { xaridNavbatOl, type XaridQator } from '../../api/t2-xarid';
import { omborJoriyNarx } from '../../api/t2-ombor';

/** Shu obyekt bo'yicha «sotib olindi, hali kelmagan» xaridlar. */
export function useKelayotganXaridlar(kompaniyaId: number, obyektId: number | null): { xaridlar: XaridQator[]; yangila: () => void } {
  const [royxat, setRoyxat] = useState<{ k: number; q: XaridQator[] } | null>(null);
  const [urinish, setUrinish] = useState(0);
  useEffect(() => {
    if (obyektId == null) return;
    let faol = true;
    void (async () => {
      try {
        const r = await xaridNavbatOl(kompaniyaId);
        if (faol && r.ok && r.natija.imkon.qabul) setRoyxat({ k: kompaniyaId, q: r.natija.kelishi });
      } catch { /* xarid yo'li yo'q — zayavka va qo'lda qabul ishlaydi */ }
    })();
    return () => { faol = false; };
  }, [kompaniyaId, obyektId, urinish]);
  const yangila = useCallback(() => setUrinish((x) => x + 1), []);
  return { xaridlar: royxat && royxat.k === kompaniyaId ? royxat.q.filter((x) => x.obyekt_id === obyektId) : [], yangila };
}

/** Oxirgi ma'lum narx (faqat QQS siz) — narx sakrashini solishtirish uchun. */
export function useOxirgiNarx(kompaniyaId: number, skladId: number, nomi: string, birligi: string, kerak: boolean): number | null {
  const [v, setV] = useState<{ kalit: string; narx: number | null } | null>(null);
  const kalit = `${skladId}|${nomi.trim()}|${birligi.trim()}`;
  useEffect(() => {
    if (!kerak || !nomi.trim() || !birligi.trim()) return;
    let faol = true;
    const id = setTimeout(() => {
      void (async () => {
        try {
          const r = await omborJoriyNarx(kompaniyaId, skladId, nomi.trim(), birligi.trim());
          if (faol && r.ok) setV({ kalit, narx: r.nds_holati === 'nds_siz' ? r.narx : null });
        } catch { /* solishtirilmaydi */ }
      })();
    }, 250);
    return () => { faol = false; clearTimeout(id); };
  }, [kompaniyaId, skladId, nomi, birligi, kerak, kalit]);
  return v && v.kalit === kalit ? v.narx : null;
}

const tugma = 'min-h-[48px] rounded-md border px-3 py-1 text-left text-[14px]';
const n = (x: number) => raqamFormatla(x, { maximumFractionDigits: 3 });

export function XaridKartalari({ xaridlar, tanlangan, onTanla }: { xaridlar: XaridQator[]; tanlangan: number | null; onTanla: (x: XaridQator) => void }) {
  if (!xaridlar.length) return null;
  return <div className="flex flex-col gap-1" data-testid="xarid-kartalar">
    <span className="text-[12px] text-text-dim">{t('Sotib olingan, kelishi kutilmoqda — bosing')}</span>
    {xaridlar.slice(0, 8).map((x) => <button key={x.id} type="button" aria-pressed={tanlangan === x.id} className={`${tugma} ${tanlangan === x.id ? 'border-accent bg-accent/15' : 'border-border'}`} onClick={() => onTanla(x)}>
      {x.nomi} — {n(x.miqdor)} {x.birligi} · {x.yetkazuvchi}</button>)}
  </div>;
}
