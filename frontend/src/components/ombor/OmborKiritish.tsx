import { useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, LoaderCircle, Mic, Square, X } from 'lucide-react';
import { t, raqamFormatla } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { yangiOperationId } from '../../api/supabase';
import {
  omborJoriyNarx, omborTahlilMatn, omborTahlilOvoz, omborTaklif, omborTasdiq, omborYoz,
  type OmborBuyruqNatija, type YozInput, type OmborJoriyNarx, type OmborKontragentTaklif, type OmborNomzod, type OmborTaklif, type OmborTanlov,
} from '../../api/t2-ombor';
import { omborXatoMatni } from './ombor-xato';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { narxBilanga, narxSizga } from '../../lib/ombor-moslash/narx';
import { summadanNarx } from '../../lib/taminot-nazorat/narx-kiritish';
import { joriyNarxQatori, ndsYorliq, type Nds } from './prixod-narx';
import { birlikKanonik, matnAjrat } from '../../lib/ombor-moslash/matn-ajrat';
import { HujjatdanToldirish } from './HujjatdanToldirish';
import { OmborOgohlar, useOmborOgohlar } from './OmborOgohlar';
import { OmborHujjatTugma } from './OmborHujjatTugma';
import { KirimStornoOyna, type StornoQator } from './KirimStorno';
import { BerishMalumot, imzoSaqla } from './BerishMalumot';
import { ImzoTaxtasi, type ImzoRef } from '../../admin/yuk-tashish/ImzoTaxtasi';
import { chiqimModeli, m4Modeli, type OmborHarakatYozuvi } from '../../lib/ombor-hujjat/model';
import { useT2ObyektlarRoyxati } from '../../api/t2-obyektlar-kesh';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';

/**
 * Omborchi YAGONA kiritish paneli: Kirim/Chiqim tugmasi + bitta kiritish qatori (matn yoki ovoz) + aqlli takliflar + bir bosishlik tasdiq kartasi.
 * Takliflar shu omborning o'z tarixidan (server: /api/ombor-buyruq taklif) — material, birlik, odatiy miqdor, narx (QQS siz/bilan), yetkazuvchi.
 * Yetkazuvchi tanlansa — uning odatiy materiallari. Tasdiq kartasida hammasi to'ldirilgan, tahrirlash mumkin; bitta «Saqlash».
 * Gap bilan buyruq («sement 10 tonna keldi») va savol («o'tgan oy sement qancha keldi») ham shu qatordan — server tushunadi.
 */
const n = (v: number | null | undefined) => (v == null ? '—' : raqamFormatla(Number(v), { maximumFractionDigits: 4 }));
const pul = (v: number | null | undefined) => (v == null ? '—' : raqamFormatla(Number(v), { maximumFractionDigits: 2 }));
const bugun = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
const inp = 'h-[48px] w-full rounded-md border border-[var(--border-strong)] bg-bg px-3 text-[14px] text-text';
type Tur = 'prixod' | 'chiqim';
/** Gapda yo'nalish so'zi bor - ekrandagi tugma yuborilmaydi (aytilgan so'z ustun). */
const YONALISH_SOZI = /keld|oldik|kirim|qabul|chiq|berd|beril|ketdi|sarf|приш|приход|получ|завез|расход|выда|списа/i;
/** Server ishlamay qolgan javob (BFF: SERVER_XATO 502 yoki boshqa 5xx) — yozuv taqdiri noma'lum, qayta yuborish xavfsiz (operation_id). */
const serverJavobBermadi = (code?: string) => code === 'SERVER_XATO' || /^HTTP_5/.test(code ?? '');
type Rejim = 'bilan' | 'siz';
const rejimKalit = (k: number, s: number) => `ombor-narx-rejim:${k}:${s}`;
const rejimOl = (k: number, s: number): Rejim => { try { return localStorage.getItem(rejimKalit(k, s)) === 'siz' ? 'siz' : 'bilan'; } catch { return 'bilan'; } };
const rejimSaqla = (k: number, s: number, r: Rejim) => { try { localStorage.setItem(rejimKalit(k, s), r); } catch { /* xotirasiz ham ishlaydi */ } };
/** F2: `nds` — narxning QQS holati (sukut «noma'lum», taxmin qilinmaydi); `narxSiz` — «QQS bilan» da foydalanuvchi bergan QQS siz qiymat (majburiy). */
type Karta = { nomi: string; birligi: string; miqdor: string; narx: string; narxSiz: string; narxSizHisoblangan?: boolean; nds: Nds; kontragent: string; sana: string; yangi: boolean; qoldiq: number | null; op: string; narxSoraldi?: boolean;
  /** Chiqim: material qaysi obyektga berilyapti (tanlansa — obyekt qoldig'iga ko'chiriladi). */ obyektId?: number | null;
  /** Kirim: materialni shu obyekt buyurtmachisi bergan (davalcheskiy). Narx so'ralmaydi va yozilmaydi. */ egasiObyekt?: number | null;
  /** Qator summasi (narx = summa / miqdor); hujjat raqami va sanasi (ixtiyoriy). */ jami?: string; hujjat?: string; hujjatSana?: string };
const raqam = (v: string | undefined) => Number((v ?? '').replace(',', '.').replace(/\s/g, ''));

export function OmborKiritish({ kompaniyaId, skladId, onYozildi, kirimSorovi = 0 }: { kompaniyaId: number; skladId: number; onYozildi: () => void;
  /** «KELDI — omborga kirim» har bosilganda oshadi: Kirim tanlanadi, qator ko'rinadigan joyga suriladi va fokus oladi. */ kirimSorovi?: number }) {
  const [tur, setTur] = useState<Tur>('prixod');
  const [matn, setMatn] = useState(''); const [ochiq, setOchiq] = useState(false);
  const [takliflar, setTakliflar] = useState<OmborTaklif[]>([]); const [kontragentlar, setKontragentlar] = useState<OmborKontragentTaklif[]>([]); const [qqs, setQqs] = useState(12);
  const [rejim, setRejim] = useState<Rejim>(() => rejimOl(kompaniyaId, skladId));
  const rejimTanla = (r: Rejim) => { setRejim(r); rejimSaqla(kompaniyaId, skladId, r); };
  const [yetkazuvchi, setYetkazuvchi] = useState<string | null>(null);
  const [karta, setKarta] = useState<Karta | null>(null);
  const [natija, setNatija] = useState<OmborBuyruqNatija | null>(null);
  const [band, setBand] = useState(false); const [xato, setXato] = useState<string | null>(null); const [yozilmoqda, setYozilmoqda] = useState(false);
  const { obyektlar } = useT2ObyektlarRoyxati(kompaniyaId);
  const rec = useRef<MediaRecorder | null>(null); const bo_laklar = useRef<Blob[]>([]); const avlod = useRef(0); const miqdorRef = useRef<HTMLInputElement>(null); const matnRef = useRef<HTMLInputElement>(null);

  // Takliflar: fokusda yoki yozilganda; kartada kerak emas.
  useEffect(() => {
    if (karta || natija || !(ochiq || matn || yetkazuvchi)) return;
    const g = ++avlod.current;
    const id = setTimeout(() => {
      void omborTaklif(kompaniyaId, skladId, matnAjrat(matn).nomi || matn.trim(), tur, yetkazuvchi ?? undefined, 6).then((r) => {
        if (g !== avlod.current || !r.ok) return;
        setTakliflar(r.takliflar); setKontragentlar(r.kontragentlar); setQqs(r.qqs_foiz);
      });
    }, matn.trim() ? 200 : 0);
    return () => clearTimeout(id);
  }, [matn, ochiq, tur, yetkazuvchi, karta, natija, kompaniyaId, skladId]);

  const [songgi, setSonggi] = useState<{ tur: Tur; obyektId: number | null; yozuv: OmborHarakatYozuvi } | null>(null);
  const [storno, setStorno] = useState<StornoQator | null>(null);
  const [berishIsh, setBerishIsh] = useState('');
  const imzo = useRef<ImzoRef>(null);
  const tozala = () => { setBerishIsh(''); tanlovlar.current = {}; setMatn(''); setKarta(null); setNatija(null); setYetkazuvchi(null); setTakliflar([]); setKontragentlar([]); setXato(null); };
  const turTanla = (x: Tur) => { setTur(x); tozala(); setOchiq(true); };

  useEffect(() => {
    if (!kirimSorovi) return;
    turTanla('prixod');
    const id = setTimeout(() => { matnRef.current?.scrollIntoView?.({ block: 'center' }); matnRef.current?.focus(); }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kirimSorovi]);

  /** Yozilgan gapdan ajratilgan nom/miqdor/birlik: yozilgan miqdor odatiydan ustun; birlik bir xil bo'lsa material yozuvi saqlanadi. */
  const bolak = matnAjrat(matn);
  const yangiNom = bolak.nomi || matn.trim();
  const tanla = (e: OmborTaklif) => {
    const birligi = !bolak.birligi || birlikKanonik(e.birligi) === bolak.birligi ? e.birligi : bolak.birligi;
    setKarta({ nomi: e.nomi, birligi, miqdor: bolak.miqdor || (e.miqdor_median != null ? String(e.miqdor_median) : ''),
      // Narx OLDINDAN TO'LDIRILMAYDI: eski narx yangi «haqiqiy xarid» kuzatuvi bo'lib yozilib ketmasin.
      narx: '', narxSiz: '', nds: 'nomalum', kontragent: yetkazuvchi ?? e.kontragent ?? '', sana: bugun(), yangi: false, qoldiq: e.qoldiq ?? null, op: yangiOperationId() });
    setTakliflar([]); setKontragentlar([]); setOchiq(false);
    setTimeout(() => miqdorRef.current?.focus(), 0);
  };
  const yangiMaterial = () => {
    if (!matn.trim()) return;
    setKarta({ nomi: yangiNom, birligi: bolak.birligi, miqdor: bolak.miqdor, narx: '', narxSiz: '', nds: 'nomalum', kontragent: yetkazuvchi ?? '', sana: bugun(), yangi: true, qoldiq: null, op: yangiOperationId() });
    setTakliflar([]); setKontragentlar([]); setOchiq(false);
    setTimeout(() => miqdorRef.current?.focus(), 0);
  };

  /** «10 qop sement» — AI siz: mavjud materialga moslab (nomdagi hamma so'z mos) tasdiq kartasi ochiladi; mos yo'q — kirimda yangi material. */
  const mahalliyOch = async () => {
    const r = await omborTaklif(kompaniyaId, skladId, bolak.nomi, tur, yetkazuvchi ?? undefined, 6);
    const sozlar = bolak.nomi.toLowerCase().split(/\s+/).filter(Boolean);
    const mos = r.ok && sozlar.length ? r.takliflar.find((x) => sozlar.every((s) => x.nomi.toLowerCase().includes(s))) : undefined;
    if (mos) tanla(mos); else if (tur === 'prixod') yangiMaterial(); else void yubor();
  };

  /** Summa yozilgan bo'lsa birlik narxi undan hisoblanadi (hisob-yadro bol2); miqdor o'zgarsa qayta. QQS siz qiymat eskirib qolmasin - tozalanadi. */
  const summaBilan = (k: Karta): Karta => { if (!k.jami) return k; const x = summadanNarx(raqam(k.jami), raqam(k.miqdor)); return { ...k, narx: x == null ? '' : String(x), narxSiz: '', narxSizHisoblangan: false }; };

  const yozilyapti = useRef(false);
  const saqla = async (narxsizDavom = false) => {
    if (!karta) return; setXato(null);
    const tosiq = ogoh.ogohlar.find((o) => o.tosadi);
    if (tosiq) { setXato(tosiq.matn); return; }
    const egasi = tur === 'prixod' ? karta.egasiObyekt ?? null : null;
    const m = karta.miqdor.replace(',', '.').trim(); const narx = egasi ? '' : karta.narx.replace(',', '.').replace(/\s/g, '').trim();
    if (!karta.nomi.trim() || !karta.birligi.trim() || !(Number(m) > 0)) { setXato(t('Material, birlik va miqdorni kiriting.')); return; }
    if (narx && !(Number(narx) > 0)) { setXato(t('Narx noto‘g‘ri.')); return; }
    // QQS bilan: QQS siz qiymat MAJBURIY (hech kim QQS ni jimgina hisoblamaydi); «Hisoblash» tugmasi uni ko'rinadigan qilib to'ldiradi.
    const siz = karta.narxSiz.replace(',', '.').replace(/\s/g, '').trim();
    if (tur === 'prixod' && narx && karta.nds === 'nds_bilan') {
      if (!(Number(siz) > 0)) { setXato(t('QQS siz narxni kiriting (yoki «Hisoblash» ni bosing).')); return; }
      if (Number(siz) > Number(narx)) { setXato(t('QQS siz narx QQS bilan narxdan katta bo‘la olmaydi.')); return; }
    }
    // Narx ixtiyoriy: yozilmagan va tarixda ham yo'q bo'lsa — bir marta yumshoq so'raladi; «O'tkazib yuborish» yoki ikkinchi «Saqlash» baribir saqlaydi.
    if (tur === 'prixod' && !egasi && !narx && !karta.narxSoraldi && !narxsizDavom) { setKarta({ ...karta, narxSoraldi: true }); return; }
    const sf = karta.hujjat?.trim() ? [karta.hujjat.trim(), karta.hujjatSana].filter(Boolean).join(' / ') : '';
    if (yozilyapti.current) return;
    yozilyapti.current = true;
    setBand(true);
    const yuk: YozInput = { operatsiya: tur, ...(egasi ? { egasi_obyekt_id: egasi } : {}), nomi: karta.nomi.trim(), birligi: karta.birligi.trim(), miqdor: m, ...(tur === 'prixod' && narx ? (karta.nds === 'nds_bilan' ? { narx: siz, narx_xom: narx, nds_holati: 'nds_bilan' as const, ...(karta.narxSizHisoblangan ? { narx_hisoblangan: true } : {}) } : { narx, nds_holati: karta.nds }) : {}), sana: karta.sana, kontragent: karta.kontragent.trim() || undefined, ...(tur === 'prixod' && sf ? { sf } : {}), ...(tur === 'chiqim' && karta.obyektId ? { obyekt_id: karta.obyektId, ...(berishIsh ? { izoh: berishIsh } : {}) } : {}), operation_id: karta.op };
    let r = await omborYoz(kompaniyaId, skladId, yuk);
    // Server birinchi urinishda javob bermasligi mumkin: AYNAN shu operation_id bilan bir marta qayta yuboriladi (takror yozilmaydi).
    if (!r.ok && serverJavobBermadi(r.code)) r = await omborYoz(kompaniyaId, skladId, yuk);
    yozilyapti.current = false;
    setBand(false);
    if (!r.ok) { setXato(serverJavobBermadi(r.code) ? t('Server javob bermadi, yozuv tasdiqlanmadi. «Saqlash» ni qayta bosing: yozuv ikki marta tushmaydi.') : omborXatoMatni(r.code)); return; }
    // Server yangilanmagan bo'lsa obyekt tanlangani bilan faqat ombor chiqimi yoziladi — buni aytamiz.
    const obyektga = yuk.operatsiya === 'chiqim' && !!yuk.obyekt_id;
    if (obyektga && !r.kochirildi && !r.takror) toast(t('Faqat ombordan chiqim yozildi: server hali yangilanmagan, obyekt qoldig‘iga qo‘shilmadi.'), 'warn');
    else toast(`${tur === 'prixod' ? t('Kirim yozildi') : obyektga ? t('Obyektga berildi') : t('Chiqim yozildi')}: ${karta.nomi.trim()} ${n(Number(m))} ${karta.birligi}`, 'ok');
    const harakatId = Number((r as { harakat_id?: unknown }).harakat_id);
    if (harakatId > 0) {
      const obyektId = tur === 'chiqim' ? karta.obyektId ?? null : null;
      const blob = tur === 'chiqim' ? await imzo.current?.blob() : null;
      if (blob && !(await imzoSaqla(blob, { kompaniyaId, obyektId, harakatId }))) toast(t('Material berildi, lekin imzo saqlanmadi.'), 'warn');
      setSonggi({ tur, obyektId, yozuv: { id: harakatId, sana: karta.sana, nomi: karta.nomi.trim(), birligi: karta.birligi.trim(), obyomi: Number(m),
        postavshik: tur === 'prixod' ? karta.kontragent.trim() || null : null, qabul_qiluvchi: tur === 'chiqim' ? karta.kontragent.trim() || null : null,
        qabul_turi: null, izoh: yuk.izoh ?? null, narx: yuk.narx ? Number(yuk.narx) : null } });
    }
    tozala(); onYozildi();
  };

  const tahlilNatija = (r: Awaited<ReturnType<typeof omborTahlilMatn>>) => {
    setBand(false);
    if (!r.ok) { setNatija(null); setXato(omborXatoMatni(r.code, r.xabar) + (r.code === 'TOKEN_YETMAYDI' || r.code === 'BYUDJET_TUGADI' ? ' ' + t('AI shart emas: masalan «10 qop sement» deb yozib Enter bosing yoki ro‘yxatdan tanlang.') : '')); return; }
    setNatija(r); if (r.matn) setMatn(r.matn);
  };
  // Ketma-ket savollar (material -> yetkazuvchi -> obyekt): oldingi tanlovlar saqlanadi, aks holda savol qayta chiqadi. Matn o'zgarsa yoki bekor qilinsa tozalanadi.
  const tanlovlar = useRef<OmborTanlov>({});
  const yubor = async (tanlov?: OmborTanlov, rejimTanlov?: Rejim) => {
    if (!matn.trim()) return; setXato(null); setBand(true); setOchiq(false);
    if (tanlov) tanlovlar.current = { ...tanlovlar.current, ...tanlov };
    const jamiTanlov = Object.keys(tanlovlar.current).length ? tanlovlar.current : undefined;
    tahlilNatija(await omborTahlilMatn(kompaniyaId, skladId, matn.trim(), jamiTanlov, rejimTanlov ?? rejimOl(kompaniyaId, skladId), ...(YONALISH_SOZI.test(matn) || jamiTanlov?.amal ? [] : [tur] as const)));
  };
  const yozishBosh = async () => {
    setXato(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream); bo_laklar.current = [];
      mr.ondataavailable = (e) => { if (e.data.size) bo_laklar.current.push(e.data); };
      mr.onstop = () => {
        stream.getTracks().forEach((x) => x.stop()); setYozilmoqda(false); setBand(true);
        void omborTahlilOvoz(kompaniyaId, skladId, new Blob(bo_laklar.current, { type: mr.mimeType || 'audio/webm' }), 'auto', tur).then(tahlilNatija);
      };
      rec.current = mr; mr.start(); setYozilmoqda(true);
    } catch { setXato(t('Mikrofonga ruxsat berilmadi.')); }
  };
  const yozishTugat = () => rec.current?.state === 'recording' && rec.current.stop();
  const tasdiqla = async () => {
    if (!natija?.token) return; setBand(true);
    const r = await omborTasdiq(kompaniyaId, skladId, natija.token); setBand(false);
    if (!r.ok) { setXato(omborXatoMatni(r.code)); return; }
    toast(r.takror ? t('Bu amal allaqachon yozilgan.') : t('Yozildi'), 'ok'); tozala(); onYozildi();
  };
  const kirimMi = tur === 'prixod'; const narxKerak = kirimMi && !karta?.egasiObyekt;
  const narxN = karta ? Number(karta.narx.replace(',', '.').replace(/\s/g, '')) : NaN;
  const sizN = karta ? Number(karta.narxSiz.replace(',', '.').replace(/\s/g, '')) : NaN;
  const sizKiriting = t('QQS siz narxni kiriting.');
  const miqdorN = karta ? Number(karta.miqdor.replace(',', '.')) : NaN;
  // «Hisoblash» (foydalanuvchi bosganda, ko'rinadigan): QQS bilan narx -> QQS siz, yagona stavka (hisob-yadro); natija tahrirlanadi.
  const qqsSizHisobla = () => { if (karta && narxN > 0) { const v = narxSizga(narxN, 'bilan', qqs); if (v != null) setKarta({ ...karta, narxSiz: String(v), narxSizHisoblangan: true }); } };
  // Oxirgi ma'lum narx (t2_narx_joriy_v1): material + birlik ma'lum bo'lganda, faqat kirimda.
  const [joriy, setJoriy] = useState<OmborJoriyNarx | null>(null);
  const jNomi = karta?.nomi.trim() ?? ''; const jBirlik = karta?.birligi.trim() ?? '';
  useEffect(() => {
    setJoriy(null);
    if (tur !== 'prixod' || !jNomi || !jBirlik) return;
    let tirik = true;
    const id = setTimeout(() => { void omborJoriyNarx(kompaniyaId, skladId, jNomi, jBirlik).then((r) => { if (tirik && r.ok) setJoriy(r); }); }, 250);
    return () => { tirik = false; clearTimeout(id); };
  }, [tur, jNomi, jBirlik, kompaniyaId, skladId]);
  const ogoh = useOmborOgohlar(karta ? {
    kompaniyaId, skladId, tur, nomi: karta.nomi, birligi: karta.birligi, sana: karta.sana,
    miqdor: miqdorN > 0 ? miqdorN : null,
    narx: kirimMi ? (karta.nds === 'nds_siz' && narxN > 0 ? narxN : karta.nds === 'nds_bilan' && sizN > 0 ? sizN : null) : null,
    oxirgiNarx: joriy?.nds_holati === 'nds_siz' ? joriy.narx : null,
    hujjat: karta.hujjat, yetkazuvchi: karta.kontragent,
  } : null);
  const kutilgan = !karta && !natija;
  const panelKo_rinadi = kutilgan && (ochiq || !!matn || !!yetkazuvchi) && (takliflar.length > 0 || kontragentlar.length > 0 || !!matn.trim());

  return <div className="flex flex-col gap-3" aria-label={t('Kiritish')}>
    <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('Amal turi')}>
      <button type="button" aria-pressed={kirimMi} onClick={() => { turTanla('prixod'); matnRef.current?.focus(); }} className={`fz-btn min-h-[52px] justify-center text-[15px] font-semibold ${kirimMi ? 'fz-btn--primary' : ''}`}><ArrowDownToLine size={18} aria-hidden="true" />{t('Kirim')}</button>
      <button type="button" aria-pressed={!kirimMi} onClick={() => { turTanla('chiqim'); matnRef.current?.focus(); }} className={`fz-btn min-h-[52px] justify-center text-[15px] font-semibold ${!kirimMi ? 'fz-btn--primary' : ''}`}><ArrowUpFromLine size={18} aria-hidden="true" />{t('Chiqim')}</button>
    </div>

    {kirimMi && !karta && !natija && <HujjatdanToldirish kompaniyaId={kompaniyaId} skladId={skladId} rejim="kirim" onYozildi={onYozildi} />}

    {songgi && !karta && <div className="flex flex-wrap items-center gap-2 rounded-md border border-border p-2 text-[13px]" data-testid="songgi-yozuv">
      <span className="min-w-0 flex-1 break-words">{songgi.tur === 'prixod' ? t('Kirim yozildi') : t('Chiqim yozildi')}: <b>{songgi.yozuv.nomi}</b> {n(songgi.yozuv.obyomi)} {songgi.yozuv.birligi}</span>
      <OmborHujjatTugma kompaniyaId={kompaniyaId} obyektId={songgi.obyektId} manba={{ jadval: 't2_sklad_harakat', id: songgi.yozuv.id }}
        qur={() => (songgi.tur === 'prixod' ? m4Modeli([songgi.yozuv]) : chiqimModeli('m11', [songgi.yozuv]))} />
      {songgi.tur === 'prixod' && <button type="button" className="fz-btn min-h-[44px]" onClick={() => setStorno({ id: songgi.yozuv.id, nomi: songgi.yozuv.nomi ?? '' })}>{t('Storno')}</button>}
      <button type="button" className="fz-btn min-h-[44px]" aria-label={t('Yopish')} onClick={() => setSonggi(null)}><X size={16} aria-hidden="true" /></button>
    </div>}
    {storno && <KirimStornoOyna kompaniyaId={kompaniyaId} skladId={skladId} qator={storno} onYop={() => setStorno(null)} onTayyor={() => { setSonggi(null); onYozildi(); }} />}

    <div className="relative">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <input ref={matnRef} aria-label={t('Material yoki buyruq')} value={matn} autoComplete="off" inputMode="search" disabled={!!karta}
            placeholder={kirimMi ? t('Nima keldi? Yozing yoki ayting: «sement 10 tonna»') : t('Nima berildi? Yozing yoki ayting: «mix 20 kg Aliga»')}
            onFocus={() => setOchiq(true)} onBlur={() => setTimeout(() => setOchiq(false), 150)}
            onChange={(e) => { setMatn(e.target.value); setNatija(null); setOchiq(true); tanlovlar.current = {}; }}
            onKeyDown={(e) => { if (e.key !== 'Enter') return; e.preventDefault(); if (/(qancha|qoldiq|hisobot|nima)/i.test(matn)) void yubor(); else if (bolak.miqdor && bolak.birligi && !/(^|\s)\d+([.,]\d+)?(\s|$)/.test(bolak.nomi)) void mahalliyOch(); else if (/\d/.test(matn)) void yubor(); else yangiMaterial(); }}
            className={inp} />
          {matn && !karta && <button type="button" aria-label={t('Tozalash')} onClick={tozala} className="absolute right-2 top-3 text-text-mute"><X size={18} aria-hidden="true" /></button>}
        </div>
        <button type="button" aria-label={yozilmoqda ? t('To‘xtatish') : t('Ovoz bilan')} onClick={() => (yozilmoqda ? yozishTugat() : void yozishBosh())} disabled={(band && !yozilmoqda) || !!karta}
          className={`fz-btn min-h-[48px] min-w-[48px] justify-center ${yozilmoqda ? 'fz-btn--primary' : ''}`}>{yozilmoqda ? <Square size={18} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}</button>
        {kutilgan && /\d|qancha|qoldiq|hisobot/i.test(matn) && <button type="button" onClick={() => void yubor()} disabled={band || !matn.trim()} className="fz-btn min-h-[48px] justify-center">{band ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : t('Tushun')}</button>}
      </div>

      {panelKo_rinadi ? <div className="mt-2 rounded-md border border-[var(--border-strong)] bg-bg" role="listbox" aria-label={t('Takliflar')}>
        {yetkazuvchi && <p className="m-0 flex items-center justify-between gap-2 border-b border-border px-3 py-2 text-[13px]"><span>{kirimMi ? t('Yetkazuvchi') : t('Kimga')}: <b>{yetkazuvchi}</b></span>
          <button type="button" className="fz-btn min-h-[36px]" onClick={() => setYetkazuvchi(null)}>{t('Bekor')}</button></p>}
        {takliflar.map((e) => <button key={e.nomi + '|' + e.birligi} type="button" role="option" aria-selected={false} onMouseDown={(ev) => ev.preventDefault()} onClick={() => tanla(e)}
          className="flex min-h-[56px] w-full flex-col items-start justify-center gap-0.5 border-b border-border px-3 py-2 text-left text-[14px] last:border-b-0 hover:bg-bg-alt">
          <span className="flex w-full items-baseline justify-between gap-3"><span className="min-w-0 break-words font-medium">{e.nomi} <span className="fz-chip">{t('omborda oldin yozilgan')}</span></span><span className="shrink-0 text-[12px] text-text-dim">{e.birligi}</span></span>
          <span className="text-[12px] text-text-dim">{[
            e.miqdor_median != null ? `${t('odatda')} ${n(e.miqdor_median)}` : null,
            kirimMi && e.narx_oxirgi != null ? `${t('narx')} ${pul(e.narx_oxirgi)} (${t('QQS bilan')} ${pul(e.narx_oxirgi_qqs)})` : null,
            e.kontragent, !kirimMi && e.qoldiq != null ? `${t('Ostatka')}: ${n(e.qoldiq)}` : null].filter(Boolean).join(' · ')}</span></button>)}
        {!yetkazuvchi && kontragentlar.length > 0 && <div className="flex flex-wrap items-center gap-2 border-t border-border px-3 py-2" aria-label={kirimMi ? t('Yetkazuvchilar') : t('Qabul qiluvchilar')}>
          {kontragentlar.map((k) => <button key={k.nomi} type="button" onMouseDown={(ev) => ev.preventDefault()} onClick={() => { setYetkazuvchi(k.nomi); setMatn(''); }}
            className="fz-btn min-h-[40px]" title={k.materiallar.map((m) => m.nomi).join(', ')}>{k.nomi}</button>)}</div>}
        {matn.trim() && <button type="button" onMouseDown={(ev) => ev.preventDefault()} onClick={yangiMaterial} className="min-h-[48px] w-full px-3 py-2 text-left text-[14px] text-accent hover:bg-bg-alt">+ {t('Yangi material')}: «{yangiNom}»{bolak.miqdor ? ` · ${bolak.miqdor} ${bolak.birligi}` : ''}</button>}
      </div> : null}
    </div>

    {xato && <p role="alert" className="m-0 text-[13px] text-danger">{xato}</p>}
    {natija?.ai_xabar && <p className="m-0 text-[12px] text-warn">{natija.ai_xabar}</p>}

    {karta && <form className="rounded-lg border border-accent p-3" onSubmit={(e) => { e.preventDefault(); void saqla(); }} aria-label={t('Tasdiq kartasi')}>
      <p className="m-0 flex items-start justify-between gap-2 text-[15px] font-semibold"><span>{kirimMi ? t('KIRIM') : karta.obyektId ? t('OBYEKTGA BERISH') : t('CHIQIM')}: {karta.nomi}</span>
        <button type="button" aria-label={t('Bekor')} className="fz-btn min-h-[40px]" onClick={tozala}><X size={16} aria-hidden="true" /></button></p>
      {karta.qoldiq != null && !kirimMi && <p className="m-0 mt-1 text-[12px] text-text-dim">{t('Ostatka')}: {n(karta.qoldiq)} {karta.birligi}</p>}
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <input ref={miqdorRef} aria-label={t('Miqdor')} placeholder={t('Miqdor')} inputMode="decimal" value={karta.miqdor} onChange={(e) => setKarta(summaBilan({ ...karta, miqdor: e.target.value }))} className={inp} />
        <input aria-label={t('Birlik')} placeholder={t('Birlik')} value={karta.birligi} onChange={(e) => setKarta({ ...karta, birligi: e.target.value })} className={inp} />
        {narxKerak && <MoneyInput aria-label={t('Narx (ixtiyoriy)')} placeholder={karta.nds === 'nds_bilan' ? t('Narx (ixtiyoriy, QQS bilan)') : karta.nds === 'nds_siz' ? t('Narx (ixtiyoriy, QQS siz)') : t('Narx (ixtiyoriy, QQS holati noma‘lum)')} inputMode="decimal" value={karta.narx} onValueChange={(v) => setKarta({ ...karta, narx: v, jami: '' })} className={inp} />}
        <input aria-label={kirimMi ? t('Yetkazuvchi') : t('Kimga (prorab / brigada)')} placeholder={kirimMi ? t('Yetkazuvchi') : t('Kimga (prorab / brigada)')} value={karta.kontragent} onChange={(e) => setKarta({ ...karta, kontragent: e.target.value })} className={inp} />
      </div>
      {!kirimMi && obyektlar.length > 0 && <label className="mt-2 block text-[12px] text-text-dim">{t('Obyektga berish')}
        <select value={karta.obyektId ?? ''} onChange={(e) => setKarta({ ...karta, obyektId: e.target.value ? Number(e.target.value) : null })} className={inp}>
          <option value="">{t('Obyektsiz — faqat ombordan chiqim')}</option>
          <ObyektOptionlari obyektlar={obyektlar} />
        </select></label>}
      {kirimMi && obyektlar.length > 0 && <label className="mt-2 block text-[12px] text-text-dim">{t('Buyurtmachi bergan materialmi (davalcheskiy)?')}
        <select value={karta.egasiObyekt ?? ''} onChange={(e) => setKarta({ ...karta, egasiObyekt: e.target.value ? Number(e.target.value) : null, narxSoraldi: false })} className={inp}>
          <option value="">{t('Yo‘q, o‘zimizniki')}</option>
          <ObyektOptionlari obyektlar={obyektlar} />
        </select>
        {karta.egasiObyekt ? <span role="status" className="mt-1 block">{t('Shu obyekt buyurtmachisi bergan deb yoziladi: narx yozilmaydi, M-29 da alohida ko‘rinadi.')}</span> : null}</label>}
      {kirimMi && <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {narxKerak && <MoneyInput aria-label={t('Yoki jami summa')} placeholder={t('Yoki jami summa')} inputMode="decimal" value={karta.jami ?? ''} onValueChange={(v) => setKarta(v ? summaBilan({ ...karta, jami: v }) : { ...karta, jami: '', narx: '', narxSiz: '' })} className={inp} />}
        <input aria-label={t('Hujjat raqami (ixtiyoriy)')} placeholder={t('Hujjat raqami (ixtiyoriy)')} maxLength={100} value={karta.hujjat ?? ''} onChange={(e) => setKarta({ ...karta, hujjat: e.target.value })} className={inp} />
        {karta.hujjat?.trim() && <label className="col-span-2 text-[12px] text-text-dim sm:col-span-1">{t('Hujjat sanasi (ixtiyoriy)')}<input type="date" max={bugun()} value={karta.hujjatSana ?? ''} onChange={(e) => setKarta({ ...karta, hujjatSana: e.target.value })} className={inp} /></label>}
      </div>}
      {narxKerak && <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-text-dim" role="group" aria-label={t('Narxning QQS holati')}>
        {(['nds_siz', 'nds_bilan', 'nomalum'] as const).map((h) => <button key={h} type="button" aria-pressed={karta.nds === h} className={`fz-btn min-h-[40px] ${karta.nds === h ? 'fz-btn--primary' : ''}`} onClick={() => setKarta({ ...karta, nds: h })}>{ndsYorliq(h)}</button>)}
      </div>}
      {narxKerak && karta.nds === 'nds_bilan' && <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label={t('QQS siz narx')}>
        <MoneyInput aria-label={t('QQS siz narx (majburiy)')} placeholder={t('QQS siz narx (majburiy)')} inputMode="decimal" value={karta.narxSiz} onValueChange={(v) => setKarta({ ...karta, narxSiz: v, narxSizHisoblangan: false })} className={`${inp} sm:w-64`} />
        <button type="button" className="fz-btn min-h-[40px]" disabled={!(narxN > 0)} onClick={qqsSizHisobla}>{t('Hisoblash')} ({qqs}%)</button>
      </div>}
      {narxKerak && narxN > 0 && <p className="m-0 mt-2 text-[12px] text-text-dim">{karta.nds === 'nomalum'
        ? t('QQS holati noma‘lum — narx kuzatuv sifatida yoziladi, QQS siz deb hisoblanmaydi.')
        : karta.nds === 'nds_bilan'
          ? (sizN > 0 ? <>{t('QQS siz')}: <b>{pul(sizN)}</b> · {t('QQS bilan')}: <b>{pul(narxN)}</b>{miqdorN > 0 ? ` · ${t('Jami')} (${t('QQS siz')}): ${pul(sizN * miqdorN)}` : ''}</> : <>{sizKiriting}</>)
          : <>{t('QQS siz')}: <b>{pul(narxN)}</b> · {t('QQS bilan')} ({qqs}%): <b>{pul(narxBilanga(narxN, qqs))}</b>{miqdorN > 0 ? ` · ${t('Jami')} (${t('QQS siz')}): ${pul(narxN * miqdorN)}` : ''}</>}</p>}
      {narxKerak && narxN > 0 && karta.nds === 'nomalum' && <p role="status" className="m-0 mt-1 text-[13px] text-warn">{t('«QQS siz» yoki «QQS bilan» ni tanlang, aks holda bu kirim narxsiz hisoblanadi.')}</p>}
      {narxKerak && joriy && <p className="m-0 mt-2 text-[12px] text-text-dim" data-testid="joriy-narx">{joriyNarxQatori(joriy, karta.birligi, pul)}</p>}
      {narxKerak && karta.narxSoraldi && !karta.narx.trim() && <p role="status" className="m-0 mt-2 flex flex-wrap items-center gap-2 text-[13px] text-warn">{t('Narxi ma’lummi? (o‘tkazib yuborish mumkin)')}
        <button type="button" className="fz-btn min-h-[40px]" disabled={band} onClick={() => void saqla(true)}>{t('O‘tkazib yuborish')}</button></p>}
      {!kirimMi && !!karta.obyektId && <div className="mt-2 flex flex-col gap-2">
        <BerishMalumot kompaniyaId={kompaniyaId} obyektId={karta.obyektId} onBrigada={(b) => { if (b) setKarta((k) => (k ? { ...k, kontragent: b } : k)); }} onIsh={setBerishIsh} />
        <ImzoTaxtasi ref={imzo} yorliq={t('Qabul qiluvchi imzosi (ixtiyoriy)')} />
      </div>}
      <div className="mt-2"><OmborOgohlar kompaniyaId={kompaniyaId} ogohlar={ogoh.ogohlar} tekshirilmadi={ogoh.tekshirilmadi} /></div>
      <input type="date" aria-label={t('Sana')} value={karta.sana} max={bugun()} onChange={(e) => setKarta({ ...karta, sana: e.target.value })} className={`${inp} mt-2 sm:w-48`} />
      <button type="submit" disabled={band || ogoh.tosildi} className="fz-btn fz-btn--primary mt-3 min-h-[52px] w-full justify-center text-[15px] font-semibold">
        {band && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}{t('Saqlash')}</button>
    </form>}

    {natija && <NatijaBlok natija={natija} band={band} onTasdiq={() => void tasdiqla()} onBekor={() => setNatija(null)} onTanlov={(g) => void yubor({ nomi: g.nomi, birligi: g.birligi })} onVariant={(v) => void yubor(v)} onRejim={(r) => { rejimTanla(r); void yubor(undefined, r); }} />}
  </div>;
}

/* ───────────── gap/ovoz buyrug'i natijasi: tasdiq kartasi, ostatka, hisobot ───────────── */
export function NatijaBlok({ natija, band, onTasdiq, onBekor, onTanlov, onVariant, onRejim }: { natija: OmborBuyruqNatija; band: boolean; onTasdiq: () => void; onBekor: () => void; onTanlov: (g: OmborNomzod) => void; onVariant: (v: OmborTanlov) => void; onRejim: (r: Rejim) => void }) {
  const p = natija.preview as Record<string, unknown> | undefined;
  const boshqalar = (natija.nomzodlar ?? []).filter((g) => g.nomi !== p?.nomi).slice(0, 4);
  if (natija.holat === 'tasdiq_kerak' && p) {
    return <div className="rounded-md border border-accent p-3" role="group" aria-label={t('Tasdiqlash kartasi')}>
      <p className="m-0 text-[14px] font-semibold">{p.amal === 'bekor' ? t('Yozuvni BEKOR qilish') : p.amal === 'tuzat' ? t('Yozuvni TUZATISH') : p.tur === 'prixod' ? t('KIRIM') : p.obyekt_id != null ? t('OBYEKTGA BERISH') : t('CHIQIM')}
        {p.harakat_id != null && <> #{String(p.harakat_id)}</>}</p>
      {p.nomi != null && <p className="m-0 mt-1 text-[14px]">{String(p.nomi)} — <b>{n(Number(p.miqdor))} {String(p.birligi)}</b> · {String(p.sana)}</p>}
      {p.tur === 'prixod' && p.narx != null && <p className="m-0 text-[13px] text-text-dim">{t('QQS siz')}: <b>{pul(Number(p.narx))}</b> · {t('QQS bilan')}: <b>{pul(Number(p.narx_bilan))}</b></p>}
      {p.narx_rejim_sorov === true && <p className="m-0 flex flex-wrap items-center gap-2 text-[13px] text-warn" role="status">{t('Narx QQS bilanmi yoki QQS sizmi?')}
        <button type="button" className="fz-btn min-h-[40px]" onClick={() => onRejim('bilan')}>{t('QQS bilan')}</button><button type="button" className="fz-btn min-h-[40px]" onClick={() => onRejim('siz')}>{t('QQS siz')}</button></p>}
      {p.kontragent != null && <p className="m-0 text-[13px] text-text-dim">{String(p.kontragent)}</p>}
      {p.qoldiq_hozir != null && <p className="m-0 text-[13px] text-text-dim">{t('Ostatka')}: {n(Number(p.qoldiq_hozir))} → <b>{n(Number(p.qoldiq_keyin))}</b></p>}
      {p.yangi != null && <p className="m-0 text-[13px] text-text-dim">{t('Yangi qiymat')}: {JSON.stringify(p.yangi)}</p>}
      {((p.ogohlantirish as string[] | undefined) ?? []).map((o) => <p key={o} className="m-0 text-[12px] text-warn">⚠ {o}</p>)}
      {boshqalar.length > 0 && <NomzodRoyxati nomzodlar={boshqalar} sarlavha={t('Boshqa nom kerakmi? Eslatmadan tanlang')} onTanla={onTanlov} />}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" className="fz-btn fz-btn--primary min-h-[48px] justify-center" disabled={band} onClick={onTasdiq}>{t('Tasdiqlash')}</button>
        <button type="button" className="fz-btn min-h-[48px] justify-center" onClick={onBekor}>{t('Bekor')}</button>
      </div></div>;
  }
  if (natija.holat === 'material_topilmadi') return <NomzodRoyxati nomzodlar={natija.nomzodlar ?? []} sarlavha={t('Qaysi material?')} onTanla={onTanlov} />;
  if (natija.holat === 'hisobot' && natija.hisobot) return <HisobotQisqa h={natija.hisobot} />;
  if (natija.holat === 'javob') return <div className="text-[13px]">
    {natija.sana && <p className="m-0 mb-1 text-text-dim">{t('Ostatka')} · {natija.sana}</p>}
    {natija.nomzodlar?.slice(0, 15).map((g) => <p key={g.kalit + g.birligi} className="m-0 flex justify-between gap-3 border-b border-border py-1"><span>{g.nomi}</span><b>{n(g.qoldiq)} {g.birligi}</b></p>)}
    {natija.tarix?.qatorlar?.slice(0, 8).map((x) => <p key={x.id} className="m-0 py-0.5">{x.sana} {x.operatsiya === 'prixod' ? '+' : '−'}{n(x.obyomi)} {x.birligi} #{x.id}</p>)}</div>;
  if (natija.holat === 'yozuv_tanlang') return <div className="text-[13px]"><p className="m-0 mb-1 text-text-dim">{t('Tuzatish uchun aniq yozuvni tanlang — ro‘yxatdan «Tuzatish» tugmasidan foydalaning yoki buyruqqa yozuv raqamini qo‘shing (#123).')}</p>
    {natija.nomzodlar_yozuv?.map((x) => <p key={x.id} className="m-0 py-0.5">#{x.id} {x.sana} {x.nomi} {n(x.obyomi)} {x.birligi}</p>)}</div>;
  // «Tushunmadim» o'rniga: server bitta qisqa savol beradi (+ bosiladigan takliflar: kirim/chiqim, yetkazuvchi, material).
  if (natija.savol && (natija.holat === 'savol' || natija.holat === 'tushunilmadi' || natija.holat === 'toldirish_kerak')) {
    return <div className="rounded-md border border-border p-3 text-[13px]" role="status">
      <p className="m-0 text-text">{natija.savol}</p>
      {(natija.variantlar ?? []).length > 0 && <div className="mt-2 flex flex-wrap gap-2">{(natija.variantlar ?? []).map((v) => <button key={v.yorliq} type="button" className="fz-btn min-h-[40px]" disabled={band} onClick={() => onVariant(v.tanlov)}>{v.yorliq}</button>)}</div>}
    </div>;
  }
  return <p className="m-0 text-[13px] text-warn">{natija.holat === 'qoldiq_yetmaydi' ? `${t('Ostatka yetmaydi')}: ${n(natija.hozirgi_qoldiq)} < ${n(natija.sorlagan)}` : natija.holat === 'toldirish_kerak' ? `${t('Yetarli ma’lumot yo‘q')}: ${(natija.yetishmaydi ?? []).join(', ')}` : t('Tushunmadim yoki ma’lumot yetarli emas. Aniqroq ayting.')}</p>;
}

function NomzodRoyxati({ nomzodlar, sarlavha, onTanla }: { nomzodlar: OmborNomzod[]; sarlavha: string; onTanla: (g: OmborNomzod) => void }) {
  return <div className="mt-3"><p className="m-0 mb-1 text-[13px] text-text-dim">{sarlavha}</p>
    {nomzodlar.map((g) => <button key={g.kalit + g.birligi} type="button" onClick={() => onTanla(g)} className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-md border border-border px-3 py-2 text-left text-[14px]">
      <span>{g.nomi}</span><span className="text-[12px] text-text-dim">{n(g.qoldiq)} {g.birligi}</span></button>)}</div>;
}

/** Savolga javob (hisobot): davr, jami (birlik bo'yicha), summa QQS siz/bilan, oxirgi qatorlar. */
function HisobotQisqa({ h }: { h: NonNullable<OmborBuyruqNatija['hisobot']> }) {
  const j = h.jami;
  return <div className="rounded-md border border-border p-3 text-[13px]" role="group" aria-label={t('Hisobot')}>
    <p className="m-0 font-semibold">{t('Kirim / chiqim')} · {h.davr.dan ?? '…'} — {h.davr.gacha ?? '…'}</p>
    <p className="m-0 mt-1">{t('Kirim')}: <b>{j.kirim_soni}</b> · {j.birliklar.filter((b) => b.kirim > 0).map((b) => `${n(b.kirim)} ${b.birligi}`).join(', ') || '—'}</p>
    {j.kirim_summa > 0 && <p className="m-0 text-text-dim">{t('Summa (QQS siz)')}: {pul(j.kirim_summa)} · {t('QQS bilan')} ({j.qqs_foiz}%): {pul(j.kirim_summa_qqs)}</p>}
    {j.narxsiz_soni > 0 && <p className="m-0 text-warn">{t('Narxi yozilmagan kirim')}: {j.narxsiz_soni}</p>}
    <p className="m-0">{t('Chiqim')}: <b>{j.chiqim_soni}</b> · {j.birliklar.filter((b) => b.chiqim > 0).map((b) => `${n(b.chiqim)} ${b.birligi}`).join(', ') || '—'}</p>
    {h.qatorlar.slice(0, 10).map((x) => <p key={x.id} className="m-0 border-t border-border py-0.5">{x.sana.slice(5)} {x.operatsiya === 'prixod' ? '+' : '−'}{n(x.obyomi)} {x.birligi} {x.nomi}{x.kontragent ? ` · ${x.kontragent}` : ''}</p>)}
    {h.qator_soni > 10 && <p className="m-0 text-text-mute">… {h.qator_soni - 10}</p>}
    {h.qator_soni === 0 && <p className="m-0 text-text-mute">{t('Bu davrda yozuv yo‘q.')}</p>}
  </div>;
}
