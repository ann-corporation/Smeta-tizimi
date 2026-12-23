import { useEffect, useMemo, useState } from 'react';
import { t } from '../../i18n/til';
import type { F2Qator } from '../../lib/f2-tayyor';
import type { Kuzatuv } from '../../lib/taminot-nazorat/kuzatuv';
import { materialmi } from '../../lib/taminot-nazorat/materialmi';
import { realNarxTopuvchi, yopishTahlili } from '../../lib/taminot-nazorat/solishtirma';
import { asosMatni } from './ArzonYopilgan';
import { foiz, pul } from './matn';

type Asos = { kid: number; kuz: Kuzatuv[]; kalitOl: (nomi: string, birlik: string | null) => string | null };
const solishtiriladi = (q: F2Qator) => materialmi(q) && !q.narxsiz && !q.xato && q.hajm !== 0;

/**
 * F-2 tayyorlashda OGOHLANTIRISH: smeta narxi haqiqiy kirim narxidan past bo'lgan material. Hech narsani to'smaydi, F-2 hajmi, narxi va summasiga tegmaydi.
 * Narx kuzatuvi yo'q, ruxsat yo'q yoki server javob bermasa — ko'rinmaydi.
 */
export function F2NarxSignali({ kompaniyaId, oy, qatorlar, onOtish }: { kompaniyaId: number; oy: string; qatorlar: readonly F2Qator[]; onOtish: (id: number) => void }) {
  const [a, setA] = useState<Asos | null>(null); const [hammasi, setHammasi] = useState(false);
  // Solishtiradigan narsa (hajmi va narxi bor material) bo'lmasa narxlar o'qilmaydi: sahifa ochilishiga ortiqcha so'rov qo'shilmaydi.
  const kerak = useMemo(() => qatorlar.some(solishtiriladi), [qatorlar]);
  useEffect(() => {
    if (!kerak) return;
    let jonli = true;
    void (async () => {
      const m = await import('../../api/t2-taminot-nazorat'), r = await m.narxKuzatuvlari(kompaniyaId);
      if (!r.ok || !r.d.qatorlar.length) return;
      const kalitOl = await m.materialKalitOl(kompaniyaId);
      if (jonli) setA({ kid: kompaniyaId, kuz: r.d.qatorlar, kalitOl });
    })().catch(() => undefined);
    return () => { jonli = false; };
  }, [kompaniyaId, kerak]);
  const real = useMemo(() => (a ? realNarxTopuvchi(a.kuz) : null), [a]);
  const r = useMemo(() => (a && real ? yopishTahlili(qatorlar.filter(solishtiriladi)
    .map((q) => ({ ref: q.id, nomi: q.nom, birligi: q.birlik, hajm: q.hajm, narx: q.narx, gacha: `${oy.slice(0, 7)}-31`, akt: String(q.id) })), real, a.kalitOl) : null), [a, real, qatorlar, oy]);
  if (!a || a.kid !== kompaniyaId || !r?.tekshirildi) return null;
  return <section className="fz-card p-3 text-[13px]" data-testid="f2-narx-signali" aria-label={t('Haqiqiy narx bilan solishtirish')}>
    <h3 className="m-0 text-[13px] font-semibold text-text">{t('Haqiqiy narx bilan solishtirish')}</h3>
    {r.arzon.length === 0 ? <p className="m-0 mt-1">{t('{n} ta material tekshirildi: smeta narxi kirim narxidan past emas.', { n: r.tekshirildi })}</p> : <>
      <p className="m-0 mt-1 text-warn">{t('{n} ta material kirim narxidan arzon yopilyapti: {s} so‘m zarar.', { n: r.arzon.length, s: pul(r.zarar) })}</p>
      <ul className="m-0 mt-1 list-none p-0">{r.arzon.slice(0, hammasi ? 200 : 5).map((x) => <li key={x.kalit} className="border-b border-border last:border-0"><button type="button" className="min-h-[44px] w-full py-2 text-left" onClick={() => onOtish(x.ref)}>
        <span className="block break-words font-medium">{x.nomi}</span>
        <span className="block">{t('Smeta narxi haqiqiy narxdan {f} past: {s} so‘m zarar.', { f: foiz(-x.foiz), s: pul(x.zarar) })}</span>
        <span className="block break-words text-[12px] text-text-dim">{asosMatni(x.real)}</span></button></li>)}</ul>
      {r.arzon.length > 5 && !hammasi && <button type="button" className="fz-btn fz-btn--sm mt-1" onClick={() => setHammasi(true)}>{t('Hammasini ko‘rsatish')} ({r.arzon.length})</button>}</>}
    <p className="m-0 mt-2 text-[12px] text-text-dim">{t('Bu ogohlantirish: aktni saqlashga to‘sqinlik qilmaydi va summani o‘zgartirmaydi.')}{r.nomalum > 0 && ` ${t('{n} ta materialning haqiqiy narxi noma’lum.', { n: r.nomalum })}`}</p>
  </section>;
}
