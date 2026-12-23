/**
 * Narx va norma farqlari — tekshiruv ro'yxati (faqat o'qish, hech narsa o'zgarmaydi). Faqat tugma bosilganda yuklanadi.
 * Narxlar — smeta birlik narxi (NDS siz); bu yerda summa yo'q.
 */
import { useEffect, useState } from 'react';
import { narxAnomaliyaOl } from '../../api/t2-narx-anomaliya';
import type { NarxAnomaliyaJavobi } from '../../lib/smeta-studio/narx-anomaliya';
import { t } from '../../i18n/til';

type Q = Record<string, unknown>;
const s = (v: unknown) => (v == null || v === '' ? '—' : String(v));
const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v.toLocaleString('ru-RU', { maximumFractionDigits: 4 }) : '—');
const narxlar = (v: unknown) => (Array.isArray(v) ? (v as Q[]).map((x) => `${n(x.narx)} × ${n(x.qator_soni)}`).join(' · ') : '—');

type ObyektNomi = (id: unknown) => string;
const bolimlar = (j: NarxAnomaliyaJavobi, obyektNomi: ObyektNomi): Array<{ kalit: string; nom: string; soni: number; satrlar: string[] }> => {
  const J = j.jami;
  const q = (x: unknown[]) => x as Q[];
  const chet = (x: Q) => `${obyektNomi(x.obyekt_id)}${s(x.kod)} (${s(x.birlik)}): ${n(x.narx)} — ${t('o‘rtacha')} ${n(x.median_narx)}, ×${n(x.nisbat)}`;
  return [
    { kalit: 'kod', nom: t('Bir kod — bir nechta narx'), soni: J.bir_kod_ikki_narx, satrlar: q(j.birKodIkkiNarx).map((x) => `${s(x.kod)} (${s(x.birlik)}): ${narxlar(x.narxlar)}`) },
    { kalit: 'masshtab', nom: t('Kg/tonna adashgan bo‘lishi mumkin (~1000 marta farq)'), soni: J.birlik_masshtab, satrlar: q(j.birlikMasshtab).map(chet) },
    { kalit: 'chet', nom: t('O‘z kodi narxidan keskin farq qiladi'), soni: J.shubhali_narx_chetlangan, satrlar: q(j.shubhaliChetlangan).map(chet) },
    { kalit: 'birxil', nom: t('Turli resursda tiyinigacha bir xil narx'), soni: J.shubhali_narx_bir_xil, satrlar: q(j.shubhaliBirXil).map((x) => `${n(x.narx)} (${s(x.birlik)}): ${Array.isArray(x.kodlar) ? x.kodlar.join(', ') : '—'}`) },
    { kalit: 'obyekt', nom: t('Bir obyektda bir resurs — ikki narx'), soni: J.obyekt_ichida_ikki_narx, satrlar: q(j.obyektIchidaIkkiNarx).map((x) => `${obyektNomi(x.obyekt_id)}${s(x.kalit)} (${s(x.birlik)}): ${narxlar(x.narxlar)}`) },
    { kalit: 'narxsiz', nom: t('Ishning resursi yo‘q yoki narxsiz'), soni: J.norma_narxsiz, satrlar: q(j.normaNarxsiz).map((x) => `${obyektNomi(x.obyekt_id)}${s(x.kod)} ${s(x.nom)}: ${x.sabab === 'resursi_yoq' ? t('resursi yo‘q') : t('{n} ta resurs narxsiz', { n: n(x.narxsiz_resurs_soni) })}`) },
    { kalit: 'takror', nom: t('Ishda takror resurs'), soni: J.norma_takror_resurs, satrlar: q(j.normaXatolari.takrorResurs).map((x) => `${s(x.ish_kod)}: ${s(x.resurs_kalit)} × ${n(x.marta)}`) },
    { kalit: 'mashina', nom: t('Mashina-soat normasi juda katta'), soni: J.norma_mashina_soat, satrlar: q(j.normaXatolari.mashinaSoatKatta).map((x) => `${s(x.ish_kod)} · ${s(x.nom)}: ${n(x.norma)}`) },
    { kalit: 'mehnat', nom: t('Bir shifrda mehnat sarfi keskin farq qiladi'), soni: J.norma_mehnat_farqi, satrlar: q(j.normaXatolari.mehnatFarqi).map((x) => `${s(x.shifr)} (${s(x.birlik)}): ${n(x.eng_kam)} – ${n(x.eng_katta)}, ×${n(x.nisbat)}`) },
  ];
};

export function NarxAnomaliyaPanel({ kompaniyaId, obyektId, obyektlar }: { kompaniyaId: number; obyektId: number | null; obyektlar?: ReadonlyArray<{ id: number; nom: string }> }) {
  const [javob, setJavob] = useState<NarxAnomaliyaJavobi | null>(null);
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState(false);
  useEffect(() => { setJavob(null); setXato(false); }, [kompaniyaId, obyektId]);
  const tekshir = async () => {
    setBand(true); setXato(false);
    try { setJavob(await narxAnomaliyaOl(kompaniyaId, obyektId)); }
    catch { setJavob(null); setXato(true); }
    finally { setBand(false); }
  };
  /* Butun kompaniya tekshirilganda har satr qaysi obyektniki ekani ko'rinadi (bitta obyektda takrorlanmaydi). */
  const obyektNomi = (id: unknown) => { const o = obyektId ? null : obyektlar?.find((x) => x.id === id); return o ? `[${o.nom}] ` : ''; };
  const royxat = javob ? bolimlar(javob, obyektNomi).filter((b) => b.soni > 0) : [];
  return (
    <section className="fz-panel" aria-label={t('Narx va norma farqlari')} data-testid="narx-anomaliya">
      <div className="fz-panel__h">
        <span>{t('Narx va norma farqlari')}</span>
        <button type="button" onClick={() => void tekshir()} disabled={band} className="fz-btn fz-btn--ghost fz-btn--sm">{band ? t('Tekshirilmoqda…') : obyektId ? t('Obyektni tekshirish') : t('Barcha obyektlarni tekshirish')}</button>
      </div>
      {xato && <p role="alert" className="text-[12px] text-warn">{t('Tekshiruv bajarilmadi: ruxsat yo‘q yoki server hali tayyor emas.')}</p>}
      {javob && royxat.length === 0 && <p className="text-[12px] text-text-mute">{t('Farq topilmadi.')}</p>}
      {royxat.map((b) => (
        <details key={b.kalit} className="border-t border-border py-1 text-[12px]">
          <summary className="cursor-pointer">{b.nom} — <b className="tabular-nums">{b.soni.toLocaleString('ru-RU')}</b></summary>
          <ul className="mt-1 max-h-64 list-disc overflow-auto pl-5 text-text-dim">
            {b.satrlar.map((x, i) => <li key={i} className="break-words">{x}</li>)}
          </ul>
          {b.soni > b.satrlar.length && <p className="text-text-mute">{t('Birinchi {n} tasi ko‘rsatildi.', { n: String(b.satrlar.length) })}</p>}
        </details>
      ))}
      {javob && <p className="text-[11px] text-text-mute">{t('Faqat ko‘rsatiladi — narx va summalar o‘zgarmaydi. Tuzatish sizning qaroringiz.')}</p>}
    </section>
  );
}
