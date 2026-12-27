/**
 * «Qabul qilish» uchun tayyor manbalar (qayta yozilmaydi): darvozadan kirgan mashina (qorovul yozuvi) va
 * ta'minotchi yozgan xarid (kelishi kutilmoqda). O'qib bo'lmasa — ro'yxat ko'rsatilmaydi, qo'lda qabul ishlayveradi.
 */
import { useCallback, useEffect, useState } from 'react';
import { t, raqamFormatla } from '../../i18n/til';
import { darvozaOl } from '../../api/t2-darvoza';
import { xaridNavbatOl, type XaridQator } from '../../api/t2-xarid';
import { omborJoriyNarx } from '../../api/t2-ombor';
import { soat } from '../../lib/darvoza/mantiq';
import type { DvYozuv } from '../../lib/darvoza/tur';

/** Shu obyektda bugun kirgan mashinalar (tuzatilmaganlar, oxirgi 4 ta). */
export function useDarvozaMashinalari(kompaniyaId: number, obyektId: number | null): DvYozuv[] {
  const [royxat, setRoyxat] = useState<{ o: number; y: DvYozuv[] } | null>(null);
  useEffect(() => {
    if (obyektId == null) return;
    let faol = true;
    void (async () => {
      try {
        const r = await darvozaOl(kompaniyaId, obyektId);
        if (faol && r.ok && r.natija.t === 'obyekt') setRoyxat({ o: obyektId, y: r.natija.holat.yozuvlar.filter((y) => y.tur === 'mashina_kirdi' && !y.tuzatildi).slice(0, 4) });
      } catch { /* darvoza yo'q yoki ruxsat yo'q — karta ko'rsatilmaydi */ }
    })();
    return () => { faol = false; };
  }, [kompaniyaId, obyektId]);
  return royxat && royxat.o === obyektId ? royxat.y : [];
}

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

export function DarvozaKartalari({ mashinalar, tanlangan, onTanla }: { mashinalar: DvYozuv[]; tanlangan: string | null; onTanla: (y: DvYozuv) => void }) {
  if (!mashinalar.length) return null;
  return <div className="flex flex-col gap-1" data-testid="darvoza-kartalar">
    <span className="text-[12px] text-text-dim">{t('Darvozadan kirdi — bosing, o‘zi to‘ladi')}</span>
    {mashinalar.map((y) => <button key={y.operationId} type="button" aria-pressed={tanlangan === y.operationId} className={`${tugma} ${tanlangan === y.operationId ? 'border-accent bg-accent/15' : 'border-border'}`} onClick={() => onTanla(y)}>
      <b>{y.raqam ?? t('Raqamsiz')}</b> · {soat(y.vaqt)}{y.matn ? ` · ${y.matn}` : ''}</button>)}
  </div>;
}

export function XaridKartalari({ xaridlar, tanlangan, onTanla }: { xaridlar: XaridQator[]; tanlangan: number | null; onTanla: (x: XaridQator) => void }) {
  if (!xaridlar.length) return null;
  return <div className="flex flex-col gap-1" data-testid="xarid-kartalar">
    <span className="text-[12px] text-text-dim">{t('Sotib olingan, kelishi kutilmoqda — bosing')}</span>
    {xaridlar.slice(0, 8).map((x) => <button key={x.id} type="button" aria-pressed={tanlangan === x.id} className={`${tugma} ${tanlangan === x.id ? 'border-accent bg-accent/15' : 'border-border'}`} onClick={() => onTanla(x)}>
      {x.nomi} — {n(x.miqdor)} {x.birligi} · {x.yetkazuvchi}</button>)}
  </div>;
}
