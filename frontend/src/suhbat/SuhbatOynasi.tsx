/**
 * Ochiq suhbat oynasi: xabarlar (kun va muallif bo'yicha guruhlangan), o'qilganlik, javob/tahrir/o'chirish/uzatish/reaksiya, fayl va QURAI hujjati, ichki qidiruv.
 * `h.sozlamalar === null` — server kengaytmani hali bilmaydi: yozish, javob va o'qish eskicha ishlaydi, qolgan tugmalar chiqmaydi.
 */
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type Dispatch } from 'react';
import { ArrowLeft, Ban, ChevronDown, ChevronUp, Copy, Forward, Link2, MoreVertical, Pencil, Reply, Search, Trash2, UserPlus, Users, X } from 'lucide-react';
import { t } from '../i18n/til';
import { toast } from '../umumiy/ui/Toast';
import { pushMarkaz } from '../push/pushMarkaz';
import { suhbatApi, type Faollik } from './api';
import { oqilganGacha, sozlamasi, suhbatNomi, type Harakat, type Profil, type RoyxatElement, type SuhbatHolat, type SuhbatInfo, type SuhbatSozlama, type Xabar } from './holat';
import { guruhla, kunSarlavha, ochirishMumkin, tahrirMumkin, toliqVaqt, xabarMatni, xabarQisqa, xatoMatn } from './yordamchi';
import type { Navbat } from './navbat';
import { Avatar, Menyu, Oyna, type Band, type MenyuJoy } from './Umumiy';
import { sozlamaBandlari } from './RoyxatQator';
import { NavbatBalon, XabarBalon } from './XabarBalon';
import { Yozish } from './Yozish';
import { AzolarOynasi, FaylOynasi, HujjatOynasi, RasmOynasi, UzatishOynasi } from './Oynalar';
import { HavolaOynasi } from './Havola';
import { jarvisChaqirildi } from './jarvis/chaqiruv';
import { JarvisJavobOrni, JarvisPaneli, useJarvisSuhbat } from './jarvis/JarvisQator';

/** Server ruxsat bergan reaksiyalar (workers/suhbat/src/kontrakt.ts REAKSIYALAR bilan bir xil — testda solishtiriladi). */
export const REAKSIYALAR = ['👍', '❤️', '✅', '👀', '🔥', '❓'];
const SAHIFA = 100;
/** Eski xabarga o'tishda ko'pi bilan shuncha sahifa yuklanadi. */
const SAHIFA_CHEGARA = 30;

const faollikMatn = (f: Faollik | null): string => {
  if (!f) return t('Shaxsiy suhbat');
  if (f.k === 'aniq') return f.onlayn ? t('onlayn') : f.oxirgi ? t('oxirgi faollik: {v}', { v: toliqVaqt(new Date(f.oxirgi).getTime()) }) : t('uzoq vaqt oldin edi');
  return { yaqinda: t('yaqinda edi'), hafta: t('shu hafta edi'), oy: t('shu oy edi'), uzoq: t('uzoq vaqt oldin edi') }[f.b];
};

type Props = {
  h: SuhbatHolat; element: RoyxatElement; dispatch: Dispatch<Harakat>; navbat: Navbat;
  qoralama: string; onQoralama(m: string): void;
  /** Ochilganda shu xabarga o'tiladi (qidiruv natijasidan). */
  nishon: number | null; onNishon(): void;
  onSozla(q: Partial<SuhbatSozlama>): void; onOch(suhbat: string): void; orqaga(): void;
};

export function SuhbatOynasi({ h, element, dispatch, navbat, qoralama, onQoralama, nishon, onNishon, onSozla, onOch, orqaga }: Props) {
  const id = element.suhbat; const guruh = element.turi === 'guruh'; const kengaytma = h.sozlamalar !== null; const men = h.men;
  const xabarlar = h.xabarlar[id]; const kutilayotgan = h.kutilayotgan.filter(k => k.suhbat === id);
  const nom = suhbatNomi(h, element, t('Suhbat'));
  const js = useJarvisSuhbat(element, men, xabarlar);
  const [info, setInfo] = useState<SuhbatInfo | null>(null);
  const [faollik, setFaollik] = useState<Faollik | null>(null);
  const [javob, setJavob] = useState<Xabar | null>(null);
  const [tahrir, setTahrir] = useState<Xabar | null>(null);
  const [menyu, setMenyu] = useState<{ x: Xabar; joy: MenyuJoy } | null>(null);
  const [boshMenyu, setBoshMenyu] = useState<MenyuJoy | null>(null);
  const [oyna, setOyna] = useState<'azolar' | 'havola' | 'hujjat' | null>(null);
  const [fayllar, setFayllar] = useState<File[] | null>(null);
  const [uzat, setUzat] = useState<Xabar | null>(null);
  const [ochir, setOchir] = useState<Xabar | null>(null);
  const [rasm, setRasm] = useState<Xabar | null>(null);
  const [tashlash, setTashlash] = useState(false);
  const [belgilangan, setBelgilangan] = useState<number | null>(null);
  const [bor, setBor] = useState<number | null>(null);
  const [tayyor, setTayyor] = useState(false);
  const [xato, setXato] = useState<string | null>(null);
  const [pastdami, setPastdami] = useState(true);
  const [korinadi, setKorinadi] = useState(() => document.visibilityState !== 'hidden');
  const [qidiruv, setQidiruv] = useState<string | null>(null);
  /** «Yangi xabarlar» chizig'i: suhbat ochilgan paytdagi holat bo'yicha, o'qilgach ham joyida turadi. */
  const [bolinma] = useState(() => (element.oqilmagan > 0 ? element.oqilgan : null));

  const quti = useRef<HTMLDivElement | null>(null); const ichki = useRef<HTMLDivElement | null>(null);
  const pastda = useRef(true); const saqla = useRef<number | null>(null); const yuklanmoqda = useRef(false);
  const hRef = useRef(h); hRef.current = h;

  /* ---------- yuklash ---------- */
  const yukla = useCallback(async (oldin: number | null, limit: number): Promise<{ birinchi: number; yana: boolean } | null> => {
    const r = await suhbatApi.tarix(id, oldin, limit);
    if (!r.ok || !Array.isArray(r.xabarlar)) { setXato(r.ok ? 'ICHKI_XATO' : r.code); return null; }
    setXato(null);
    if (oldin !== null && quti.current) saqla.current = quti.current.scrollHeight - quti.current.scrollTop;
    dispatch({ t: 'tarix_keldi', suhbat: id, xabarlar: r.xabarlar, yana: !!r.yana, oxirgi: oldin === null });
    return { birinchi: r.xabarlar[0]?.seq ?? 0, yana: !!r.yana };
  }, [id, dispatch]);
  /** `seq` xabari ro'yxatga tushguncha orqaga yuklaydi. */
  const yuklaGacha = useCallback(async (seq: number, birinchi: number, yana: boolean) => {
    for (let i = 0; i < SAHIFA_CHEGARA && yana && birinchi > seq; i++) { const r = await yukla(birinchi, SAHIFA); if (!r || !r.birinchi) return; birinchi = r.birinchi; yana = r.yana; }
  }, [yukla]);
  const boshidan = useCallback(async () => {
    if (yuklanmoqda.current) return;
    yuklanmoqda.current = true;
    const e = hRef.current.royxat.find(r => r.suhbat === id);
    const n = e?.oqilmagan ?? 0;
    const r = await yukla(null, Math.min(SAHIFA, Math.max(50, n + 15)));
    if (r && n > SAHIFA - 15) await yuklaGacha(e?.oqilgan ?? 0, r.birinchi, r.yana);
    yuklanmoqda.current = false;
    if (r) setTayyor(true);
  }, [id, yukla, yuklaGacha]);
  // Har ochilganda oxirgi sahifa qayta olinadi, uzilib ulanganda ham: orada o'tib ketgan xabar yo'qolmaydi
  useEffect(() => { void boshidan(); return pushMarkaz.qaytaTingla(() => void boshidan()); }, [boshidan]);
  const yuqoriga = useCallback(async () => {
    const x = hRef.current.xabarlar[id];
    if (yuklanmoqda.current || !x?.length || !hRef.current.yana[id]) return;
    yuklanmoqda.current = true; await yukla(x[0].seq, 50); yuklanmoqda.current = false;
  }, [id, yukla]);

  const infoYukla = useCallback(() => { void suhbatApi.info(id).then(r => { if (r.ok && Array.isArray(r.info?.azolar)) { setInfo(r.info); dispatch({ t: 'info_keldi', info: r.info, profillar: r.profillar ?? {} }); } }); }, [id, dispatch]);
  useEffect(() => { infoYukla(); return pushMarkaz.qaytaTingla(infoYukla); }, [infoYukla]);
  const hamroh = guruh ? null : element.hamroh;
  /* Xizmat botlari (id >= 9e9, functions/_shared/bot-katalog) faqat xabar yuboradi: server ularga yozishni rad etadi. */
  const bot = hamroh != null && hamroh >= 9_000_000_000;
  useEffect(() => { if (hamroh) void suhbatApi.faollik([hamroh]).then(r => { if (r.ok) setFaollik(r.holat?.[String(hamroh)] ?? null); }); }, [hamroh]);

  /* ---------- aylantirish ---------- */
  const oxiriga = useCallback(() => { const q = quti.current; if (q) q.scrollTop = q.scrollHeight; pastda.current = true; setPastdami(true); }, []);
  const olcha = useCallback(() => { const q = quti.current; if (!q) return; pastda.current = q.scrollHeight - q.scrollTop - q.clientHeight < 80; setPastdami(pastda.current); }, []);
  useLayoutEffect(() => {
    if (!tayyor) return;
    const b = quti.current?.querySelector<HTMLElement>('[data-bolinma]');
    if (b && quti.current) { quti.current.scrollTop = Math.max(0, b.offsetTop - 48); olcha(); } else oxiriga();
  }, [tayyor, oxiriga, olcha]);
  const birinchiSeq = xabarlar?.[0]?.seq ?? 0;
  useLayoutEffect(() => { if (saqla.current !== null && quti.current) quti.current.scrollTop = quti.current.scrollHeight - saqla.current; saqla.current = null; }, [birinchiSeq]);
  const oxirgiX = xabarlar?.at(-1); const oxirgi = oxirgiX?.seq ?? 0; const oxirgiMeniki = oxirgiX?.muallif === men;
  useLayoutEffect(() => { if (tayyor && (pastda.current || oxirgiMeniki)) oxiriga(); }, [oxirgi, oxirgiMeniki, tayyor, oxiriga]);
  useLayoutEffect(() => { if (kutilayotgan.length) oxiriga(); }, [kutilayotgan.length, oxiriga]);
  // Klaviatura ochilganda, maydon o'sganda yoki karta yuklanganda oxirgi xabar ko'rinib tursin
  useEffect(() => {
    if (typeof ResizeObserver !== 'function' || !quti.current || !ichki.current) return;
    const r = new ResizeObserver(() => { if (pastda.current && quti.current) quti.current.scrollTop = quti.current.scrollHeight; });
    r.observe(quti.current); r.observe(ichki.current);
    return () => r.disconnect();
  }, []);

  /* Aniq xabarga o'tish (javob iqtibosi, qidiruv natijasi) */
  useEffect(() => { if (nishon !== null && tayyor) { setBor(nishon); onNishon(); } }, [nishon, tayyor, onNishon]);
  useEffect(() => {
    if (bor === null || !tayyor) return;
    let faol = true;
    void (async () => {
      const x = hRef.current.xabarlar[id] ?? [];
      if (x.length && x[0].seq > bor) { yuklanmoqda.current = true; await yuklaGacha(bor, x[0].seq, !!hRef.current.yana[id]); yuklanmoqda.current = false; }
      if (!faol) return;
      requestAnimationFrame(() => {
        const el = document.getElementById(`x-${bor}`);
        if (el) { pastda.current = false; el.scrollIntoView({ block: 'center' }); olcha(); setBelgilangan(bor); setTimeout(() => setBelgilangan(b => (b === bor ? null : b)), 1800); }
        else toast(t('Bu xabarni topib bo‘lmadi.'), 'warn');
        setBor(null);
      });
    })();
    return () => { faol = false; };
  }, [bor, tayyor, id, yuklaGacha, olcha]);

  /* O'qildi: faqat varaq ko'rinib turganda va oxirgi xabar ekranda bo'lganda */
  useEffect(() => { const f = () => setKorinadi(document.visibilityState !== 'hidden'); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, []);
  useEffect(() => {
    if (!tayyor || !pastdami || !korinadi || !oxirgi || oxirgi <= element.oqilgan) return;
    if (pushMarkaz.yubor({ t: 'oqildi', suhbat: id, seq: oxirgi })) return;
    void suhbatApi.oqildi(id, oxirgi).then(r => { if (r.ok && r.element) dispatch({ t: 'server', f: { t: 'royxat', element: r.element } }); });
  }, [oxirgi, element.oqilgan, id, dispatch, tayyor, pastdami, korinadi]);

  /* ---------- amallar ---------- */
  const { profillar } = h;
  const ism = useCallback((u: number) => (u === men ? t('Siz') : profillar[String(u)]?.ism ?? t('A’zo')), [men, profillar]);
  const yubor = (matn: string) => {
    const klient_id = crypto.randomUUID();
    navbat.yubor({ klient_id, suhbat: id, matn, javob_seq: javob?.seq ?? null, vaqt: Date.now() });
    if (jarvisChaqirildi(matn)) js.sora(klient_id, matn, javob);
    setJavob(null);
  };
  const faylYubor = (f: File[], izoh: string) => {
    f.forEach((x, i) => navbat.yubor({ klient_id: crypto.randomUUID(), suhbat: id, matn: i === 0 ? izoh : '', javob_seq: i === 0 ? javob?.seq ?? null : null, vaqt: Date.now(),
      fayl: { nom: x.name || t('Rasm'), bayt: x.size, rasm: /^image\/(jpe?g|png|webp|gif)$/.test(x.type) } }, x));
    setFayllar(null); setJavob(null);
  };
  const ozgardi = (r: Awaited<ReturnType<typeof suhbatApi.tahrir>>) => { if (r.ok && r.xabar) dispatch({ t: 'xabar_ozgardi', xabar: r.xabar }); else toast(xatoMatn(r.ok ? 'ICHKI_XATO' : r.code), 'danger'); };
  /* Tahrir joyida: server tasdiqlamaguncha tahrir rejimi va yozilgan matn saqlanadi (xato bo'lsa yo'qolmaydi, yangi xabar ketmaydi). */
  const tahrirBand = useRef(false);
  const tahrirla = (x: Xabar, matn: string) => {
    if (matn === xabarMatni(x)) { setTahrir(null); return; }
    if (tahrirBand.current) return;
    tahrirBand.current = true;
    void suhbatApi.tahrir(id, x.seq, matn)
      .then(r => { ozgardi(r); if (r.ok && r.xabar) setTahrir(joriy => (joriy?.seq === x.seq ? null : joriy)); })
      .finally(() => { tahrirBand.current = false; });
  };
  const reaksiya = useCallback((x: Xabar, e: string) => {
    if (men === null) return;
    // Darhol ko'rinadi, server javobi ustidan yoziladi; xato bo'lsa asl holatiga qaytadi
    const bor_ = x.reaksiyalar?.some(r => r.e === e && r.u.includes(men));
    const tozasi = (x.reaksiyalar ?? []).map(r => ({ e: r.e, u: r.u.filter(u => u !== men) }));
    if (!bor_) { const r = tozasi.find(z => z.e === e); if (r) r.u.push(men); else tozasi.push({ e, u: [men] }); }
    dispatch({ t: 'xabar_ozgardi', xabar: { ...x, reaksiyalar: tozasi.filter(r => r.u.length) } });
    void suhbatApi.reaksiya(x.suhbat, x.seq, bor_ ? null : e).then(r => { if (r.ok && r.xabar) dispatch({ t: 'xabar_ozgardi', xabar: r.xabar }); else { dispatch({ t: 'xabar_ozgardi', xabar: x }); toast(xatoMatn(r.ok ? 'ICHKI_XATO' : r.code), 'danger'); } });
  }, [men, dispatch]);
  const javobBer = useCallback((x: Xabar) => { if (bot) return; setTahrir(null); setJavob(x); }, [bot]);
  const menyuOch = useCallback((x: Xabar, joy: MenyuJoy) => setMenyu({ x, joy }), []);
  const nusxala = (m: string) => { void navigator.clipboard?.writeText(m).then(() => toast(t('Nusxalandi.')), () => toast(t('Nusxalab bo‘lmadi.'), 'danger')); };
  const uzatish = async (qayerga: string) => {
    const x = uzat; setUzat(null); if (!x) return;
    const r = await suhbatApi.uzat(id, x.seq, qayerga, crypto.randomUUID());
    if (r.ok) { toast(t('Xabar uzatildi.')); if (qayerga !== id) onOch(qayerga); } else toast(xatoMatn(r.code), 'danger');
  };
  const guruhAdmin = !!info && guruh && info.azolar.some(a => a.u === men && (a.rol === 'egasi' || a.rol === 'admin'));
  const xabarBandlari = (x: Xabar): Band[] => [
    ...(!bot ? [{ nom: t('Javob berish'), belgi: <Reply size={17} />, bos: () => javobBer(x) }] : []),
    ...(xabarMatni(x) ? [{ nom: t('Matnni nusxalash'), belgi: <Copy size={17} />, bos: () => nusxala(xabarMatni(x)) }] : []),
    ...(kengaytma && !bot && tahrirMumkin(x, men) ? [{ nom: t('Tahrirlash'), belgi: <Pencil size={17} />, bos: () => { setJavob(null); setTahrir(x); } }] : []),
    ...(kengaytma ? [{ nom: t('Uzatish'), belgi: <Forward size={17} />, bos: () => setUzat(x) }] : []),
    ...(kengaytma && ochirishMumkin(x, men, guruhAdmin) ? [{ nom: t('O‘chirish'), belgi: <Trash2 size={17} />, xavfli: true, bos: () => setOchir(x) }] : []),
  ];
  const boshBandlar: Band[] = [
    ...(guruh && info ? [{ nom: t('A’zolar'), belgi: <Users size={17} />, bos: () => setOyna('azolar') }] : []),
    ...(guruhAdmin && element.kompaniya_id == null ? [{ nom: t('Taklif havolasi'), belgi: <Link2 size={17} />, bos: () => setOyna('havola') }] : []),
    ...(kengaytma ? sozlamaBandlari(sozlamasi(h, id), onSozla) : []),
    ...(hamroh ? [
      { nom: t('Kontaktga qo‘shish'), belgi: <UserPlus size={17} />, bos: () => void suhbatApi.kontakt(hamroh, true).then(r => toast(r.ok ? t('Kontaktlarga qo‘shildi.') : xatoMatn(r.code), r.ok ? 'ok' : 'danger')) },
      { nom: t('Bloklash'), belgi: <Ban size={17} />, xavfli: true, bos: () => void suhbatApi.blok(hamroh, true).then(r => toast(r.ok ? t('Foydalanuvchi bloklandi.') : xatoMatn(r.code), r.ok ? 'ok' : 'danger')) },
    ] : []),
  ];

  /** Har kun — alohida bo'lak: yopishqoq sana yozuvi keyingi kun kelganda ustma-ust tushmaydi. */
  const kunlar = useMemo(() => {
    const x = xabarlar ?? []; const k: { x: Xabar; j: ReturnType<typeof guruhla>[number] }[][] = [];
    guruhla(x).forEach((j, i) => { if (j.kun || !k.length) k.push([]); k[k.length - 1].push({ x: x[i], j }); });
    return k;
  }, [xabarlar]);
  const bySeq = useMemo(() => new Map((xabarlar ?? []).map(x => [x.seq, x])), [xabarlar]);
  const oqilganSeq = useMemo(() => oqilganGacha(h, id), [h, id]);
  const azolar = useMemo(() => (guruh && info ? info.azolar.filter(a => a.u !== men).map(a => profillar[String(a.u)]).filter((p): p is Profil => !!p?.username) : []), [guruh, info, men, profillar]);
  const bolinmaSeq = bolinma === null ? null : xabarlar?.find(x => x.seq > bolinma && x.muallif !== men)?.seq ?? null;
  const tugma = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-text-dim hover:bg-surface-2';

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-bg text-text" data-testid="suhbat-oynasi"
      onKeyDown={e => {
        if (kengaytma && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); setQidiruv(q => q ?? ''); }
        else if (e.key === 'Escape' && !e.defaultPrevented) { if (qidiruv !== null) setQidiruv(null); else orqaga(); }
      }}
      onDragOver={e => { if (kengaytma && !bot && e.dataTransfer.types.includes('Files')) { e.preventDefault(); setTashlash(true); } }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setTashlash(false); }}
      onDrop={e => { setTashlash(false); if (!kengaytma || bot || !e.dataTransfer.files.length) return; e.preventDefault(); setFayllar([...e.dataTransfer.files]); }}>
      <header className="flex shrink-0 items-center gap-1 border-b border-border bg-surface px-2 py-1.5">
        <button type="button" className={`${tugma} md:hidden`} aria-label={t('Orqaga')} onClick={orqaga}><ArrowLeft size={21} /></button>
        <button type="button" disabled={!guruh || !info} onClick={() => setOyna('azolar')} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1 py-0.5 text-left enabled:hover:bg-surface-2">
          <Avatar nom={nom} guruh={guruh} id={hamroh ?? id} />
          <span className="min-w-0"><span className="block truncate text-[15px] font-semibold">{nom}</span>
            <span className={`block truncate text-xs ${!guruh && faollik?.k === 'aniq' && faollik.onlayn ? 'text-[var(--accent-text)]' : 'text-text-dim'}`}>{guruh ? (info ? t('{n} a’zo', { n: info.azolar.length }) : t('Guruh')) : faollikMatn(faollik)}</span></span>
        </button>
        {kengaytma && <button type="button" className={tugma} aria-label={t('Suhbat ichida qidirish')} onClick={() => setQidiruv(q => (q === null ? '' : null))}><Search size={19} /></button>}
        {boshBandlar.length > 0 && <button type="button" className={tugma} aria-label={t('Suhbat menyusi')} aria-haspopup="menu" onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setBoshMenyu({ x: r.right - 224, y: r.bottom + 4 }); }}><MoreVertical size={19} /></button>}
      </header>
      {qidiruv !== null && <IchkiQidiruv suhbat={id} onBor={setBor} onYop={() => setQidiruv(null)} />}

      <div className="relative min-h-0 flex-1">
        <div ref={quti} onScroll={e => { olcha(); if (tayyor && e.currentTarget.scrollTop < 300) void yuqoriga(); }} className="h-full overflow-y-auto overscroll-contain pb-3 pt-1 [overflow-anchor:none]" data-testid="xabarlar">
          <div ref={ichki} className="mx-auto flex min-h-full max-w-5xl flex-col justify-end" role="log" aria-label={t('Xabarlar')}>
            {!xabarlar && !xato && <div className="m-auto text-sm text-text-dim">{t('Yuklanmoqda…')}</div>}
            {xato && !xabarlar && <div className="m-auto py-4 text-center text-sm text-text-dim">{t('Xabarlarni yuklab bo‘lmadi.')}<button type="button" className="ml-2 font-semibold text-[var(--accent-text)]" onClick={() => void boshidan()}>{t('Qayta urinish')}</button></div>}
            {tayyor && xabarlar?.length === 0 && kutilayotgan.length === 0 && <div className="m-auto rounded-xl bg-surface px-4 py-3 text-center text-sm text-text-dim">{t('Birinchi xabarni yozing.')}</div>}
            {kunlar.map(kun => (
              <div key={kun[0].x.seq}>
                <div className="sticky top-1 z-[1] my-2 flex justify-center"><span className="rounded-full border border-border bg-surface px-3 py-0.5 text-xs font-medium text-text-dim">{kunSarlavha(kun[0].x.vaqt)}</span></div>
                {kun.map(({ x, j }) => {
                  const asl = x.javob_seq != null ? bySeq.get(x.javob_seq) : undefined;
                  return (
                    <Fragment key={x.seq}>
                      {x.seq === bolinmaSeq && <div data-bolinma="" className="my-2 bg-[var(--accent-soft)] py-1 text-center text-xs font-semibold text-[var(--accent-text)]">{t('Yangi xabarlar')}</div>}
                      <XabarBalon x={x} men={men} guruh={guruh} bosh={j.bosh || x.seq === bolinmaSeq} oxir={j.oxir} oqilgan={x.seq <= oqilganSeq} belgilangan={belgilangan === x.seq}
                        muallif={ism(x.muallif)} forwardNom={x.forward && !x.ochirildi ? ism(x.forward.muallif) : null} aslNom={asl && ism(asl.muallif)} aslMatn={asl && xabarQisqa(asl)} menUsername={men != null ? profillar[String(men)]?.username : null}
                        ism={ism} onMenyu={menyuOch} onJavob={javobBer} onBor={setBor} onReaksiya={kengaytma && !bot ? reaksiya : undefined} onRasm={setRasm} />
                      {!x.ochirildi && !x.forward && jarvisChaqirildi(x.matn ?? '') && <JarvisJavobOrni js={js} men={men} suhbat={id} klientId={x.klient_id} matn={x.matn} asl={asl} meniki={x.muallif === men} />}
                    </Fragment>
                  );
                })}
              </div>
            ))}
            {kutilayotgan.map(k => <Fragment key={k.klient_id}><NavbatBalon k={k} foiz={navbat.foiz[k.klient_id]} eskiz={navbat.rasm(k.klient_id)} onQayta={() => navbat.qayta(k)} onOlib={() => navbat.olib(k.klient_id)} />
              {jarvisChaqirildi(k.matn) && <JarvisJavobOrni js={js} men={men} suhbat={id} klientId={k.klient_id} matn={k.matn} asl={k.javob_seq != null ? bySeq.get(k.javob_seq) : null} meniki />}</Fragment>)}
          </div>
        </div>
        {!pastdami && (
          <button type="button" onClick={oxiriga} aria-label={element.oqilmagan > 0 ? t('Oxirgi xabarga, {n} ta yangi', { n: element.oqilmagan }) : t('Oxirgi xabarga')} data-testid="oxiriga"
            className="absolute bottom-3 right-3 z-[2] flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-text-dim shadow-lg"><ChevronDown size={22} />
            {element.oqilmagan > 0 && <span className="absolute -top-2 min-w-5 rounded-full bg-accent px-1.5 text-center text-xs font-semibold leading-5 text-[var(--on-accent)]">{element.oqilmagan}</span>}</button>
        )}
      </div>

      {bot ? <p role="note" data-testid="bot-yozilmaydi" className="shrink-0 border-t border-border bg-surface px-4 py-3 text-center text-sm text-text-dim">{t('Bu xizmat boti: u faqat xabar yuboradi, bu yerga javob yozilmaydi.')}</p> : <Yozish qoralama={qoralama} onQoralama={onQoralama} javob={javob} tahrir={tahrir} javobNom={javob ? ism(javob.muallif) : ''} onBekor={() => { setJavob(null); setTahrir(null); }}
        azolar={azolar} jarvis={(onSavol, onYop) => <JarvisPaneli js={js} men={men} suhbat={id} javob={javob} onSavol={onSavol} onYop={onYop} />} onYubor={yubor} onTahrirla={tahrirla} onOxirgisi={() => { const x = kengaytma ? xabarlar?.findLast(z => z.muallif === men) : undefined; if (x && tahrirMumkin(x, men)) setTahrir(x); }}
        onFayl={kengaytma ? setFayllar : undefined} onHujjat={kengaytma ? () => setOyna('hujjat') : undefined} />}

      {tashlash && <div className="pointer-events-none absolute inset-2 z-10 flex items-center justify-center rounded-2xl border-2 border-dashed border-accent bg-surface/90 text-lg font-semibold text-[var(--accent-text)]">{t('Faylni shu yerga tashlang')}</div>}
      {menyu && <Menyu joy={menyu.joy} bandlar={xabarBandlari(menyu.x)} onYop={() => setMenyu(null)} tepa={kengaytma && !bot && (
        <div className="mb-1 flex justify-between gap-1 border-b border-border px-3 pb-2 pt-1">{REAKSIYALAR.map(e => (
          <button key={e} type="button" aria-label={t('Reaksiya: {e}', { e })} className={`flex h-10 w-10 items-center justify-center rounded-full text-xl hover:bg-surface-2 ${menyu.x.reaksiyalar?.some(r => r.e === e && men !== null && r.u.includes(men)) ? 'bg-[var(--accent-soft)]' : ''}`} onClick={() => { const { x } = menyu; setMenyu(null); reaksiya(x, e); }}>{e}</button>))}</div>)} />}
      {boshMenyu && <Menyu joy={boshMenyu} bandlar={boshBandlar} onYop={() => setBoshMenyu(null)} />}
      {ochir && <Oyna nom={t('Xabarni o‘chirasizmi?')} onYop={() => setOchir(null)}><p className="px-4 text-sm text-text-dim">{t('Xabar hammada o‘chadi, qaytarib bo‘lmaydi. O‘rnida «Xabar o‘chirildi» yozuvi qoladi.')}</p>
        <div className="flex justify-end gap-2 p-4"><button type="button" className="rounded-xl px-4 py-2.5 text-sm hover:bg-surface-2" onClick={() => setOchir(null)}>{t('Bekor qilish')}</button>
          <button type="button" autoFocus className="rounded-xl border border-danger px-4 py-2.5 text-sm font-semibold text-danger" onClick={() => { const x = ochir; setOchir(null); void suhbatApi.ochir(id, x.seq).then(ozgardi); }}>{t('O‘chirish')}</button></div></Oyna>}
      {fayllar && <FaylOynasi fayllar={fayllar} onYop={() => setFayllar(null)} onYubor={faylYubor} />}
      {oyna === 'hujjat' && <HujjatOynasi kompaniyaId={element.kompaniya_id} onYop={() => setOyna(null)} onTanla={karta => { setOyna(null); navbat.yubor({ klient_id: crypto.randomUUID(), suhbat: id, matn: '', javob_seq: javob?.seq ?? null, vaqt: Date.now(), karta }); setJavob(null); }} />}
      {uzat && <UzatishOynasi h={h} onYop={() => setUzat(null)} onTanla={s => void uzatish(s)} />}
      {rasm && <RasmOynasi x={rasm} muallif={ism(rasm.muallif)} onYop={() => setRasm(null)} />}
      {oyna === 'azolar' && info && <AzolarOynasi info={info} profillar={profillar} men={men} onYop={() => setOyna(null)} />}
      {oyna === 'havola' && <HavolaOynasi suhbat={id} onYop={() => setOyna(null)} />}
    </div>
  );
}

/** Suhbat ichida qidiruv: eng yangi natijaga o'zi o'tadi, ↑ eskirog'iga, ↓ yangirog'iga. */
function IchkiQidiruv({ suhbat, onBor, onYop }: { suhbat: string; onBor(seq: number): void; onYop(): void }) {
  const [soz, setSoz] = useState(''); const [r, setR] = useState<{ x: Xabar[]; yana: boolean; i: number } | null>(null); const [holat, setHolat] = useState('');
  const q = soz.trim();
  useEffect(() => {
    setR(null); setHolat('');
    if (q.length < 2) return;
    let faol = true;
    const i = setTimeout(() => { void suhbatApi.xabarQidir(q, suhbat).then(j => {
      if (!faol) return;
      if (!j.ok || !Array.isArray(j.xabarlar)) { setHolat(xatoMatn(j.ok ? 'ICHKI_XATO' : j.code)); return; }
      const x = [...j.xabarlar].sort((a, b) => b.seq - a.seq);
      setR({ x, yana: !!j.yana, i: 0 }); if (x[0]) onBor(x[0].seq); else setHolat(t('Topilmadi'));
    }); }, 300);
    return () => { faol = false; clearTimeout(i); };
  }, [q, suhbat, onBor]);
  const yur = async (d: 1 | -1) => {
    if (!r) return;
    let { x, yana } = r; const i = r.i + d;
    if (i < 0) return;
    if (i >= x.length) {
      if (!yana) return;
      const j = await suhbatApi.xabarQidir(q, suhbat, x[x.length - 1].seq); if (!j.ok || !Array.isArray(j.xabarlar)) return;
      x = [...x, ...[...j.xabarlar].sort((a, b) => b.seq - a.seq)]; yana = !!j.yana;
    }
    if (!x[i]) { setR({ x, yana: false, i: r.i }); return; }
    setR({ x, yana, i }); onBor(x[i].seq);
  };
  const tugma = 'rounded-full p-2 text-text-dim enabled:hover:bg-surface-2 disabled:opacity-40';
  return (
    <div className="flex shrink-0 items-center gap-1 border-b border-border bg-surface px-3 py-1.5" role="search">
      <Search size={17} className="text-text-dim" />
      <input autoFocus value={soz} onChange={e => setSoz(e.target.value)} placeholder={t('Shu suhbatda qidirish')} aria-label={t('Shu suhbatda qidirish')} data-testid="ichki-qidiruv" className="min-w-0 flex-1 !border-0 !bg-transparent px-2 py-2 !shadow-none text-[15px] text-text outline-none placeholder:text-text-dim"
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void yur(e.shiftKey ? -1 : 1); } }} />
      <span className="shrink-0 text-xs text-text-dim" aria-live="polite">{holat || (r?.x.length ? `${r.i + 1} / ${r.x.length}${r.yana ? '+' : ''}` : '')}</span>
      <button type="button" className={tugma} disabled={!r || (r.i >= r.x.length - 1 && !r.yana)} aria-label={t('Oldingi natija')} onClick={() => void yur(1)}><ChevronUp size={19} /></button>
      <button type="button" className={tugma} disabled={!r || r.i === 0} aria-label={t('Keyingi natija')} onClick={() => void yur(-1)}><ChevronDown size={19} /></button>
      <button type="button" className={tugma} aria-label={t('Yopish')} onClick={onYop}><X size={19} /></button>
    </div>
  );
}
