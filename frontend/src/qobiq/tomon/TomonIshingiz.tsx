/** «Asboblar» tepasi: tomon turi bo'yicha tez havolalar; kompaniya turi belgilanmagan bo'lsa bir bosishli tanlov (bir marta). */
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { faoliyatOl, faoliyatSaqla } from '../../api/t2-katalog';
import { kompaniyaProfilOl } from '../../api/kompaniya-profil-yuklovchi';
import { t } from '../../i18n/til';
import type { NavKontekst } from '../../lib/nav/navFiltr';
import { sahifaKalitKorinadi } from '../reestr';
import { mavqeYonalishi, profillar, TOMON_PROFILLARI_KORINISH, type TomonProfili } from './asbobProfil';

const keyinKaliti = (kid: number) => `fz-tomon-turi-keyin:${kid}`;
const keyinOl = (kid: number) => { try { return localStorage.getItem(keyinKaliti(kid)) === '1'; } catch { return false; } };

type TuriHolati = { kid: number; yonalishlar: string[]; tashkilot: boolean };
/** Kompaniya «Mavqe»si (profil). O'qib bo'lmasa (ruxsat yo'q, server xatosi) — null: faoliyat bo'yicha ishlayveradi. */
const mavqeOl = (kid: number): Promise<string | null> => kompaniyaProfilOl(kid)
  .then((p) => mavqeYonalishi(typeof p?.mavqe === 'string' ? p.mavqe : null), () => null);
/* Oxirgi javob (xotirada): qayta ochilganda ro'yxat darhol to'g'ri tartibda chiziladi. */
const KESH = new Map<number, TuriHolati>();
const mavqeKaliti = (kid: number) => `qurai-mavqe:${kid}`;
const mavqeEsla = (kid: number, m: string | null) => { try { if (m) localStorage.setItem(mavqeKaliti(kid), m); else localStorage.removeItem(mavqeKaliti(kid)); } catch { /* ixtiyoriy */ } };
const eslanganMavqe = (kid: number) => { try { return localStorage.getItem(mavqeKaliti(kid)); } catch { return null; } };
/** Javob shundan kech kelsa shu ochilishda tartib o'zgartirilmaydi (kartalar qo'l ostidan siljimasin). */
export const TOMON_KUTISH_MS = 2500;

/** Kompaniya turi (mavjud faoliyat o'qishi). `soraladi` — tur yo'q va shu foydalanuvchi saqlay oladi. Server javob bermasa jim: tartib o'zgarmaydi. */
export function useTomonTuri() {
  /* Asbob sahifasi ochilishiga so'rov qo'shilmaydi: u yerda oxirgi ma'lum Mavqe ishlatiladi, profil Bosh/Asboblarda yangilanadi. */
  const mavqeKerak = !useLocation().pathname.startsWith('/q/a/');
  const k = useKompaniya();
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null);
  const saqlayOladi = !!k.joriy?.is_director || !!k.superadmin;
  const [h, setH] = useState<TuriHolati | null>(null);
  const [tugadi, setTugadi] = useState<number | null>(null);
  const [xato, setXato] = useState('');
  const [band, setBand] = useState(false);
  const [keyin, setKeyin] = useState(false);
  const [javobKid, setJavobKid] = useState<number | null>(null);

  useEffect(() => {
    let faol = true;
    setH(null); setTugadi(null); setXato(''); setKeyin(kid != null && keyinOl(kid));
    if (kid == null) return;
    const boshida = KESH.has(kid);
    let kech = false;
    const taymer = setTimeout(() => { kech = true; if (faol && !boshida) setTugadi(kid); }, TOMON_KUTISH_MS);
    const yakun = (yangi: TuriHolati | null) => {
      clearTimeout(taymer);
      if (yangi) KESH.set(kid, yangi);
      if (faol) setJavobKid(kid);
      if (!faol || (kech && !boshida)) return;
      if (yangi) setH(yangi); else setTugadi(kid);
    };
    const mavqe = mavqeKerak ? mavqeOl(kid).then((m) => { mavqeEsla(kid, m); return m; }) : Promise.resolve(eslanganMavqe(kid));
    void Promise.all([faoliyatOl(kid).catch(() => null), mavqe]).then(([r, m]) => {
      const faoliyat = r?.ok && Array.isArray(r.natija?.faoliyat) ? r.natija.faoliyat.map((x) => x.yonalish) : null;
      /* Mavqe birinchi: kompaniya o'zi tanlagan tomon faoliyat ro'yxatidan ustun. */
      yakun(faoliyat || m ? { kid, yonalishlar: [...(m ? [m] : []), ...(faoliyat ?? [])], tashkilot: !!r && r.ok && r.natija.turi !== 'shaxsiy' } : null);
    });
    return () => { faol = false; clearTimeout(taymer); };
  }, [kid, mavqeKerak]);

  /* Kutish muddati o'tgan bo'lsa kechikkan javob (keshga tushgani ham) shu ochilishda qo'llanmaydi: kartalar siljimasin. */
  const mos = h && h.kid === kid ? h : (kid != null && tugadi !== kid ? KESH.get(kid) ?? null : null);
  const tayyor = kid == null || mos != null || tugadi === kid;
  const tanla = useCallback(async (p: TomonProfili) => {
    if (kid == null || band) return;
    setBand(true); setXato('');
    const r = await faoliyatSaqla(kid, [{ yonalish: p.yonalish, hudud: null, izoh: null }]);
    setBand(false);
    if (r.ok) { const y = { kid, yonalishlar: [p.yonalish], tashkilot: true }; KESH.set(kid, y); setH(y); } else setXato(r.error);
  }, [kid, band]);
  const keyinroq = () => { if (kid == null) return; try { localStorage.setItem(keyinKaliti(kid), '1'); } catch { /* ixtiyoriy */ } setKeyin(true); };

  return { tayyor, kutilmoqda: kid != null && mos == null && javobKid !== kid, profil: profillar(mos?.yonalishlar ?? []), soraladi: !!mos && mos.tashkilot && mos.yonalishlar.length === 0 && saqlayOladi && !keyin, tanla, keyinroq, band, xato };
}

export function TomonIshingiz({ tur, nk, yashir }: { tur: ReturnType<typeof useTomonTuri>; nk: NavKontekst; /** Pastda kartasi turgan sahifalar: chip takrorlanmaydi. */ yashir?: readonly string[] }) {
  const havolalar = [...new Map(tur.profil.flatMap((p) => p.havolalar).filter((h) => !yashir?.includes(h.sahifa)).map((h) => [h.sahifa, h])).values()]
    .flatMap((h) => { const s = sahifaKalitKorinadi(h.sahifa, nk); return s ? [{ ...h, yol: s.qobiqYol }] : []; });
  const chip = 'inline-flex min-h-11 items-center rounded-full border border-border bg-surface px-4 text-[14px] font-medium hover:bg-surface-3 disabled:opacity-50';
  if (tur.soraladi) {
    return (
      <section className="mb-5 rounded-xl border border-accent/40 bg-accent-soft p-3" data-testid="tomon-turi-sorov">
        <p className="text-[15px] font-semibold">{t('Kompaniyangiz qurilishda kim?')}</p>
        <p className="mb-2 text-[13px] text-text-dim">{t('Bir marta tanlang: sizga kerakli asboblar birinchi turadi.')}</p>
        <div className="flex flex-wrap gap-2">
          {TOMON_PROFILLARI_KORINISH.map((p) => <button key={p.kod} type="button" disabled={tur.band} data-testid={`tomon-turi-${p.kod}`} className={chip} onClick={() => void tur.tanla(p)}>{t(p.nom)}</button>)}
          <button type="button" className="min-h-11 px-3 text-[14px] text-text-dim underline" onClick={tur.keyinroq}>{t('Keyinroq')}</button>
        </div>
        {tur.xato && <p role="alert" className="mt-2 text-[13px] text-danger">{tur.xato}</p>}
      </section>
    );
  }
  if (tur.profil.length === 0) return null;
  return (
    <section className="mb-4" data-testid="tomon-ishingiz">
      <p className="mb-2 text-[13px] text-text-dim">{t('Sizning turingiz')}: <b className="text-text">{tur.profil.map((p) => t(p.nom)).join(', ')}</b></p>
      {havolalar.length > 0 && <div className="flex flex-wrap gap-2">{havolalar.map((h) => <Link key={h.sahifa} to={h.yol} data-testid={`tomon-havola-${h.sahifa}`} className={chip}>{t(h.nom)}</Link>)}</div>}
    </section>
  );
}
