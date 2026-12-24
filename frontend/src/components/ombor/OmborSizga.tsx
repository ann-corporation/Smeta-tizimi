import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronRight, LoaderCircle } from 'lucide-react';
import { t, raqamFormatla } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { yangiOperationId } from '../../api/supabase';
import { omborZayavkaBer, omborZayavkalar, type OmborMosQoldiq, type OmborZayavka } from '../../api/t2-ombor-zayavka';
import { mjshHolatOl, navbatimOl, spisaniyaMjsh, type Navbat, type SpisaniyaQator } from '../../api/t2-sklad-mjsh';
import { omborXatoMatni } from './ombor-xato';
import { OmborVaraq } from './OmborVaraq';

/**
 * Omborchining bugungi ishi: tasdiqlangan talabnomalar («Berdim») va imzosini kutayotgan M-29 lar.
 * Obyekt, material va miqdor talabnomadan olinadi — omborchi hech narsa qayta yozmaydi, faqat farqi bo'lsa miqdorni o'zgartiradi.
 */
const n = (v: number | null | undefined) => (v == null ? '—' : raqamFormatla(Number(v), { maximumFractionDigits: 3 }));
export const boshMiqdor = (z: Pick<OmborZayavka, 'qolgan'>, m: OmborMosQoldiq | undefined) => (m ? Math.max(0, Math.min(z.qolgan, m.qoldiq)) : 0);
const KORINADI = 4;

/** Bitta rasm: so'ralgandan qanchasi omborda bor. */
function BorChizigi({ kerak, bor }: { kerak: number; bor: number }) {
  const ulush = kerak > 0 ? Math.min(100, Math.max(0, (bor / kerak) * 100)) : 0;
  return <div className="h-2.5 overflow-hidden rounded-full" style={{ background: 'var(--surface-2)' }} aria-hidden="true">
    <div className="h-full rounded-full" style={{ width: `${ulush}%`, background: ulush >= 100 ? 'var(--ok)' : 'var(--warn)' }} /></div>;
}

function borGap(z: OmborZayavka): string {
  const m = z.omborda[0];
  if (!m) return t('Omborda yo‘q — ta’minotchi sotib oladi.');
  if (m.qoldiq >= z.qolgan) return t('Omborda yetarli: {q} {b}.', { q: n(m.qoldiq), b: m.birligi });
  return t('Omborda faqat {q} {b} bor, qolgani sotib olinadi.', { q: n(m.qoldiq), b: m.birligi });
}

type Imzo = Navbat['mjsh_kutmoqda'][number];

export function OmborSizga({ kompaniyaId, skladId, onBerildi }: { kompaniyaId: number; skladId: number; onBerildi: () => void }) {
  const [royxat, setRoyxat] = useState<OmborZayavka[] | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [navbat, setNavbat] = useState<Navbat | null>(null);
  const [tanlangan, setTanlangan] = useState<OmborZayavka | null>(null);
  const [imzo, setImzo] = useState<Imzo | null>(null);
  const [hammasi, setHammasi] = useState(false);
  const avlod = useRef(0);

  const yukla = useCallback(async () => {
    const g = ++avlod.current;
    const [z, m] = await Promise.all([omborZayavkalar(kompaniyaId, skladId), navbatimOl(kompaniyaId)]);
    if (g !== avlod.current) return;
    setRoyxat(z.ok ? z.qatorlar : null);
    // Funksiya bazada hali yo'q yoki huquq yo'q — bo'lim ko'rinmaydi; boshqa xato aytiladi.
    setXato(z.ok || z.code === 'MIGRATSIYA_YOQ' || z.code === 'PERMISSION_DENIED' ? null : omborXatoMatni(z.code));
    setNavbat(m.ok ? m.natija : null);
  }, [kompaniyaId, skladId]);
  useEffect(() => { void yukla(); return () => { avlod.current++; }; }, [yukla]);

  const imzolar = navbat?.mjsh_kutmoqda ?? [];
  const qolganIsh = (navbat?.aktlar.length ?? 0) + (navbat?.kirimlar.length ? 1 : 0);
  const zay = royxat ?? [];
  if (!zay.length && !imzolar.length && !qolganIsh && !xato) return null;
  const korinadi = hammasi ? zay : zay.slice(0, KORINADI);
  const berishMumkin = zay.filter((z) => z.omborda.length > 0).length;
  // Bitta ekranda bitta asosiy tugma: birinchi bajariladigan ish.
  const asosiyId = imzolar.length ? null : zay.find((z) => z.omborda.length > 0)?.id ?? null;

  return (
    <section className="flex flex-col gap-3" aria-label={t('Sizdan kutilmoqda')} data-testid="ombor-sizga">
      <h2 className="dz-sarlavha">{imzolar.length ? t('Imzongiz kutilmoqda') : berishMumkin ? t('{n} ta talabnoma berishni kutmoqda', { n: berishMumkin }) : t('Sizdan kutilmoqda')}</h2>
      {xato && <p className="dz-izoh" role="alert">{xato}</p>}
      {imzolar.map((s, i) => (
        <article key={'m' + s.id} className="dz-karta flex flex-col gap-3">
          <div><h3 className="dz-sarlavha">{t('M-29 · {o}', { o: s.obyekt_nom ?? '—' })}</h3>
            <p className="dz-izoh">{t('{d}: {n} ta material. PTO tekshirgan, sizning imzongiz bilan obyekt qoldig‘idan chiqadi.', { d: s.davr, n: s.material_soni })}</p></div>
          <button type="button" className={`dz-btn dz-btn--keng ${i === 0 ? 'dz-btn--asosiy' : 'dz-btn--yumshoq'}`} onClick={() => setImzo(s)}>{t('Ko‘rib imzolash')}</button>
        </article>
      ))}
      {korinadi.map((z) => (
        <article key={z.id} className="dz-karta flex flex-col gap-3" data-testid="ombor-zayavka">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0"><h3 className="dz-sarlavha break-words">{z.nomi}</h3><p className="dz-izoh">{z.obyekt ?? '—'}{z.kerak_sana ? ' · ' + t('{s} gacha', { s: z.kerak_sana }) : ''}</p></div>
            <b className="shrink-0 text-[20px] leading-[24px] tabular-nums">{n(z.qolgan)} <span className="dz-izoh">{z.birligi ?? ''}</span></b>
          </div>
          {z.omborda[0] && <BorChizigi kerak={z.qolgan} bor={z.omborda[0].qoldiq} />}
          <p className="dz-izoh">{borGap(z)}</p>
          {z.omborda.length > 0 && <button type="button" className={`dz-btn dz-btn--keng ${z.id === asosiyId ? 'dz-btn--asosiy' : 'dz-btn--yumshoq'}`} onClick={() => setTanlangan(z)}>{t('Berish')}</button>}
        </article>
      ))}
      {zay.length > KORINADI && <button type="button" className="dz-havola self-start" aria-expanded={hammasi} onClick={() => setHammasi((x) => !x)}>{hammasi ? t('Yig‘ish') : t('Yana {n} ta', { n: zay.length - KORINADI })}</button>}
      {qolganIsh > 0 && <Link to="/admin/m29" className="dz-havola self-start">{t('Obyekt kirimini tasdiqlash va qabul qilish')}<ChevronRight aria-hidden="true" /></Link>}
      {tanlangan && <BerishOynasi kompaniyaId={kompaniyaId} skladId={skladId} z={tanlangan} yop={() => setTanlangan(null)} tugadi={() => { setTanlangan(null); void yukla(); onBerildi(); }} />}
      {imzo && <ImzoOynasi kompaniyaId={kompaniyaId} s={imzo} yop={() => setImzo(null)} tugadi={() => { setImzo(null); void yukla(); onBerildi(); }} />}
    </section>
  );
}

function BerishOynasi({ kompaniyaId, skladId, z, yop, tugadi }: { kompaniyaId: number; skladId: number; z: OmborZayavka; yop: () => void; tugadi: () => void }) {
  const [mos, setMos] = useState(0);
  const m = z.omborda[mos];
  const [miqdor, setMiqdor] = useState(String(boshMiqdor(z, m)));
  const [band, setBand] = useState(false); const [xato, setXato] = useState<string | null>(null);
  const op = useRef(yangiOperationId());
  const son = Number(miqdor.replace(',', '.').replace(/\s/g, ''));
  const togri = m != null && son > 0 && Math.min(z.qolgan, m.qoldiq) >= son;
  // Boshqa ma'lumot — boshqa amal: takroriy bosish esa bitta yozuv bo'lib qoladi.
  const ozgardi = () => { op.current = yangiOperationId(); setXato(null); };
  const ber = async () => {
    if (!m || !togri || band) return;
    setBand(true); setXato(null);
    const r = await omborZayavkaBer(kompaniyaId, skladId, { zayavkaId: z.id, nomi: m.nomi, birligi: m.birligi, miqdor: son, operationId: op.current });
    setBand(false);
    if (!r.ok) { setXato(omborXatoMatni(r.code)); return; }
    toast(t('Berildi: {m} {q} {b} → {o}', { m: m.nomi, q: n(son), b: m.birligi, o: z.obyekt ?? '—' }), 'ok');
    tugadi();
  };
  return (
    <OmborVaraq sarlavha={z.nomi} yop={yop} band={band} amal={<>
      {xato && <p role="alert" className="dz-matn text-danger">{xato}</p>}
      <button type="button" className="dz-btn dz-btn--asosiy dz-btn--katta dz-btn--keng" disabled={!togri || band} onClick={() => void ber()}>
        {band ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Check aria-hidden="true" />}{t('Berdim')}</button></>}>
      <p className="dz-matn">{t('{o} uchun {q} {b} kerak.', { o: z.obyekt ?? '—', q: n(z.qolgan), b: z.birligi ?? '' })}{z.izoh ? ' ' + z.izoh : ''}</p>
      {z.omborda.length > 1 && <div className="dz-chiplar" role="group" aria-label={t('Ombordagi material')}>{z.omborda.map((o, i) => (
        <button key={o.nomi + o.birligi} type="button" className="dz-chip" aria-pressed={i === mos} disabled={band} onClick={() => { setMos(i); setMiqdor(String(boshMiqdor(z, o))); ozgardi(); }}>{o.nomi} · {n(o.qoldiq)} {o.birligi}</button>))}</div>}
      <label className="flex flex-col gap-2"><span className="dz-izoh">{t('Qancha berasiz ({b})', { b: m?.birligi ?? '' })}</span>
        <input className="dz-maydon" inputMode="decimal" value={miqdor} disabled={band} onChange={(e) => { setMiqdor(e.target.value); ozgardi(); }} aria-invalid={!togri} /></label>
      {m && <><BorChizigi kerak={z.qolgan} bor={m.qoldiq} />
        <p className="dz-izoh">{son > z.qolgan ? t('So‘ralganidan ko‘p berib bo‘lmaydi: {q} {b}.', { q: n(z.qolgan), b: z.birligi ?? '' })
          : son > m.qoldiq ? t('Omborda {q} {b} bor.', { q: n(m.qoldiq), b: m.birligi })
          : togri ? t('Omborda {q} {b} qoladi.', { q: n(Math.round((m.qoldiq - son) * 1e6) / 1e6), b: m.birligi }) : t('Miqdorni yozing.')}</p></>}
    </OmborVaraq>
  );
}

function ImzoOynasi({ kompaniyaId, s, yop, tugadi }: { kompaniyaId: number; s: Imzo; yop: () => void; tugadi: () => void }) {
  const [qatorlar, setQatorlar] = useState<SpisaniyaQator[] | null>(null);
  const [band, setBand] = useState(false); const [xato, setXato] = useState<string | null>(null);
  const [rad, setRad] = useState<string | null>(null);
  const op = useRef(yangiOperationId());
  useEffect(() => {
    let faol = true;
    void mjshHolatOl({ kompaniyaId, obyektId: s.obyekt_id }).then((r) => {
      if (!faol) return;
      const q = r.ok ? r.natija.spisaniyalar.find((x) => x.id === s.id)?.qatorlar : null;
      if (Array.isArray(q)) setQatorlar(q); else setXato(r.ok ? t('Materiallar ro‘yxati ochilmadi. M-29 sahifasida ko‘ring.') : t(r.error));
    });
    return () => { faol = false; };
  }, [kompaniyaId, s]);
  const yubor = async (qaror: 'tasdiq' | 'rad') => {
    if (band || (qaror === 'rad' && !rad?.trim())) return;
    setBand(true); setXato(null);
    const r = await spisaniyaMjsh({ kompaniyaId, tasdiqId: s.id, qaror, izoh: qaror === 'rad' ? rad!.trim() : null, operationId: op.current });
    setBand(false);
    if (!r.ok) {
      const kam = r.sabab?.yetmaydi?.[0];
      setXato(kam ? t('{m}: obyektda {b} bor, {k} kerak. Avval kirimni tasdiqlang.', { m: kam.nomi, b: n(kam.bor), k: n(kam.kerak) }) : t(r.xato)); return;
    }
    toast(qaror === 'tasdiq' ? t('Imzolandi, material obyekt qoldig‘idan chiqdi.') : t('Prorabga qaytarildi.'), 'ok'); tugadi();
  };
  return (
    <OmborVaraq sarlavha={t('M-29 · {o}', { o: s.obyekt_nom ?? '—' })} yop={yop} band={band} amal={<>
      {xato && <p role="alert" className="dz-matn text-danger">{xato}</p>}
      {rad == null
        ? <><button type="button" className="dz-btn dz-btn--asosiy dz-btn--katta dz-btn--keng" disabled={!qatorlar || band} onClick={() => void yubor('tasdiq')}>{band ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Check aria-hidden="true" />}{t('Imzolayman')}</button>
            <button type="button" className="dz-havola justify-center" disabled={band} onClick={() => { setRad(''); op.current = yangiOperationId(); }}>{t('Noto‘g‘ri, qaytaraman')}</button></>
        : <button type="button" className="dz-btn dz-btn--asosiy dz-btn--katta dz-btn--keng" disabled={!rad.trim() || band} onClick={() => void yubor('rad')}>{t('Sababi bilan qaytarish')}</button>}</>}>
      <p className="dz-matn">{t('{d} oyida obyektda ishlatilgan material. Imzo qo‘ysangiz, shu miqdor qoldiqdan chiqadi.', { d: s.davr })}</p>
      {!qatorlar && !xato && <div className="skel h-24 rounded-xl" role="status"><span className="sr-only">{t('Yuklanmoqda…')}</span></div>}
      {qatorlar && <ul className="dz-royxat">{qatorlar.map((q) => <li key={q.nomi + '|' + (q.birligi ?? '')} className="dz-qator"><span className="dz-qator__o dz-matn break-words">{q.nomi}</span><b className="shrink-0 tabular-nums">{n(q.miqdor)} <span className="dz-izoh">{q.birligi ?? ''}</span></b></li>)}</ul>}
      {rad != null && <label className="flex flex-col gap-2"><span className="dz-izoh">{t('Nima noto‘g‘ri?')}</span><input className="dz-maydon" value={rad} maxLength={500} disabled={band} onChange={(e) => setRad(e.target.value)} /></label>}
    </OmborVaraq>
  );
}
