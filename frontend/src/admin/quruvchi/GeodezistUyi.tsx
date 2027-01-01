/**
 * GEODEZISTNING ISH JOYI (telefon): tepada «Sizdan kutilmoqda» — asbob qiyoslash muddati, tugallanmagan qoralama, sxemasi yoki akti yo'q ishlar;
 * keyin yangi hujjat; keyin o'z hujjatlari holati bilan. Obyekt, ish, sana, asbob, imzochi va ism tayyor turadi: odam faqat o'lchovni yozadi.
 * Navbat qoidasi va shakllar «Geodezist» tabi (sifat-korinish.tsx, lib/quruvchi/sifat.ts) bilan BITTA; bu yerda ikkinchi hisob yo'q. Yozuv avval
 * telefonga saqlanadi, internet kelganda o'zi ketadi. Huquq: survey.write (yoki document.write); obyekt doirasi va yakuniy baho serverda. Pul yo'q.
 */
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, ChevronLeft, CloudOff, FilePenLine, Ruler, WifiOff } from 'lucide-react';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { IyerarxiyaTanlagich } from '../../umumiy/ui/IyerarxiyaTanlagich';
import { toast } from '../../umumiy/ui/Toast';
import { bugunToshkent } from '../../lib/aosr-sana';
import { asbobOgohlari } from '../../lib/quruvchi/geodezist';
import { yukOl } from '../../lib/quruvchi/geodezist-navbat';
import { geodezistNavbati, GEODEZ_TUR_NOMI, type GeodezTur, type NavbatQator } from '../../lib/quruvchi/sifat';
import type { NavbatYozuv } from '../../lib/usta/navbat';
import { qidiruvdaBor } from '../../i18n/lotin-kirill';
import { t } from '../../i18n/til';
import { Blok, Katta } from '../darvoza/qismlar';
import { GeodezForma, GeodezKarta, ishNomlari, NAVBAT_TUR, SxemaForma, SxemaKarta, type FormaBoshi, type GeodezHolati, type SxemaHolati } from './sifat-korinish';
import { HajmBolimi, hajmShakliga, type HajmShakli } from './geodezist-hajm';
import { ChokishBolimi, siklShakliga, type SiklShakli } from './geodezist-chokish';
import { useAsboblar } from './useGeoMalumot';
import { useGeodezist, type OchiqForma } from './useGeodezist';

const BIRDAN = 5;
const kunMatn = (iso: string) => iso.split('-').reverse().join('.');
const soat = (ms: number) => new Date(ms).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
const formaKaliti = (o: OchiqForma) => `${o.kalit}:${o.shakl}`;
const Quti = ({ rang, children, rol = 'status', testid }: { rang: 'warn' | 'danger' | 'ok' | 'oddiy'; children: ReactNode; rol?: 'status' | 'alert'; testid?: string }) => (
  <div role={rol} data-testid={testid} className={`flex flex-col gap-2 rounded-[var(--radius-md)] p-3 text-[15px] text-text ${{ warn: 'bg-[var(--warn-soft)]', danger: 'bg-[var(--danger-soft)]', ok: 'bg-[var(--ok-soft)]', oddiy: 'border border-border bg-surface' }[rang]}`}>{children}</div>
);

/** Rad etilgan yozuvni shaklga qaytarish («Tuzatish»). */
function yozuvdanHolat(y: NavbatYozuv): FormaBoshi {
  const p = yukOl(y); if (p.shakl === 'hajm' || p.shakl === 'chokish') return {}; const fayl = y.foto ? (y.foto instanceof File ? y.foto : new File([y.foto], 'sxema', { type: y.foto.type })) : null;
  if (p.shakl === 'sxema') { const f = p.forma; return { nom: f.nom, raqam: f.raqam ?? '', varaq: f.varaq ?? '', sana: f.sana, chizdi: f.chizdi_fio, tekshirdi: f.tekshirdi_fio ?? '', qatorlar: f.chetlanishlar, fayl }; }
  const f = p.forma;
  return { tur: f.tur, raqam: f.raqam, sana: f.sana, joy: f.joy ?? '', asbob: { nom: f.asbob_nom, raqam: f.asbob_raqam ?? '', tekshiruv: f.asbob_tekshiruv_sana, amal: f.asbob_amal_gacha }, bajardi: f.bajardi_fio,
    dopPlan: f.dopusk_plan_mm ?? '', dopBal: f.dopusk_balandlik_mm ?? '', rollar: f.imzochi_rollar, nuqtalar: f.nuqtalar, fayl };
}

export default function GeodezistUyi() {
  const k = useKompaniya();
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null); const uid = k.foydalanuvchi?.id ?? null;
  const [tanlangan, setTanlangan] = useState<number | null>(null);
  const d = useGeodezist(kid, uid, tanlangan);
  const [och, setOch] = useState<(OchiqForma & { boshlangich: FormaBoshi; eskiYozuv?: string }) | null>(null);
  /** Hajm hisobi yoki cho'kish kuzatuvi bo'limi (rad etilgan yozuv bo'lsa - shu yozuv bilan). */
  const [bolim, setBolim] = useState<{ tur: 'hajm'; bosh?: HajmShakli } | { tur: 'chokish'; bosh?: SiklShakli } | null>(null);
  const [tanlash, setTanlash] = useState(false);
  const [hammasi, setHammasi] = useState(false);
  const [barcha, setBarcha] = useState(false);
  const taymer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bugun = bugunToshkent();
  const m = d.malumot; const ob = m?.obyekt ?? null;
  const { asboblar, eslab } = useAsboblar(kid, uid, ob?.asboblar);
  const nom = m?.obyektlar.find((o) => o.id === ob?.id)?.nom ?? null;
  const navbat = useMemo(() => (ob ? geodezistNavbati({ bugun, grafik: d.reja, aosrlar: ob.aosrlar, aosrBog: ob.aosrBog, qamrov: ob.qamrov, ijro: ob.ijro }) : []), [ob, d.reja, bugun]);

  const ochish = (o: OchiqForma, boshlangich?: FormaBoshi, eskiYozuv?: string) => {
    const q = d.qoralamalar[formaKaliti(o)]; const as = asboblar[0];
    /* Tayyor turadigan ma'lumot: ism akkauntdan, asbob oxirgi aktdan. Dopusk TAXMIN qilinmaydi. */
    const tayyor = { ...(ob?.men ? { chizdi: ob.men, bajardi: ob.men } : {}), ...(as ? { asbob: as } : {}) };
    setTanlash(false); setOch({ ...o, eskiYozuv, boshlangich: boshlangich ?? { ...tayyor, ...(q?.holat ?? {}) } });
    try { window.scrollTo({ top: 0 }); } catch { /* jsdom */ }
  };
  const navbatdan = (q: NavbatQator, shakl: OchiqForma['shakl']) => ochish({ kalit: q.kalit, shakl, tur: NAVBAT_TUR[q.tur].geodez ?? 'syomka', aosrId: q.aosrId, qatorId: q.qatorId, ish: (q.aosrId && ob?.aosrNom.get(q.aosrId)) || q.nom });
  /** Hajm va cho'kish yozuvi o'z bo'limida ochiladi; markaga oid qisqa amal qayta kiritiladi. Rad etilgani ro'yxatdan olinadi: tuzatilgani yangi yozuv bo'lib ketadi. */
  const tuzat = (y: NavbatYozuv) => {
    const p = yukOl(y);
    if (p.shakl === 'hajm') { setBolim({ tur: 'hajm', bosh: hajmShakliga(p.forma) }); void d.ochir(y.id); return; }
    if (p.shakl === 'chokish') { setBolim({ tur: 'chokish', bosh: p.forma.amal === 'olchov' ? siklShakliga(p.forma.malumot) : undefined }); void d.ochir(y.id); return; }
    ochish({ kalit: p.navbatKaliti, shakl: p.shakl, tur: p.shakl === 'geodez' ? p.forma.tur : 'syomka', aosrId: p.aosrId, qatorId: p.qatorId, ish: p.ish }, yozuvdanHolat(y), y.id);
  };
  const yop = () => { if (taymer.current) clearTimeout(taymer.current); setOch(null); };

  const forma = () => {
    if (!och || !ob || kid == null) return null;
    const kalit = formaKaliti(och); const { boshlangich, eskiYozuv, ...o } = och;
    const onHolat = (h: SxemaHolati | GeodezHolati) => { if (taymer.current) clearTimeout(taymer.current); taymer.current = setTimeout(() => d.qoralamaYoz(kalit, { och: o, holat: h, vaqt: Date.now() }), 400); };
    const yubor = async (yuk: Parameters<typeof d.yoz>[1], fayl: File | null) => {
      if (taymer.current) clearTimeout(taymer.current);
      const r = await d.yoz(ob.id, yuk, fayl);
      if (eskiYozuv) await d.ochir(eskiYozuv);
      d.qoralamaYoz(kalit, null); setOch(null);
      if (r === 'ketdi') toast(t('Saqlandi'), 'ok'); else if (r === 'telefonda') toast(t('Telefonga yozildi, internet kelganda o‘zi ketadi'), 'warn');
    };
    const umumiy = { aosrId: o.aosrId, qatorId: o.qatorId, ish: o.ish, navbatKaliti: o.kalit };
    const sahifa = { kompaniyaId: kid, obyektId: ob.id, aosrId: o.aosrId, qatorId: o.qatorId, yoqilgan: true, onSaqlandi: yop, onYop: yop };
    return (
      <section aria-label={t('Yangi hujjat')} className="flex flex-col gap-3">
        <button type="button" onClick={yop} className="flex min-h-11 items-center gap-1 self-start text-[15px] font-semibold text-[var(--accent-text)]"><ChevronLeft size={20} aria-hidden="true" />{t('Orqaga')}</button>
        <h2 className="m-0 text-[18px] font-bold text-text">{o.shakl === 'sxema' ? t('Ijro sxemasi') : t('Geodezik akt')}{o.ish && <span className="block text-[14px] font-normal text-text-dim">{o.ish}</span>}</h2>
        {o.shakl === 'sxema'
          ? <SxemaForma key={kalit} {...sahifa} ishNom={o.ish ?? ''} telefon={{ boshlangich, onHolat, yubor: (f, fayl) => yubor({ ...umumiy, shakl: 'sxema', forma: f }, fayl) }} />
          : <GeodezForma key={kalit} {...sahifa} tur={o.tur} ishNom={o.ish} mavjud={[...ob.ijro.geodez, ...d.navbat.map(yukOl).flatMap((p) => (p.shakl === 'geodez' ? [{ tur: p.forma.tur, raqam: p.forma.raqam }] : []))]}
            telefon={{ boshlangich, onHolat, asboblar, imzochilar: ob.imzochilar, yubor: (f, fayl) => yubor({ ...umumiy, shakl: 'geodez', forma: f }, fayl) }} />}
      </section>
    );
  };

  let mazmun: ReactNode;
  if (kid == null) mazmun = <Quti rang="oddiy">{t('Avval kompaniyani tanlang.')}</Quti>;
  else if (!m && d.xato) mazmun = <Quti rang="oddiy" testid="geodezist-xato">{t(d.xato.matn)}<Katta onClick={() => void d.yangila()}>{t('Qayta urinish')}</Katta></Quti>;
  else if (!m) mazmun = <div role="status" aria-busy="true" aria-label={t('Yuklanmoqda…')} className="flex flex-col gap-3"><div className="skel h-16 rounded-[var(--radius-md)]" /><div className="skel h-40 rounded-[var(--radius-md)]" /></div>;
  else if (!ob && m.obyektlar.length === 0) mazmun = <Quti rang="oddiy">{t('Sizga hali obyekt biriktirilmagan. Rahbarga ayting: u sizni obyektga biriktiradi.')}</Quti>;
  else if (!ob) mazmun = <div className="flex flex-col gap-2"><p className="m-0 text-[16px] text-text">{t('Bugun qaysi obyektda ishlaysiz?')}</p>
    <IyerarxiyaTanlagich testid="geodezist-obyekt" yorliq={t('Obyekt')} bosMatn={t('Obyektni tanlang')} obyektlar={m.obyektlar} kompaniyaId={kid} qiymat={tanlangan} onTanla={setTanlangan} /></div>;
  else if (bolim) {
    const u = { kompaniyaId: kid, obyektId: ob.id, obyektNom: nom ?? '', uid, men: ob.men, asboblar, yozadi: true, yangilik: d.kutmoqda.length, yubor: async (y: Parameters<typeof d.bolimYoz>[1], fayl: File | null) => { const r = await d.bolimYoz(ob.id, y, fayl); if (r.t !== 'rad') eslab(y); return r; } };
    mazmun = <section aria-label={bolim.tur === 'hajm' ? t('Syomkadan hajm') : t('Cho‘kish kuzatuvi')} className="flex flex-col gap-3">
      <button type="button" onClick={() => setBolim(null)} className="flex min-h-11 items-center gap-1 self-start text-[15px] font-semibold text-[var(--accent-text)]"><ChevronLeft size={20} aria-hidden="true" />{t('Orqaga')}</button>
      <h2 className="m-0 text-[18px] font-bold text-text">{bolim.tur === 'hajm' ? t('Syomkadan hajm') : t('Cho‘kish kuzatuvi')}</h2>
      {bolim.tur === 'hajm' ? <HajmBolimi key={ob.id} {...u} boshlangich={bolim.bosh} /> : <ChokishBolimi key={ob.id} {...u} boshlangich={bolim.bosh} />}
    </section>;
  }
  else if (och) mazmun = forma();
  else {
    const ishNomi = ishNomlari({ qamrov: ob.qamrov, aosrBog: ob.aosrBog }, d.reja ?? []);
    const ogoh = asbobOgohlari(asboblar, bugun); const qoralama = Object.entries(d.qoralamalar).sort((a, b) => b[1].vaqt - a[1].vaqt);
    const telefonda = new Set(d.navbat.map((y) => yukOl(y).navbatKaliti));
    const kutadi = navbat.filter((q) => !telefonda.has(q.kalit));
    const hujjatlar = [...ob.ijro.geodez.map((g) => ({ kalit: `g${g.id}`, sana: g.sana, id: g.id, g, s: null })), ...ob.ijro.sxemalar.map((s) => ({ kalit: `s${s.id}`, sana: s.sana, id: s.id, g: null, s }))].sort((a, b) => b.sana.localeCompare(a.sana) || b.id - a.id);
    const meniki = hujjatlar.filter((x) => (x.g ?? x.s)!.meniki === true); const korinadi = barcha ? hujjatlar : meniki.slice(0, 10);
    mazmun = <>
      <Blok nom={t('Sizdan kutilmoqda')}>
        {ogoh.map(({ asbob: a, kun }) => <Quti key={`${a.nom}|${a.raqam}`} rang={kun < 0 ? 'danger' : 'warn'} testid="asbob-ogoh"><span className="flex items-center gap-2"><AlertTriangle size={22} className="shrink-0" aria-hidden="true" /><span><b>{a.nom}{a.raqam ? ` № ${a.raqam}` : ''}</b><span className="block text-[13px]">
          {kun < 0 ? t('Qiyoslash (poverka) muddati {s} da tugagan: akt yozib bo‘lmaydi', { s: kunMatn(a.amal) }) : t('Qiyoslash (poverka) muddati {n} kundan keyin tugaydi: {s}', { n: kun, s: kunMatn(a.amal) })}</span></span></span></Quti>)}
        {qoralama.map(([kalit, q]) => <Quti key={kalit} rang="oddiy" testid="geodezist-qoralama"><span className="flex items-center gap-2"><FilePenLine size={22} className="shrink-0 text-[var(--accent-text)]" aria-hidden="true" /><span><b>{t('Tugallanmagan')}: {q.och.shakl === 'sxema' ? t('Ijro sxemasi') : t('Geodezik akt')}</b><span className="block text-[13px] text-text-dim">{q.och.ish ?? '—'}</span></span></span>
          <span className="flex gap-2"><button type="button" className="fz-btn fz-btn--primary min-h-12 flex-1" onClick={() => ochish(q.och)}>{t('Davom ettirish')}</button><button type="button" className="fz-btn fz-btn--ghost min-h-12" onClick={() => d.qoralamaYoz(kalit, null)}>{t('Olib tashlash')}</button></span></Quti>)}
        {kutadi.length === 0 && ogoh.length === 0 && qoralama.length === 0 && <Quti rang="ok"><span className="flex items-center gap-3 font-semibold"><CheckCircle2 size={24} className="shrink-0 text-ok" aria-hidden="true" />{t('Sxemasi yoki geodezik akti yetishmayotgan ish yo‘q.')}</span></Quti>}
        <ul className="m-0 flex list-none flex-col gap-2 p-0">{(hammasi ? kutadi : kutadi.slice(0, BIRDAN)).map((q) => (
          <li key={q.kalit} data-testid="geodezist-vazifa" className={`flex flex-col gap-2 rounded-[var(--radius-md)] border p-3 ${q.kechikish != null ? 'border-transparent bg-[var(--warn-soft)]' : 'border-border bg-surface'}`}>
            <span className="text-[16px] font-semibold leading-5 text-text">{(q.aosrId && ob.aosrNom.get(q.aosrId)) || q.nom}<span className="block text-[13px] font-normal text-text-dim">{q.aosrId ? `${q.nom} · ` : ''}{t(q.sabab)}{q.muddat ? ` · ${kunMatn(q.muddat)}` : ''}</span></span>
            <span className="flex gap-2">
              <button type="button" className="fz-btn fz-btn--primary min-h-12 flex-1" onClick={() => navbatdan(q, q.tur === 'razbivka' ? 'geodez' : 'sxema')}>{q.tur === 'razbivka' ? t('Razbivka akti') : t('Ijro sxemasi')}</button>
              {q.tur !== 'razbivka' && <button type="button" className="fz-btn min-h-12 flex-1" onClick={() => navbatdan(q, 'geodez')}>{t('Ijro s‘yomkasi')}</button>}
            </span>
          </li>))}</ul>
        {kutadi.length > BIRDAN && <button type="button" className="fz-btn min-h-12" onClick={() => setHammasi((x) => !x)}>{hammasi ? t('Kamroq ko‘rsatish') : t('Yana {n} ta ish', { n: kutadi.length - BIRDAN })}</button>}
      </Blok>
      <Blok nom={t('O‘lchov va hisob')}><div className="grid grid-cols-2 gap-2"><Katta onClick={() => setBolim({ tur: 'hajm' })}>{t('Syomkadan hajm')}</Katta><Katta onClick={() => setBolim({ tur: 'chokish' })}>{t('Cho‘kish kuzatuvi')}</Katta></div></Blok>
      <Blok nom={t('Yangi hujjat')}>
        {tanlash ? <IshTanlash ishlar={[...ob.aosrlar.filter((a) => !a.qoralama && a.holat !== 'bekor').map((a) => ({ kalit: `aosr:${a.id}`, nom: ob.aosrNom.get(a.id) ?? '—', izoh: `АОСР № ${a.raqam ?? '—'}`, aosrId: a.id, qatorId: null })),
          ...ob.qamrov.map((c) => ({ kalit: `q:${c.qator_id}`, nom: c.nom ?? `#${c.qator_id}`, izoh: c.kod ?? '', aosrId: null, qatorId: c.qator_id }))]}
          onTanla={(x) => ochish({ kalit: x.kalit, shakl: 'sxema', tur: 'syomka', aosrId: x.aosrId, qatorId: x.qatorId, ish: x.nom })} onYop={() => setTanlash(false)} />
          : <div className="grid grid-cols-2 gap-2">
            <Katta asosiy className="col-span-2" onClick={() => setTanlash(true)}><Ruler size={22} aria-hidden="true" />{t('Yangi ijro sxemasi')}</Katta>
            {(['razbivka', 'reper'] as const).map((x: GeodezTur) => <Katta key={x} onClick={() => ochish({ kalit: `yangi:${x}`, shakl: 'geodez', tur: x, aosrId: null, qatorId: null, ish: null })}>{x === 'razbivka' ? t('Razbivka akti') : t(GEODEZ_TUR_NOMI[x])}</Katta>)}
          </div>}
      </Blok>
      <Blok nom={barcha ? t('Obyekt geodezik hujjatlari') : t('Oxirgi hujjatlarim')} yon={hujjatlar.length > meniki.length || barcha ? <button type="button" className="min-h-11 text-[13px] font-semibold text-[var(--accent-text)]" onClick={() => setBarcha((x) => !x)}>{barcha ? t('Faqat meniki') : t('Obyektdagi hammasi ({n})', { n: hujjatlar.length })}</button> : undefined}>
        {ob.bekorlar.length > 0 && !barcha && ob.bekorlar.slice(0, 3).map((x) => <Quti key={`${x.tur}${x.id}`} rang="warn" testid="geodezist-bekor"><span><b>{x.nom}</b> — {t('bekor qilingan')}{x.sabab && `: ${x.sabab}`}</span></Quti>)}
        {korinadi.length === 0 ? <p className="m-0 text-[14px] text-text-dim">{t('Hali hujjat yozilmagan')}</p> : <ul className="m-0 flex list-none flex-col gap-2 p-0" data-testid="geodezist-hujjatlar">{korinadi.map((x) => {
          const u = { obyektNom: nom ?? '', kompaniyaId: kid, yoqilgan: d.onlayn, onBekor: () => void d.yangila(), bekorMumkin: (x.g ?? x.s)!.meniki === true };
          return x.g ? <GeodezKarta key={x.kalit} g={x.g} ish={ishNomi(x.g)} {...u} /> : <SxemaKarta key={x.kalit} s={x.s!} ish={ishNomi(x.s!)} {...u} />; })}</ul>}
      </Blok>
    </>;
  }

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-4 px-3 pb-24 pt-3" data-testid="geodezist-uyi">
      <header>
        <h1 className="m-0 text-[22px] font-bold text-text">{nom ?? t('Geodezist')}</h1>
        {nom && <p className="m-0 text-[13px] text-text-dim">{t('Geodezist')}</p>}
        {tanlangan != null && !och && !bolim && <button type="button" onClick={() => setTanlangan(null)} className="min-h-11 text-[14px] font-semibold text-[var(--accent-text)]">{t('Boshqa obyekt')}</button>}
      </header>
      {m && (!d.onlayn || d.eski != null) && <Quti rang="warn"><span className="flex items-center gap-2 text-[14px]"><WifiOff size={18} className="shrink-0" aria-hidden="true" /><span>{t('Internet yo‘q. Yozavering: hammasi telefonda saqlanadi va o‘zi ketadi.')}{d.eski != null && ` ${t('Ro‘yxat {s} dagi holat.', { s: soat(d.eski) })}`}</span></span></Quti>}
      {d.kutmoqda.length > 0 && <div role="status" data-testid="geodezist-navbat" className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-border bg-surface-2 p-3 text-[14px] text-text"><span className="flex items-center gap-2"><CloudOff size={18} aria-hidden="true" />{t('Hali ketmagan yozuv: {n} ta', { n: d.kutmoqda.length })}</span>
        <button type="button" className="fz-btn min-h-11" onClick={() => void d.yubor()}>{t('Hozir yuborish')}</button></div>}
      {!och && d.rad.map((y) => { const p = yukOl(y); return (
        <Quti key={y.id} rang="danger" rol="alert" testid="geodezist-rad"><b>{p.shakl === 'sxema' ? t('Ijro sxemasi') : p.shakl === 'hajm' ? `${t('Syomkadan hajm')} № ${p.forma.raqam}` : p.shakl === 'chokish' ? t('Cho‘kish kuzatuvi') : `${t('Geodezik akt')} № ${p.forma.raqam}`}{p.ish && `: ${p.ish}`} — {t('qabul qilinmadi')}</b><span className="text-[14px]">{t(y.xato ?? '')}</span>
          <span className="flex flex-wrap gap-2">
            {ob && y.obyektId === ob.id && <button type="button" className="fz-btn fz-btn--primary min-h-11" onClick={() => tuzat(y)}>{t('Tuzatish')}</button>}
            <button type="button" className="fz-btn min-h-11" onClick={() => void d.qayta(y)}>{t('Qayta yuborish')}</button>
            <button type="button" className="fz-btn fz-btn--ghost min-h-11" onClick={() => void d.ochir(y.id)}>{t('Olib tashlash')}</button></span></Quti>); })}
      {mazmun}
    </div>
  );
}

type TanlovIsh = { kalit: string; nom: string; izoh: string; aosrId: number | null; qatorId: number | null };
function IshTanlash({ ishlar, onTanla, onYop }: { ishlar: readonly TanlovIsh[]; onTanla: (x: TanlovIsh) => void; onYop: () => void }) {
  const [q, setQ] = useState('');
  const topildi = ishlar.filter((x) => !q.trim() || qidiruvdaBor(`${x.nom} ${x.izoh}`, q));
  return (
    <div className="flex flex-col gap-2" data-testid="geodezist-ish-tanlash">
      <label className="flex flex-col gap-1 text-[14px] text-text-dim">{t('Qaysi ishning sxemasi?')}<input className="input h-12 w-full px-3 text-[16px] text-text" type="search" placeholder={t('Ish nomi, shifr yoki АОСР raqami')} value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">{topildi.slice(0, 30).map((x) => <li key={x.kalit}><button type="button" onClick={() => onTanla(x)} className="min-h-12 w-full rounded-[var(--radius-md)] border border-border bg-surface px-3 py-2 text-left text-[15px] text-text">{x.nom}{x.izoh && <span className="block text-[12px] text-text-dim">{x.izoh}</span>}</button></li>)}</ul>
      {topildi.length > 30 && <p className="m-0 text-[13px] text-text-dim">{t('Yana {n} ta ish bor, qidiring', { n: topildi.length - 30 })}</p>}
      {topildi.length === 0 && <p className="m-0 text-[14px] text-text-dim">{ishlar.length === 0 ? t('Bu obyektda hali bajarilgan ish ham, АОСР ham yo‘q. Prorab faktni yozgach ishlar shu yerda chiqadi.') : t('Topilmadi')}</p>}
      <button type="button" className="fz-btn min-h-12" onClick={onYop}>{t('Yopish')}</button>
    </div>
  );
}
