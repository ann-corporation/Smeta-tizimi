/**
 * DefektAkt.tsx — «Дефектный акт» (ta'mirlash ishlari) formasi. Mavjud «Hujjat shablonlari» ichidagi nuqson_dalolatnoma shabloniga ulanadi
 * (alohida hujjat turi, token kaliti yoki saqlash yo'q): obyekt tanlanadi → smeta ishlari (faol versiya) → tanlanadi → nuqson matni BIR MARTA yoziladi.
 * Bir marta kiritish: sarlavha maydonlari (buyurtmachi, pudratchi, texnik nazorat, manzil, shartnoma) obyekt reestridan/shartnomadan/kompaniyadan
 * o'zi to'ladi va qayerdan olingani ko'rsatiladi; faqat bo'sh yoki o'zi qo'ygan maydon almashadi (qo'lda yozilgan qiymat saqlanadi).
 * Nuqson, sabab, normativ asos o'ylab topilmaydi; noma'lum maydonda «to'ldirilmagan» belgisi. Narx yo'q.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { TanlovQidiruv } from '../../umumiy/ui/TanlovQidiruv';
import { KASBLAR, KASB_GURUHLAR, kasbMatndan } from '../../lib/kasb/reestr';
import { sbT2ObyektlarOlKomp } from '../../api/supabase';
import { sbObyektManzilOl } from '../../api/t2-aosr';
import { shartnomaLiniyaOl } from '../../api/t2-shartnoma-liniya';
import { defektSmetaIshlariOl } from '../../api/t2-defekt';
import type { ObyektImzochi } from '../../api/obyekt-imzochi';
import { useHujjatTomonlari } from '../../umumiy/hujjat/HujjatTomonlari';
import { useGlobalObyektId } from '../../umumiy/kontekst/PTOWorkspaceContext';
import { qidiruvdaBor } from '../../i18n/lotin-kirill';
import { t } from '../../i18n/til';
import { bushQator, ishdanQator, matnTakliflari, qoralamaOl, qoralamaYoz, xotiraOl, xotiraYoz, type DefektQator, type SmetaIsh, type Xotira } from '../../lib/hujjat-aylanish/defekt';
import { inp, tugma } from './tomon-yordam';

export type DefektKomissiya = { nom: string; lavozim: string; tashkilot: string };
export type DefektHolat = { obyektId: number | null; qatorlar: DefektQator[]; komissiya: DefektKomissiya[] };
export const DEFEKT_BOSH: DefektHolat = { obyektId: null, qatorlar: [], komissiya: [] };

export type Manba = 'reestr' | 'shartnoma' | 'kompaniya' | 'obyekt';
export const MANBA_NOMI: Record<Manba, string> = { reestr: 'imzochilar reestridan', shartnoma: 'shartnomadan', kompaniya: 'kompaniya profilidan', obyekt: 'obyekt ma’lumotidan' };
const ROL_NOMI: Record<string, string> = { zakazchik: 'Представитель заказчика', pudratchi: 'Представитель подрядчика', texnadzor: 'Технический надзор', subpudratchi: 'Представитель субподрядчика' };
const KOMISSIYA_TARTIB = ['zakazchik', 'texnadzor', 'pudratchi', 'subpudratchi'] as const;
const bosh = (v: string | null | undefined) => !(v ?? '').trim();
const MAX_TAKLIF = 40;

/** Reestrdagi imzochilardan komissiya a'zolari (FIO bo'lmasa — nom bo'sh qoladi, «to'ldirilmagan»). Rol nomi — lavozim bo'lmasa slot nomi. */
export function komissiyaReestrdan(imzochilar: readonly ObyektImzochi[] | null | undefined): DefektKomissiya[] {
  const out: DefektKomissiya[] = [];
  for (const rol of KOMISSIYA_TARTIB) {
    const e = imzochilar?.find((x) => x.rol === rol)?.effektiv;
    if (!e || (bosh(e.fio) && bosh(e.tashkilot) && bosh(e.lavozim))) continue;
    out.push({ nom: (e.fio ?? '').trim(), lavozim: (e.lavozim ?? '').trim() || ROL_NOMI[rol], tashkilot: (e.tashkilot ?? '').trim() });
  }
  return out;
}

export const Yetmaydi = () => <span className="ml-1 rounded bg-danger/15 px-1 text-[11px] font-normal text-danger" data-testid="toldirilmagan">{t('to‘ldirilmagan')}</span>;

/* ───────── Sof ko'rinish (fixture bilan ham ishlaydi) ───────── */
export type DefektKorinishProps = {
  obyektlar: ReadonlyArray<{ id: number; nom: string }>;
  holat: DefektHolat; ozgar: (h: DefektHolat) => void;
  ishlar: SmetaIsh[] | null; ishXato?: string; xotira: Xotira;
  q: Record<string, string>; ol: (k: string, v: string) => void; manbalar: Partial<Record<string, Manba>>;
  tanlaObyekt: (id: number | null) => void; matnSaqla?: () => void;
};

export function Maydon({ nom, k, q, ol, manbalar, katta, kerak = true }: { nom: string; k: string; q: Record<string, string>; ol: (k: string, v: string) => void; manbalar: Partial<Record<string, Manba>>; katta?: boolean; kerak?: boolean }) {
  const qiymat = q[k] ?? '';
  const manba = manbalar[k];
  const avto = manba && qiymat.trim() ? t(MANBA_NOMI[manba]) : null;
  return (
    <label className={`text-xs text-text-dim ${katta ? 'md:col-span-2' : ''}`}>{t(nom)}{kerak && bosh(qiymat) && <Yetmaydi />}
      {katta ? <textarea className={`${inp} mt-1 block h-16 w-full`} value={qiymat} onChange={(e) => ol(k, e.target.value)} />
        : <input className={`${inp} mt-1 block w-full`} value={qiymat} onChange={(e) => ol(k, e.target.value)} />}
      {avto && <span className="mt-0.5 block text-[11px] text-text-dim" data-testid={`manba-${k}`}>{avto} · {t('o‘zgartirish mumkin')}</span>}
    </label>
  );
}

function QatorKarta({ i, q, ozgar, olib, xotira, matnSaqla }: { i: number; q: DefektQator; ozgar: (n: DefektQator) => void; olib: () => void; xotira: Xotira; matnSaqla?: () => void }) {
  const taklif = matnTakliflari(xotira, q);
  const son = (v: string) => { const x = v.replace(/[\s ]/g, '').replace(',', '.'); if (!x) return null; const n = Number(x); return Number.isFinite(n) ? n : null; };
  return (
    <li className="space-y-2 rounded border border-border p-2" data-testid="defekt-qator">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 text-sm"><b>{i + 1}.</b> {q.kod && <span className="text-text-dim">{q.kod} · </span>}<span className="break-words">{q.tavsiya.trim() || t('Qo‘lda qo‘shilgan qator')}</span></div>
        <button type="button" className={tugma} onClick={olib} aria-label={`${t('Qatorni olib tashlash')}: ${i + 1}`}><Trash2 size={13} /></button>
      </div>
      <div className="grid gap-2 md:grid-cols-2">
        <label className="text-xs text-text-dim">{t('Konstruksiya / xona nomi')}
          <input className={`${inp} mt-1 block w-full`} value={q.joy} onChange={(e) => ozgar({ ...q, joy: e.target.value })} /></label>
        <label className="text-xs text-text-dim">{t('Tavsiya etilgan ish')}
          <input className={`${inp} mt-1 block w-full`} value={q.tavsiya} onChange={(e) => ozgar({ ...q, tavsiya: e.target.value })} /></label>
        <label className="text-xs text-text-dim md:col-span-2">{t('Aniqlangan nuqson')}{bosh(q.nuqson) && <Yetmaydi />}
          <textarea className={`${inp} mt-1 block h-14 w-full`} value={q.nuqson} onChange={(e) => ozgar({ ...q, nuqson: e.target.value })} onBlur={matnSaqla} /></label>
        {taklif && <div className="flex flex-wrap items-center gap-2 text-xs md:col-span-2" data-testid="matn-taklif">
          <span className="text-text-dim">{t('Shu ish uchun avval yozilgan')}: «{taklif.nuqson}»</span>
          <button type="button" className={tugma} onClick={() => ozgar({ ...q, nuqson: taklif.nuqson, joy: bosh(q.joy) && taklif.joy ? taklif.joy : q.joy })}>{t('Shuni qo‘llash')}</button></div>}
        <label className="text-xs text-text-dim">{t('Birlik')}{bosh(q.birlik) && <Yetmaydi />}
          <input className={`${inp} mt-1 block w-full`} value={q.birlik} onChange={(e) => ozgar({ ...q, birlik: e.target.value })} /></label>
        <label className="text-xs text-text-dim">{t('Hajm')}{q.hajm == null && <Yetmaydi />}
          <input className={`${inp} mt-1 block w-full`} inputMode="decimal" defaultValue={q.hajm ?? ''} key={`${q.kalit}:${q.hajm}`} onBlur={(e) => ozgar({ ...q, hajm: son(e.target.value) })} /></label>
        <label className="text-xs text-text-dim md:col-span-2">{t('Izoh')}
          <input className={`${inp} mt-1 block w-full`} value={q.izoh} onChange={(e) => ozgar({ ...q, izoh: e.target.value })} /></label>
      </div>
    </li>
  );
}

export function DefektKorinish({ obyektlar, holat, ozgar, ishlar, ishXato, xotira, q, ol, manbalar, tanlaObyekt, matnSaqla }: DefektKorinishProps) {
  const [izla, setIzla] = useState('');
  const tanlanganIdlar = useMemo(() => new Set(holat.qatorlar.map((x) => x.qatorId).filter((x): x is number => x != null)), [holat.qatorlar]);
  const royxat = useMemo(() => (ishlar ?? []).filter((x) => !tanlanganIdlar.has(x.id) && (!izla.trim() || qidiruvdaBor(`${x.kod ?? ''} ${x.nom} ${x.razdel ?? ''}`, izla))).slice(0, MAX_TAKLIF), [ishlar, tanlanganIdlar, izla]);
  const qosh = (i: SmetaIsh) => ozgar({ ...holat, qatorlar: [...holat.qatorlar, ishdanQator(i)] });
  const qatorOzgar = (n: DefektQator) => ozgar({ ...holat, qatorlar: holat.qatorlar.map((x) => (x.kalit === n.kalit ? n : x)) });
  const komOzgar = (i: number, n: DefektKomissiya) => ozgar({ ...holat, komissiya: holat.komissiya.map((x, j) => (j === i ? n : x)) });
  return (
    <div className="space-y-3" data-testid="defekt-akt">
      <p className="text-xs text-text-dim">{t('Ta’mirlash ishlari uchun defekt akti: ishlar smetadan olinadi, nuqson matni bir marta yoziladi. Hujjatda narx yo‘q.')}</p>
      <div className="grid gap-2 md:grid-cols-4">
        <label className="text-xs text-text-dim md:col-span-2">{t('Obyekt')}{holat.obyektId == null && <Yetmaydi />}
          <select className={`${inp} mt-1 block w-full`} value={holat.obyektId ?? ''} onChange={(e) => tanlaObyekt(e.target.value ? Number(e.target.value) : null)}>
            <option value="">{t('— obyektni tanlang —')}</option>{obyektlar.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}</select></label>
        <Maydon nom="Manzil" k="manzil" q={q} ol={ol} manbalar={manbalar} />
        <Maydon nom="Shartnoma (raqam, sana)" k="shartnoma" q={q} ol={ol} manbalar={manbalar} />
        <Maydon nom="Buyurtmachi" k="zakazchik" q={q} ol={ol} manbalar={manbalar} />
        <Maydon nom="Pudratchi" k="pudratchi" q={q} ol={ol} manbalar={manbalar} />
        <Maydon nom="Texnik nazorat" k="texnadzor" q={q} ol={ol} manbalar={manbalar} />
      </div>

      <section aria-label={t('Komissiya')} className="space-y-1">
        <div className="text-xs font-semibold">{t('Komissiya a’zolari')}{!holat.komissiya.some((x) => !bosh(x.nom)) && <Yetmaydi />}</div>
        {holat.komissiya.map((a, i) => (
          <div key={i} className="relative grid gap-2 rounded border border-border p-2 pr-11 md:grid-cols-3 md:border-0 md:p-0 md:pr-11" data-testid="komissiya-azo">
            <input className={inp} value={a.nom} onChange={(e) => komOzgar(i, { ...a, nom: e.target.value })} placeholder={t('F.I.O.')} aria-label={`${t('F.I.O.')} ${i + 1}`} />
            <TanlovQidiruv royxat={KASBLAR} guruhlar={KASB_GURUHLAR} qiymat={kasbMatndan(a.lavozim)?.kod ?? a.lavozim} yaqinKalit="qurai.kasb.yaqin"
              ariaLabel={`${t('Lavozim')} ${i + 1}`} placeholder={t('Lavozim')} onTanla={(kod, el) => komOzgar(i, { ...a, lavozim: el ? el.uz : kod })} />
            <input className={inp} value={a.tashkilot} onChange={(e) => komOzgar(i, { ...a, tashkilot: e.target.value })} placeholder={t('Tashkilot')} aria-label={`${t('Tashkilot')} ${i + 1}`} />
            <button type="button" className={`${tugma} absolute right-1 top-1 !w-auto md:top-0`} onClick={() => ozgar({ ...holat, komissiya: holat.komissiya.filter((_, j) => j !== i) })} aria-label={`${t('A’zoni olib tashlash')}: ${i + 1}`}><Trash2 size={13} /></button>
          </div>))}
        <button type="button" className={tugma} onClick={() => ozgar({ ...holat, komissiya: [...holat.komissiya, { nom: '', lavozim: '', tashkilot: '' }] })}><Plus size={13} className="mr-1 inline" />{t('A’zo qo‘shish')}</button>
        {holat.komissiya.length > 0 && <p className="text-[11px] text-text-dim">{t('Imzochilar reestridan to‘ldirildi; o‘zgartirish mumkin.')}</p>}
      </section>

      <section aria-label={t('Ishlar')} className="space-y-2">
        <div className="text-xs font-semibold">{t('Defekt ro‘yxati')} ({holat.qatorlar.length})</div>
        {holat.qatorlar.length === 0 && <p className="text-xs text-text-dim">{holat.obyektId == null ? t('Avval obyektni tanlang.') : t('Quyidagi smeta ishlaridan tanlang yoki qo‘lda qator qo‘shing.')}</p>}
        <ol className="space-y-2">{holat.qatorlar.map((x, i) => (
          <QatorKarta key={x.kalit} i={i} q={x} ozgar={qatorOzgar} xotira={xotira} matnSaqla={matnSaqla} olib={() => ozgar({ ...holat, qatorlar: holat.qatorlar.filter((y) => y.kalit !== x.kalit) })} />))}</ol>
        <div className="space-y-1 rounded border border-border p-2">
          <label className="text-xs text-text-dim">{t('Smeta ishlaridan qo‘shish')}
            <input className={`${inp} mt-1 block w-full`} value={izla} disabled={holat.obyektId == null} placeholder={t('Ish nomi yoki shifri')}
              onChange={(e) => setIzla(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && royxat[0]) { e.preventDefault(); qosh(royxat[0]); } }} /></label>
          {ishXato && <p className="text-xs text-danger">{ishXato}</p>}
          {ishlar == null && holat.obyektId != null && !ishXato && <p className="text-xs text-text-dim">{t('Yuklanmoqda…')}</p>}
          {ishlar != null && <ul className="max-h-56 space-y-0.5 overflow-auto" aria-label={t('Smeta ishlari')}>
            {royxat.map((i) => (
              <li key={i.id}><button type="button" className="w-full rounded px-1.5 py-1 text-left text-xs hover:bg-surface-2 focus-visible:outline focus-visible:outline-2" onClick={() => qosh(i)}>
                <span className="text-text-dim">{i.kod ?? '—'} · </span>{i.nom}<span className="text-text-dim"> · {i.hajm ?? '—'} {i.birlik ?? ''}</span></button></li>))}
            {!royxat.length && <li className="px-1.5 py-1 text-xs text-text-dim">{t('Mos ish topilmadi.')}</li>}
          </ul>}
          <button type="button" className={tugma} onClick={() => ozgar({ ...holat, qatorlar: [...holat.qatorlar, bushQator()] })}><Plus size={13} className="mr-1 inline" />{t('Qo‘lda qator qo‘shish')}</button>
        </div>
      </section>
    </div>
  );
}

/* ───────── Konteyner: ma'lumotni yuklaydi, bir marta kiritish ───────── */
export function DefektAkt({ kompaniyaId, kompaniyaNom, holat, ozgar, q, ol }: { kompaniyaId: number; kompaniyaNom: string | null; holat: DefektHolat; ozgar: (h: DefektHolat) => void; q: Record<string, string>; ol: (k: string, v: string) => void }) {
  const [obyektlar, setObyektlar] = useState<Array<{ id: number; nom: string }>>([]);
  const [ishlar, setIshlar] = useState<SmetaIsh[] | null>(null);
  const [ishXato, setIshXato] = useState('');
  const [manbalar, setManbalar] = useState<Partial<Record<string, Manba>>>({});
  const [globalId] = useGlobalObyektId();
  const [nomlar, , tafsilot] = useHujjatTomonlari(kompaniyaId, holat.obyektId);
  const xotira = useMemo(() => (holat.obyektId != null ? xotiraOl(globalThis.localStorage, kompaniyaId, holat.obyektId) : {}), [kompaniyaId, holat.obyektId, holat.qatorlar]);
  const avto = useRef<Record<string, string>>({});
  const qRef = useRef(q); qRef.current = q;
  const holatRef = useRef(holat); holatRef.current = holat;

  useEffect(() => { let bekor = false; void sbT2ObyektlarOlKomp(kompaniyaId).then((r) => { if (!bekor && r.ok) setObyektlar((r.qatorlar ?? []).map((o) => ({ id: o.id, nom: o.nom }))); }); return () => { bekor = true; }; }, [kompaniyaId]);

  const tanla = useCallback((id: number | null) => {
    const eski = holatRef.current;
    if (eski.obyektId != null) qoralamaYoz(globalThis.localStorage, kompaniyaId, eski.obyektId, { qatorlar: eski.qatorlar });
    const dr = id != null ? qoralamaOl(globalThis.localStorage, kompaniyaId, id) : null;
    ozgar({ obyektId: id, qatorlar: dr?.qatorlar ?? [], komissiya: [] });
    setIshlar(null); setIshXato('');
    const nom = obyektlar.find((o) => o.id === id)?.nom ?? '';
    ol('obyekt', nom);
  }, [kompaniyaId, obyektlar, ozgar, ol]);

  // Yagona yuqori obyekt tanlovi (PTO ish joyi) — hali tanlanmagan bo'lsa shundan boshlanadi.
  useEffect(() => { if (holat.obyektId == null && globalId != null && obyektlar.some((o) => o.id === globalId)) tanla(globalId); }, [globalId, obyektlar, holat.obyektId, tanla]);

  // Smeta ishlari (faqat faol versiya) + manzil + shartnoma.
  useEffect(() => {
    const oid = holat.obyektId; if (oid == null) return;
    let bekor = false;
    void defektSmetaIshlariOl(oid).then((r) => { if (bekor) return; if (r.ok) { setIshlar(r.ishlar); setIshXato(''); } else setIshXato(r.error); });
    void Promise.all([sbObyektManzilOl(oid).catch(() => null), shartnomaLiniyaOl(kompaniyaId).catch(() => null)]).then(([manzil, l]) => {
      if (bekor) return;
      const lin = l && l.ok ? l.natija : null;
      const ob = lin?.obyektlar.find((o) => o.id === oid);
      const sh = lin?.shartnomalar.find((s) => s.id === ob?.asosiy_shartnoma_id);
      toldir('manzil', manzil, 'obyekt');
      toldir('shartnoma', sh ? `№ ${sh.raqam}${sh.nom ? `, ${sh.nom}` : ''}` : null, 'shartnoma');
    });
    return () => { bekor = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holat.obyektId, kompaniyaId]);

  // Imzochilar reestri: buyurtmachi / pudratchi / texnadzor + komissiya (reestr > shartnoma > kompaniya).
  useEffect(() => {
    if (holat.obyektId == null || !tafsilot || tafsilot.yuklanmoqda) return;
    toldir('zakazchik', nomlar.zakazchik, 'reestr');
    toldir('pudratchi', nomlar.pudratchi, 'reestr');
    toldir('texnadzor', nomlar.texnadzor, 'reestr');
    if (bosh(qRef.current.pudratchi) && kompaniyaNom) toldir('pudratchi', kompaniyaNom, 'kompaniya');
    if (holatRef.current.komissiya.length === 0) { const k = komissiyaReestrdan(tafsilot.imzochilar); if (k.length) ozgar({ ...holatRef.current, komissiya: k }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holat.obyektId, tafsilot?.yuklanmoqda, nomlar.zakazchik, nomlar.pudratchi, nomlar.texnadzor, kompaniyaNom]);

  /** Faqat bo'sh yoki avvalgi avto-qiymat turgan maydonni almashtiradi: qo'lda yozilgan qiymat saqlanadi. */
  function toldir(k: string, v: string | null | undefined, manba: Manba) {
    const yangi = (v ?? '').trim(); if (!yangi) return;
    const joriy = (qRef.current[k] ?? '').trim();
    if (joriy && joriy !== avto.current[k]) return;
    avto.current[k] = yangi; ol(k, yangi); setManbalar((m) => ({ ...m, [k]: manba }));
  }

  // Qoralama (mahalliy) — har o'zgarishda; matn xotirasi — nuqson maydonidan chiqilganda (yozayotganda taklif miltillamasin).
  useEffect(() => {
    if (holat.obyektId == null) return;
    qoralamaYoz(globalThis.localStorage, kompaniyaId, holat.obyektId, { qatorlar: holat.qatorlar });
  }, [kompaniyaId, holat.obyektId, holat.qatorlar]);
  const matnSaqla = useCallback(() => { const h = holatRef.current; if (h.obyektId != null) xotiraYoz(globalThis.localStorage, kompaniyaId, h.obyektId, h.qatorlar); }, [kompaniyaId]);

  return <DefektKorinish obyektlar={obyektlar} holat={holat} ozgar={ozgar} ishlar={ishlar} ishXato={ishXato} xotira={xotira} q={q} ol={ol} manbalar={manbalar} tanlaObyekt={tanla} matnSaqla={matnSaqla} />;
}
