/**
 * USTA / BRIGADIR / PROROB «BUGUN» — telefon uchun (≤375 px, katta tugmalar, oddiy o'zbekcha).
 * Obyekt → bugungi ishlar (qoldiq bilan) → bajarilgan hajm (katta +/−, birlik tushuntirilgan) → yuborish.
 * Usta kiritgani QORALAMA bo'lib prorab/PTO tasdig'iga ketadi; fakt.write bor foydalanuvchi esa mavjud fakt yo'liga yozadi.
 * Oflayn: kiritma IndexedDB navbatiga tushadi, internet qaytganda o'z operation_id bilan yuboriladi (takror xavfsiz).
 * Pul YO'Q: faqat hajm, material nomi, izoh va foto.
 */
import { aslFaylSaqla } from '../../api/t2-asl-fayl';
import { kodTeng } from '../../i18n/lotin-kirill';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Camera, ClipboardList, Hammer, Mic, Minus, Plus, Users, WifiOff } from 'lucide-react';
import { useKompaniya } from '../../test02/KompaniyaTanlov';
import { useT2ObyektlarRoyxati, type ObyektNomi } from '../../api/t2-obyektlar-kesh';
import { yangiOperationId } from '../../api/supabase';
import { bugungiIshlarManbasi, type BugunQator } from '../../lib/usta/bugungi-ishlar';
import { bajarildiYuk, type NaryadSatr } from '../../lib/usta/naryad-ish';
import { UstaNaryad } from './UstaNaryad';
import { UstaMeniki } from './UstaMeniki';
import { UstaSoraganlari } from './UstaSoraganlari';
import { ObyektsizUsta } from './ObyektsizUsta';
import { UstaImzo } from './UstaImzo';
import type { MeningYozuvim } from '../../lib/usta/meniki';
import { UstaHajmMaydon } from './UstaHajmMaydon';
import { OvozHajm } from '../../umumiy/ui/OvozHajm';
import { faktTogriYoz, navbatYozuviniYubor, sbUstaQoralamalarOl } from '../../api/t2-usta';
import { hrOyOl, hrXodimlarOl, type HrTabelQator } from '../../api/t2-hr';
import { kunHolati, tabelAsosi, type TabelBelgi, type TabelYuk } from '../../lib/usta/tabel';
import { keshOqi as idbKeshOqi, keshYoz as idbKeshYoz, navbatOmbori, navbatniYubor, ozNavbati, type NavbatOmbor, type NavbatYozuv } from '../../lib/usta/navbat';
import { birlikIzohi, hajmMatni, QADAM } from '../../lib/usta/birlik';
import { fotoSiq, suratYaroqli } from '../../lib/usta/foto-siq';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import { useFaktManba } from './fakt-manba/useFaktManba';
import { ManbaTanlovi, type TanlovQiymati } from './fakt-manba/ManbaTanlovi';
import { manbaTekshir } from '../../lib/fakt-manba/mantiq';
import { GuruhliBandlar } from '../../umumiy/ui/GuruhliTbody';

type Ekran = 'bosh' | 'ishlar' | 'kirit' | 'zayavka' | 'tabel';

type TabelXodim = { kadr_id: number; ism: string; obyektlar: number[]; ozim?: boolean };

const KESH = 'smeta-usta-ishlar-v1';
const mahalliySana = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Ish ro'yxatini oflayn uchun saqlash (faqat hajm/nom — pul yo'q). Xato bo'lsa jim. */
function keshOqi(obyektId: number, tur: string): BugunQator[] | null {
  try { const j = JSON.parse(localStorage.getItem(`${KESH}:${tur}:${obyektId}`) || 'null'); return Array.isArray(j) ? j : null; } catch { return null; }
}
function keshYoz(obyektId: number, tur: string, q: BugunQator[]) { try { localStorage.setItem(`${KESH}:${tur}:${obyektId}`, JSON.stringify(q.slice(0, 300))); } catch { /* kvota */ } }


type OvozTanish = { start(): void; stop(): void; lang: string; interimResults: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };
const ovozBor = () => typeof window !== 'undefined' && !!(Reflect.get(window, 'SpeechRecognition') || Reflect.get(window, 'webkitSpeechRecognition'));

const Katta = ({ className = '', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) =>
  <button type="button" {...p} className={`flex min-h-[56px] w-full items-center justify-center gap-2 rounded-[var(--radius-md)] border border-border bg-surface px-4 text-[17px] font-semibold text-text active:scale-[0.99] disabled:opacity-50 ${className}`} />;

export default function UstaBugun() {
  const { joriy, superadmin, foydalanuvchi } = useKompaniya() as { joriy?: { id: number; nom: string; rol?: string; permissions?: string[] } | null; superadmin?: boolean; foydalanuvchi?: { id: number } | null };
  const menId = foydalanuvchi?.id ?? null;
  const kid = joriy?.id ?? null;
  const ruxsat = useCallback((p: string) => !!superadmin || !!joriy?.permissions?.includes(p), [superadmin, joriy]);
  const faktYoza = ruxsat('fakt.write');
  const tabelYoza = ruxsat('hr.tabel.write');
  const { obyektlar: serverdan, yuklanmoqda: obYuklanmoqda, xato: obXato } = useT2ObyektlarRoyxati(kid);
  /* Internetsiz ochilganda ham obyektlari ko'rinsin (faqat id va nom): «biriktirilmagan» deb aldamaymiz. */
  const [saqlangan, setSaqlangan] = useState<ObyektNomi[] | null>(null);
  useEffect(() => {
    if (kid == null || obYuklanmoqda) return;
    const kalit = `obyektlar:${menId ?? 0}:${kid}`;
    if (!obXato) { setSaqlangan(null); void idbKeshYoz(kalit, serverdan.map((o) => ({ id: o.id, nom: o.nom }))); return; }
    let faol = true;
    void idbKeshOqi<ObyektNomi[]>(kalit).then((k) => { if (faol) setSaqlangan(k ?? []); });
    return () => { faol = false; };
  }, [kid, menId, serverdan, obYuklanmoqda, obXato]);
  const obyektlar: ObyektNomi[] = obXato && saqlangan ? saqlangan : serverdan;

  const [ekran, setEkran] = useState<Ekran>('bosh');
  const [obyektId, setObyektId] = useState<number | null>(null);
  const [onlayn, setOnlayn] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [navbatSoni, setNavbatSoni] = useState(0);
  const [rad, setRad] = useState<NavbatYozuv[]>([]);
  const [kutilmoqda, setKutilmoqda] = useState<number | null>(null);
  const ombor = useRef<NavbatOmbor | null>(null);
  const omborEgasi = useRef(menId);
  if (!ombor.current || omborEgasi.current !== menId) { ombor.current = ozNavbati(navbatOmbori(), menId); omborEgasi.current = menId; }

  const yangilaNavbat = useCallback(async () => {
    const h = await ombor.current!.hammasi();
    setNavbatSoni(h.filter((y) => !y.xato).length); setRad(h.filter((y) => !!y.xato));
  }, []);

  /** Davomat: serverdagi oxirgi ma'lum belgilar (yangi belgining asosi) va rad bo'lganda ro'yxatni qayta o'qish. */
  const tabelServer = useRef<{ sana: string; belgi: Record<number, string> }>({ sana: '', belgi: {} }); const tabelYangila = useRef<(() => void) | null>(null);
  const tabelNavbati = useRef<Promise<unknown>>(Promise.resolve());
  const yubor = useCallback(async (y: NavbatYozuv) => {
    if (y.tur !== 'tabel') return faktYoza && y.tur === 'fakt' ? faktTogriYoz(y) : navbatYozuviniYubor(y);
    const r = await navbatYozuviniYubor(y); const p = y.payload as TabelYuk;
    if (r.ok) { if (p.sana === tabelServer.current.sana) for (const [k, b] of Object.entries(p.belgilar)) tabelServer.current.belgi[Number(k)] = b; }
    /* Kim yozilmagani darhol aytiladi (yuqoridagi ro'yxatda ham turadi: odamlar ro'yxati uzun, brigadir pastda bo'lishi mumkin). */
    else if (!r.qayta) toast(t(r.xato), 'danger');
    return r;
  }, [faktYoza]);
  const sinxron = useCallback(async () => {
    const tabelsiz = (await ombor.current!.hammasi()).some((y) => !y.xato && y.tur !== 'tabel');
    const h = await navbatniYubor(ombor.current!, yubor);
    if (h.yuborildi > 0) toast(faktYoza || !tabelsiz ? t('{n} ta yozuv yuborildi', { n: h.yuborildi }) : t('{n} ta yozuv yuborildi — prorab tasdiqlashini kutmoqda', { n: h.yuborildi }), 'ok');
    await yangilaNavbat();
    if (h.rad > 0) tabelYangila.current?.();
  }, [yubor, yangilaNavbat, faktYoza]);

  useEffect(() => {
    const on = () => { setOnlayn(true); void sinxron(); }; const off = () => setOnlayn(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    void sinxron();
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, [sinxron]);

  const obyekt = obyektlar.find((o) => o.id === obyektId) ?? null;

  /** «Tasdiq kutilmoqda» soni (obyekt bo'yicha) — faqat tarmoq bor va qoralamalar bo'lsa. */
  useEffect(() => {
    if (kid == null || obyektId == null || !onlayn || faktYoza) { setKutilmoqda(null); return; }
    let faol = true;
    void sbUstaQoralamalarOl(kid, 'qoralama', obyektId).then((r) => { if (faol) setKutilmoqda(r.ok ? (r.qatorlar?.length ?? 0) : null); }).catch(() => undefined);
    return () => { faol = false; };
  }, [kid, obyektId, onlayn, faktYoza, navbatSoni]);

  /* ───────── Ishlar ro'yxati (bugungi: qoldig'i bor ishlar) ───────── */
  const [ishlar, setIshlar] = useState<BugunQator[]>([]);
  const [ishXato, setIshXato] = useState('');
  const [yuk, setYuk] = useState(false);
  const [qidiruv, setQidiruv] = useState('');
  const [tanlangan, setTanlangan] = useState<BugunQator | null>(null);
  const [rejim, setRejim] = useState<'ish' | 'mat'>('ish');
  /** Usta o'z naryadlari (o'z birligida). Bo'sh bo'lsa — avvalgi xulq: BL qoldiqli ishlar → fakt qoralama. */
  const [naryadSatr, setNaryadSatr] = useState<NaryadSatr[]>([]);

  const qatorlarniOl = useCallback(async (oid: number, tur: 'bl' | 'mat') => {
    setYuk(true); setIshXato('');
    const eski = keshOqi(oid, tur); if (eski) setIshlar(eski);
    const r = await bugungiIshlarManbasi(oid, tur, { kompaniyaId: kid ?? undefined, naryad: !faktYoza });
    if (r.ok) {
      const q = r.qatorlar;
      if (tur === 'bl') { setNaryadSatr(r.naryad); if (r.naryad.length) void idbKeshYoz(`naryad:${oid}`, r.naryad.map((x) => ({ ...x, summa: null }))); }
      setIshlar(q); keshYoz(oid, tur, q);
    } else {
      /* Oflayn: oxirgi yuklangan naryad satrlari ham ko'rinadi (navbat bilan bir IndexedDB; summa saqlanmaydi). */
      if (tur === 'bl') void idbKeshOqi<NaryadSatr[]>(`naryad:${oid}`).then((k) => { if (k?.length) setNaryadSatr(k); });
      if (!eski) setIshXato(onlayn ? t('Ishlar ro‘yxati o‘qilmadi. Qayta urinib ko‘ring.') : t('Internet yo‘q va ro‘yxat saqlanmagan. Avval internetda bir marta oching.'));
    }
    setYuk(false);
  }, [onlayn, kid, faktYoza]);

  const obyektTanla = (id: number) => { setObyektId(id); setEkran('ishlar'); setRejim('ish'); setQidiruv(''); void qatorlarniOl(id, 'bl'); };

  const mosIshlar = useMemo(() => {
    const q = qidiruv.trim().toLowerCase();
    return q ? ishlar.filter((x) => kodTeng(x.kod, q) || `${x.kod ?? ''} ${x.nom}`.toLowerCase().includes(q)) : ishlar;
  }, [ishlar, qidiruv]);
  const korinadigan = useMemo(() => mosIshlar.slice(0, 60), [mosIshlar]);
  const yashirin = mosIshlar.length - korinadigan.length;

  /* ───────── Kiritish ───────── */
  const [hajm, setHajm] = useState(0);
  const [izoh, setIzoh] = useState('');
  const [foto, setFoto] = useState<Blob | null>(null);
  const [fotoUrl, setFotoUrl] = useState<string | null>(null);
  const [yuborilmoqda, setYuborilmoqda] = useState(false);
  const [yozmoqda, setYozmoqda] = useState(false);
  const tanish = useRef<OvozTanish | null>(null);
  useEffect(() => () => { if (fotoUrl) URL.revokeObjectURL(fotoUrl); }, [fotoUrl]);
  useEffect(() => () => { try { tanish.current?.stop(); } catch { /* ignore */ } }, []);

  /* Fakt manbasi (WP-15): faqat fakt.write egasi to'g'ridan-to'g'ri yozganda va server funksiyasi bor bo'lsa so'raladi. Usta qoralamasida manbani prorab belgilaydi. */
  const manbaHolati = useFaktManba(faktYoza ? kid : null, faktYoza ? obyektId : null).holat;
  const manbaKerak = faktYoza && manbaHolati.t === 'bor';
  const [manbaT, setManbaT] = useState<TanlovQiymati>({ manba: null, kim: '' });
  const manbaTayyor = !manbaKerak || (manbaT.manba != null && !manbaTekshir(manbaT.manba, manbaT.kim));
  const tozala = () => { setHajm(0); setIzoh(''); setFoto(null); setFotoUrl(null); setTanlangan(null); setManbaT({ manba: null, kim: '' }); };
  /* «Orqaga» yozilganni o'chirmaydi: har ish/material bo'yicha qoralama xotirada turadi, yuborilgach o'chadi. */
  const qoralamalar = useRef(new Map<string, { hajm: number; izoh: string; foto: Blob | null }>());
  const qoralamaKaliti = (e: Ekran, q: BugunQator) => `${e}:${obyektId}:${q.qator_id}`;
  const qoralamaOchir = () => { if (tanlangan) qoralamalar.current.delete(qoralamaKaliti(ekran, tanlangan)); };
  const qoralamaSaqla = () => { if (tanlangan && (hajm !== 0 || izoh || foto)) qoralamalar.current.set(qoralamaKaliti(ekran, tanlangan), { hajm, izoh, foto }); };
  const ishTanla = (e: 'kirit' | 'zayavka', q: BugunQator, boshHajm: number) => {
    const d = qoralamalar.current.get(qoralamaKaliti(e, q));
    setTanlangan(q); setHajm(d?.hajm ?? boshHajm); setIzoh(d?.izoh ?? ''); setFoto(d?.foto ?? null); setFotoUrl(d?.foto ? URL.createObjectURL(d.foto) : null); setEkran(e);
  };
  /** Qaytarilgan yozuv: ish, hajm va izoh to'ldirilgan holda ochiladi - usta faqat xatosini tuzatadi. */
  const qaytaKirit = (y: MeningYozuvim) => {
    setTanlangan(ishlar.find((x) => x.qator_id === y.qator_id) ?? { qator_id: y.qator_id, kod: null, nom: y.nom ?? t('Ish nomi topilmadi'), birlik: y.birlik, smeta_hajm: null, fakt_hajm: null, qoldiq_hajm: null });
    setHajm(y.hajm); setIzoh(y.izoh ?? ''); setEkran('kirit');
  };
  const qoldiqOshdi = tanlangan?.qoldiq_hajm != null && hajm > tanlangan.qoldiq_hajm + 1e-9;

  const ovozBoshla = () => {
    const W = window as unknown as { SpeechRecognition?: new () => OvozTanish; webkitSpeechRecognition?: new () => OvozTanish };
    const C = W.SpeechRecognition ?? W.webkitSpeechRecognition; if (!C) return;
    if (yozmoqda) { try { tanish.current?.stop(); } catch { /* ignore */ } return; }
    const r = new C(); r.lang = 'uz-UZ'; r.interimResults = false; tanish.current = r;
    r.onresult = (e) => { const m = Array.from(e.results).map((x) => x[0]?.transcript ?? '').join(' ').trim(); if (m) setIzoh((o) => (o ? `${o} ${m}` : m)); };
    r.onend = () => setYozmoqda(false); r.onerror = () => { setYozmoqda(false); toast(t('Ovoz tanilmadi. Yozib kiriting.'), 'warn'); };
    setYozmoqda(true); try { r.start(); } catch { setYozmoqda(false); }
  };

  /** O'z yozuvimizning taqdiri: navbatda yo'q — ketdi; rad — serverning sababi; aks holda rostdan navbatda turibdi. */
  const yuborishXabari = async (id: string, ketdi: string) => {
    const q = (await ombor.current!.hammasi()).find((x) => x.id === id);
    if (!q) toast(ketdi, 'ok');
    else if (q.xato) toast(t('Yuborilmadi: {sabab}', { sabab: t(q.xato) }), 'danger');
    else if (!navigator.onLine) toast(t('Internet yo‘q. Saqlab qo‘yildi — ulanganda o‘zi yuboriladi.'), 'warn');
    else toast(t('Hozir yuborilmadi. Saqlab qo‘yildi — keyinroq o‘zi yuboriladi.'), 'warn');
  };

  const yuborFakt = async () => {
    if (!tanlangan || kid == null || obyektId == null || hajm === 0 || yuborilmoqda || !manbaTayyor) return;
    setYuborilmoqda(true);
    try {
      const y: NavbatYozuv = { id: yangiOperationId(), tur: 'fakt', kompaniyaId: kid, obyektId, yaratildi: Date.now(), urinish: 0, foto, fotoOperationId: foto ? yangiOperationId() : undefined,
        payload: { sana: mahalliySana(), qatorlar: [{ qator_id: tanlangan.qator_id, hajm }], izoh: izoh.trim() || null,
          ...(manbaKerak && manbaT.manba ? { manba: manbaT.manba, kelishdi_kim: manbaT.manba === 'kelishilgan' ? manbaT.kim.trim() : null } : {}) } };
      await ombor.current!.qosh(y); await yangilaNavbat();
      const h = await navbatniYubor(ombor.current!, yubor);
      await yangilaNavbat();
      await yuborishXabari(y.id, faktYoza ? t('Saqlandi') : t('Yuborildi — prorab tasdiqlashini kutmoqda'));
      qoralamaOchir(); tozala(); setEkran('ishlar');
      // Qoldiq va «kutilmoqda» soni darhol yangilansin (oldin eski qoldiq ko'rinib qolardi).
      if (h.yuborildi > 0) void qatorlarniOl(obyektId, 'bl');
    } catch {
      toast(t('Saqlab bo‘lmadi. Qayta urinib ko‘ring.'), 'danger');
    } finally {
      setYuborilmoqda(false);
    }
  };

  /** «Bajardim» — naryad satri bo'yicha YAGONA kirish: navbatga (idempotent operation_id) → ajarildi; qabul — prorabda. */
  const bajardim = async (s: NaryadSatr, hajmUsta: number, izohMatn: string | null, tugadi: boolean, surat?: Blob | null) => {
    if (kid == null || obyektId == null) return;
    const y: NavbatYozuv = { id: yangiOperationId(), tur: 'naryad', kompaniyaId: kid, obyektId, yaratildi: Date.now(), urinish: 0, foto: surat ?? null, fotoOperationId: surat ? yangiOperationId() : undefined,
      payload: { naryadId: s.naryadId, versiya: s.versiya, qatorlar: bajarildiYuk(naryadSatr.filter((x) => x.naryadId === s.naryadId), s.naryadQatorId, hajmUsta), tugadi, izoh: izohMatn } };
    await ombor.current!.qosh(y); await yangilaNavbat();
    const h = await navbatniYubor(ombor.current!, yubor); await yangilaNavbat();
    await yuborishXabari(y.id, t('Yuborildi — prorab qabul qilishini kutmoqda'));
    if (h.yuborildi > 0) void qatorlarniOl(obyektId, 'bl');
  };

  const yuborZayavka = async () => {
    if (!tanlangan || kid == null || obyektId == null || hajm <= 0 || yuborilmoqda) return;
    setYuborilmoqda(true);
    try {
      const y: NavbatYozuv = { id: yangiOperationId(), tur: 'zayavka', kompaniyaId: kid, obyektId, yaratildi: Date.now(), urinish: 0,
        payload: { nomi: tanlangan.nom, miqdor: hajm, birlik: tanlangan.birlik, izoh: izoh.trim() || null } };
      await ombor.current!.qosh(y);
      await navbatniYubor(ombor.current!, yubor); await yangilaNavbat();
      await yuborishXabari(y.id, t('Zayavka yuborildi'));
      qoralamaOchir(); tozala(); setEkran('ishlar'); setRejim('ish'); void qatorlarniOl(obyektId, 'bl');
    } catch {
      toast(t('Saqlab bo‘lmadi. Qayta urinib ko‘ring.'), 'danger');
    } finally {
      setYuborilmoqda(false);
    }
  };

  /* ───────── Tabel (brigadir): belgi avval telefonga yoziladi, internet kelganda ketadi (navbat, o'z operation_id si bilan) ───────── */
  const [xod, setXod] = useState<TabelXodim[]>([]); const [belgilar, setBelgilar] = useState<Record<number, string>>({}); const [tabelXato, setTabelXato] = useState('');
  const tabelOch = async () => {
    if (kid == null) return; setEkran('tabel'); setTabelXato('');
    const bugun = mahalliySana(), kalit = `tabel:${menId ?? 0}:${kid}`;
    const [a, b] = await Promise.all([hrXodimlarOl(kid), hrOyOl(kid, bugun.slice(0, 7))]);
    let odamlar: TabelXodim[], tabel: Pick<HrTabelQator, 'kadr_id' | 'kunlar'>[];
    if ('xodimlar' in a && 'tabel' in b) {
      odamlar = a.xodimlar.filter((x) => x.holat !== 'ketgan').map((x) => ({ kadr_id: x.kadr_id, ism: x.ism, obyektlar: x.obyektlar.map((o) => o.obyekt_id), ozim: menId != null && x.foydalanuvchi_id === menId }));
      tabel = b.tabel.map((x) => ({ kadr_id: x.kadr_id, kunlar: x.kunlar }));
      void idbKeshYoz(kalit, { oy: bugun.slice(0, 7), odamlar, tabel });
    } else {
      const k = await idbKeshOqi<{ oy: string; odamlar: TabelXodim[]; tabel: typeof tabel }>(kalit);
      if (!k) { setXod([]); setTabelXato(navigator.onLine ? t('Xodimlar ro‘yxati ochilmadi (ruxsat yoki internet).') : t('Internet yo‘q va ro‘yxat saqlanmagan. Avval internetda bir marta oching.')); return; }
      odamlar = k.odamlar; tabel = k.oy === bugun.slice(0, 7) ? k.tabel : [];
    }
    setXod(odamlar.filter((x) => obyektId == null || !x.obyektlar.length || x.obyektlar.includes(obyektId)));
    tabelServer.current = { sana: bugun, belgi: kunHolati(tabel, bugun, []) };
    setBelgilar(kunHolati(tabel, bugun, await ombor.current!.hammasi()));
  };
  /* Yozilmagan belgi ekranda «saqlangan»dek qolmasin: ro'yxat ochiq bo'lsa serverdagi holat qayta o'qiladi. */
  tabelYangila.current = ekran === 'tabel' ? () => void tabelOch() : null;
  const tabelBelgila = async (yangi: Record<string, TabelBelgi>) => {
    if (kid == null || obyektId == null || !Object.keys(yangi).length) return;
    setBelgilar((o) => ({ ...o, ...yangi }));
    const sana = mahalliySana(), kadrlar = Object.keys(yangi);
    const ismlar = Object.fromEntries(xod.filter((x) => yangi[x.kadr_id]).map((x) => [String(x.kadr_id), x.ism]));
    /* Ketma-ket: tez-tez ikki marta bosilganda ikkinchisi birinchisini ko'rsin (o'z belgisi begona o'zgarish deb olinmasin). */
    const qoy = tabelNavbati.current.then(async () => {
      const asos = tabelAsosi(kadrlar, tabelServer.current.sana === sana ? tabelServer.current.belgi : {}, sana, await ombor.current!.hammasi());
      await ombor.current!.qosh({ id: yangiOperationId(), tur: 'tabel', kompaniyaId: kid, obyektId, yaratildi: Date.now(), urinish: 0, payload: { sana, belgilar: yangi, asos, ismlar } satisfies TabelYuk });
    });
    tabelNavbati.current = qoy.catch(() => undefined);
    await qoy;
    await yangilaNavbat();
    const h = await navbatniYubor(ombor.current!, yubor); await yangilaNavbat();
    if (h.rad > 0) tabelYangila.current?.();
  };
  const belgisiz = xod.filter((x) => !belgilar[x.kadr_id]);

  /* ───────── Ko'rinish ───────── */
  /** Yagona kamera tugmasi (fakt va internetsiz naryad). Asl nusxa faqat hujjat yozish huquqi borda; ustaning siqilgan surati ish bilan birga ketadi. */
  const kamera = (yozuv: string, tanlandi: (b: Blob) => void) => <label className="flex min-h-[56px] cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] border border-border bg-surface text-[16px] font-semibold text-text">
    <Camera size={22} />{yozuv}
    <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; if (ruxsat('document.write')) void aslFaylSaqla(f, { kompaniyaId: kid, turi: 'asl_boshqa' }); const b = await fotoSiq(f); if (!suratYaroqli(b)) { toast(t('Bu surat turi ochilmadi. Boshqa surat oling.'), 'warn'); return; } tanlandi(b); }} />
  </label>;
  const orqaga = () => { if (ekran === 'zayavka' && tanlangan) { qoralamaSaqla(); setTanlangan(null); setHajm(0); } else if (ekran === 'zayavka') { tozala(); setRejim('ish'); setEkran('ishlar'); if (obyektId != null) void qatorlarniOl(obyektId, 'bl'); } else if (ekran === 'kirit') { qoralamaSaqla(); tozala(); setEkran('ishlar'); } else if (ekran === 'tabel') setEkran('ishlar'); else { setEkran('bosh'); setObyektId(null); } };
  /* Telefonning «orqaga» tugmasi shu sahifa ichida bir qadam qaytaradi (har ichki qadam — bitta tarix yozuvi). */
  const chuqurlik = ekran === 'bosh' ? 0 : ekran === 'ishlar' ? 1 : ekran === 'zayavka' && tanlangan ? 3 : 2;
  const qadam = useRef(0); const ozimQaytdim = useRef(false);
  const orqagaRef = useRef({ orqaga, chuqurlik }); orqagaRef.current = { orqaga, chuqurlik };
  useEffect(() => {
    while (qadam.current < chuqurlik) { qadam.current += 1; window.history.pushState({ ...window.history.state, __usta: qadam.current }, ''); }
    if (qadam.current > chuqurlik) { const farq = chuqurlik - qadam.current; qadam.current = chuqurlik; ozimQaytdim.current = true; window.history.go(farq); }
  }, [chuqurlik]);
  useEffect(() => {
    const pop = (e: PopStateEvent) => {
      if (ozimQaytdim.current) { ozimQaytdim.current = false; return; }
      qadam.current = Number((e.state as { __usta?: number } | null)?.__usta ?? 0);
      if (qadam.current < orqagaRef.current.chuqurlik) orqagaRef.current.orqaga();
    };
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);
  const sarlavha = ekran === 'bosh' ? t('Bugun') : ekran === 'tabel' ? t('Bugungi davomat') : obyekt?.nom ?? t('Obyekt');

  return (
    <div className="mx-auto flex w-full max-w-[420px] flex-col gap-3 px-3 pb-24 pt-3" data-testid="usta-bugun">
      <header className="flex items-center gap-2">
        {ekran !== 'bosh' && <button type="button" onClick={orqaga} aria-label={t('Orqaga')} className="grid h-12 w-12 shrink-0 place-items-center rounded-[var(--radius-md)] border border-border bg-surface"><ArrowLeft /></button>}
        <h1 className="m-0 min-w-0 flex-1 truncate text-[22px] font-bold leading-8 text-text">{sarlavha}</h1>
      </header>

      {!onlayn && <div role="status" className="flex items-center gap-2 rounded-[var(--radius-md)] border border-border bg-warn-soft p-3 text-[14px] text-text"><WifiOff size={18} />{t('Internet yo‘q. Kiritganingiz saqlanadi va ulanganda o‘zi yuboriladi.')}</div>}
      {navbatSoni > 0 && <div role="status" data-testid="usta-navbat" className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-border bg-surface-2 p-3 text-[14px] text-text">
        <span>{t('Yuborilmagan: {n} ta', { n: navbatSoni })}</span>
        <button type="button" onClick={() => void sinxron()} disabled={!onlayn} className="fz-btn fz-btn--sm">{t('Hozir yuborish')}</button></div>}
      {rad.length > 0 && <div role="alert" className="rounded-[var(--radius-md)] border border-border bg-danger-soft p-3 text-[14px] text-text">
        {rad.map((y) => <div key={y.id} className="flex flex-wrap items-center justify-end gap-2"><span className="min-w-0 basis-full">{t(y.xato ?? '')}</span>
          <button type="button" className="fz-btn fz-btn--sm" onClick={() => void ombor.current!.yangila({ ...y, xato: null, urinish: 0, birinchiXato: undefined }).then(sinxron)}>{t('Qayta yuborish')}</button>
          <button type="button" className="fz-btn fz-btn--sm" onClick={() => void ombor.current!.ochir(y.id).then(yangilaNavbat)}>{t('Olib tashlash')}</button></div>)}</div>}

      {ekran === 'bosh' && <section className="flex flex-col gap-3" aria-label={t('Mening obyektlarim')}>
        {obyektlar.length > 0 && <p className="m-0 text-[15px] text-text-dim">{t('Qaysi obyektda ishlayapsiz?')}</p>}
        {obYuklanmoqda && <div className="skel h-14 rounded-[var(--radius-md)]" />}
        {!obYuklanmoqda && obXato && <p role="alert" className="m-0 text-[14px] text-danger">{obyektlar.length ? t('Ro‘yxat yangilanmadi: oxirgi ko‘rilgan obyektlaringiz.') : t('Obyektlaringiz ro‘yxati ochilmadi. Internetni tekshirib, qayta urinib ko‘ring.')}</p>}
        {!obYuklanmoqda && !obXato && obyektlar.length === 0 && kid != null && <ObyektsizUsta kompaniyaId={kid} onYangila={() => window.location.reload()} />}
        <GuruhliBandlar bandlar={obyektlar} obyektId={(o) => o.id} band={(o) => <Katta key={o.id} onClick={() => obyektTanla(o.id)}><Hammer />{o.nom}</Katta>} />
      </section>}

      {ekran === 'ishlar' && <section className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2">
          <Katta onClick={() => { setRejim('mat'); void qatorlarniOl(obyektId!, 'mat'); setEkran('zayavka'); setQidiruv(''); }} className="text-[15px]"><ClipboardList size={20} />{t('Material kerak')}</Katta>
          {tabelYoza ? <Katta onClick={() => void tabelOch()} className="text-[15px]"><Users size={20} />{t('Davomat')}</Katta> : <div />}
        </div>
        {kutilmoqda != null && kutilmoqda > 0 && <p data-testid="usta-kutilmoqda" className="m-0 rounded-[var(--radius-md)] bg-surface-2 p-3 text-[14px] text-text-dim">{t('Prorab tasdiqlashini kutayotgan yozuvlar: {n} ta', { n: kutilmoqda })}</p>}
        {!faktYoza && onlayn && kid != null && obyektId != null && menId != null && <UstaMeniki kompaniyaId={kid} actorId={menId} obyektId={obyektId} belgi={navbatSoni} onQayta={qaytaKirit} />}
        {onlayn && kid != null && obyektId != null && (joriy?.rol === 'usta' || joriy?.rol === 'brigadir') && <UstaImzo kompaniyaId={kid} obyektId={obyektId} orin={joriy.rol === 'usta' ? 'master' : 'brigadir'} belgi={navbatSoni} />}
        <input type="search" value={qidiruv} onChange={(e) => setQidiruv(e.target.value)} placeholder={t('Ishni qidiring…')} aria-label={t('Ishni qidiring')} className="input h-12 w-full px-3 text-[16px]" />
        <OvozHajm ishlar={mosIshlar.map((x) => ({ id: x.qator_id, nom: x.nom, birlik: x.birlik }))}
          onQollash={(i, h) => { const q = ishlar.find((x) => x.qator_id === i.id); if (q) { setTanlangan(q); setHajm(h); setEkran('kirit'); } }} />
        {kid != null && naryadSatr.length > 0 && <UstaNaryad kid={kid} satrlar={naryadSatr} onlayn={onlayn} onBajardim={bajardim} kamera={kamera} />}
        <p className="m-0 text-[13px] font-semibold uppercase tracking-wide text-text-mute">{naryadSatr.length > 0 ? t('Boshqa ishlar (naryadsiz)') : t('Bugungi ishlar')}</p>
        {yuk && ishlar.length === 0 && <div className="skel h-20 rounded-[var(--radius-md)]" />}
        {ishXato && <p role="alert" className="m-0 text-[14px] text-danger">{ishXato}</p>}
        {korinadigan.map((q) => <button key={q.qator_id} type="button" onClick={() => ishTanla('kirit', q, 0)}
          className="flex min-h-[72px] w-full flex-col items-start gap-1 rounded-[var(--radius-md)] border border-border bg-surface p-3 text-left active:scale-[0.99]">
          <span className="text-[16px] font-semibold leading-5 text-text">{q.nom}</span>
          <span className="text-[13px] text-text-dim">{t('Qoldi')}: {hajmMatni(q.qoldiq_hajm, q.birlik)}</span>
        </button>)}
        {yashirin > 0 && <p data-testid="usta-yana-ish" className="m-0 text-[14px] text-text-dim">{t('Yana {n} ta ish bor. Kerakligini yuqoridan nomi bilan qidiring.', { n: yashirin })}</p>}
        {!yuk && !ishXato && korinadigan.length === 0 && <p className="text-[15px] text-text-dim">{t('Bugun uchun ish topilmadi.')}</p>}
      </section>}

      {ekran === 'zayavka' && tanlangan === null && <section className="flex flex-col gap-3" aria-label={t('Material tanlang')}>
        {onlayn && kid != null && obyektId != null && <UstaSoraganlari kompaniyaId={kid} obyektId={obyektId} belgi={navbatSoni} />}
        <p className="m-0 text-[15px] text-text-dim">{t('Smetadagi materiallardan tanlang:')}</p>
        <input type="search" value={qidiruv} onChange={(e) => setQidiruv(e.target.value)} placeholder={t('Materialni qidiring…')} aria-label={t('Materialni qidiring')} className="input h-12 w-full px-3 text-[16px]" />
        {rejim === 'mat' && korinadigan.map((q) => <Katta key={q.qator_id} onClick={() => ishTanla('zayavka', q, 1)} className="justify-start text-left text-[16px]">{q.nom}<span className="ml-auto text-[13px] font-normal text-text-dim">{birlikIzohi(q.birlik) ? q.birlik : q.birlik ?? ''}</span></Katta>)}
        {yuk && ishlar.length === 0 && <div className="skel h-14 rounded-[var(--radius-md)]" />}
        {ishXato && <div role="alert" className="flex items-center justify-between gap-2 text-[14px] text-danger"><span>{ishXato}</span><button type="button" className="fz-btn fz-btn--sm" onClick={() => void qatorlarniOl(obyektId!, 'mat')}>{t('Qayta urinish')}</button></div>}
        {yashirin > 0 && <p className="m-0 text-[14px] text-text-dim">{t('Yana {n} ta material bor. Kerakligini yuqoridan nomi bilan qidiring.', { n: yashirin })}</p>}
        {!yuk && !ishXato && korinadigan.length === 0 && <p className="m-0 text-[15px] text-text-dim">{qidiruv.trim() ? t('Bunday material topilmadi. Boshqa so‘z bilan qidiring.') : t('Bu obyekt smetasida material yo‘q. Prorabingizga ayting.')}</p>}
      </section>}

      {tanlangan && (ekran === 'kirit' || ekran === 'zayavka') && <section className="flex flex-col gap-4" aria-label={ekran === 'kirit' ? t('Bajarilgan hajm') : t('Material miqdori')}>
        <div className="rounded-[var(--radius-md)] bg-surface-2 p-3">
          <div className="text-[17px] font-semibold text-text">{tanlangan.nom}</div>
          {ekran === 'kirit' && <div className="mt-1 text-[14px] text-text-dim">{t('Qoldi')}: {hajmMatni(tanlangan.qoldiq_hajm, tanlangan.birlik)}</div>}
          {birlikIzohi(tanlangan.birlik, hajm) && <div data-testid="usta-birlik-izoh" className="mt-2 rounded-[var(--radius-sm)] bg-warn-soft p-2 text-[14px] text-text">{birlikIzohi(tanlangan.birlik, hajm)}</div>}
        </div>
        {ekran === 'kirit' && <OvozHajm ishlar={[{ id: tanlangan.qator_id, nom: tanlangan.nom, birlik: tanlangan.birlik }]} onQollash={(_, h) => setHajm(h)} />}
        <div className="flex items-center gap-3">
          <button type="button" aria-label={t('Kamaytirish')} onClick={() => setHajm((h) => Math.max(ekran === 'zayavka' ? 0 : -1e9, Number((h - QADAM).toFixed(3))))} className="grid h-20 w-20 shrink-0 place-items-center rounded-[var(--radius-lg)] border border-border bg-surface active:scale-95"><Minus size={36} /></button>
          <UstaHajmMaydon hajm={hajm} onHajm={setHajm} manfiyMumkin={ekran === 'kirit'} />
          <button type="button" aria-label={t('Ko‘paytirish')} onClick={() => setHajm((h) => Number((h + QADAM).toFixed(3)))} className="grid h-20 w-20 shrink-0 place-items-center rounded-[var(--radius-lg)] border border-border bg-accent/15 active:scale-95"><Plus size={36} /></button>
        </div>
        <div className="text-center text-[15px] text-text-dim">{tanlangan.birlik ? `${t('Birlik')}: ${tanlangan.birlik}` : ''}</div>
        {qoldiqOshdi && ekran === 'kirit' && <p role="alert" className="m-0 rounded-[var(--radius-sm)] bg-warn-soft p-2 text-[14px] text-text">{t('Diqqat: bu qoldiqdan ko‘p. Tekshirib yuboring — prorab ko‘rib chiqadi.')}</p>}
        <textarea value={izoh} onChange={(e) => setIzoh(e.target.value)} rows={2} placeholder={t('Izoh (ixtiyoriy)')} aria-label={t('Izoh')} className="input w-full p-3 text-[16px]" />
        {ekran === 'kirit' && manbaKerak && <ManbaTanlovi qiymat={manbaT} onOzgar={setManbaT} katta />}
        {ekran === 'kirit' && faktYoza && manbaHolati.t === 'yoq' && <p data-testid="usta-manba-yoq" className="m-0 text-center text-[12px] text-text-mute">{t('Fakt manbasi yashirin')}: {t(manbaHolati.sabab)}</p>}
        {ekran === 'kirit' && <div className="grid grid-cols-2 gap-2">
          {kamera(foto ? t('Foto bor') : t('Foto'), (b) => { setFoto(b); setFotoUrl(URL.createObjectURL(b)); })}
          {ovozBor() ? <Katta onClick={ovozBoshla} className={yozmoqda ? 'bg-danger-soft' : ''} aria-pressed={yozmoqda}><Mic size={22} />{yozmoqda ? t('Eshityapman…') : t('Gapirib yozish')}</Katta> : <div />}
        </div>}
        {fotoUrl && <img src={fotoUrl} alt={t('Foto')} className="max-h-40 w-full rounded-[var(--radius-md)] object-cover" />}
        <Katta disabled={yuborilmoqda || (ekran === 'kirit' ? hajm === 0 || !manbaTayyor : hajm <= 0)} onClick={() => void (ekran === 'kirit' ? yuborFakt() : yuborZayavka())} className="!bg-accent !text-[var(--on-accent)]">
          {yuborilmoqda ? t('Yuborilmoqda…') : ekran === 'kirit' ? (faktYoza ? t('Saqlash') : t('Yuborish')) : t('Zayavka yuborish')}
        </Katta>
        {ekran === 'kirit' && !faktYoza && <p className="m-0 text-center text-[13px] text-text-mute">{t('Prorab tasdiqlagach faktga o‘tadi.')}</p>}
      </section>}

      {ekran === 'tabel' && <section className="flex flex-col gap-2" aria-label={t('Davomat')}>
        {tabelXato && <p role="alert" className="m-0 text-[14px] text-danger">{tabelXato}</p>}
        {xod.length > 0 && <p data-testid="tabel-sanoq" className="m-0 text-[15px] text-text-dim">{t('Keldi: {k} · Kelmadi: {n} · Belgilanmagan: {b}', { k: xod.filter((x) => belgilar[x.kadr_id] === 'K').length, n: xod.filter((x) => belgilar[x.kadr_id] === 'N').length, b: belgisiz.length })}</p>}
        {belgisiz.length > 1 && <Katta onClick={() => void tabelBelgila(Object.fromEntries(belgisiz.map((x) => [x.kadr_id, 'K' as const])))} className="!bg-accent !text-[var(--on-accent)]"><Users size={20} />{t('Qolgan {n} kishi keldi', { n: belgisiz.length })}</Katta>}
        {xod.map((x) => { const b = belgilar[x.kadr_id]; return <div key={x.kadr_id} className="rounded-[var(--radius-md)] border border-border bg-surface p-3">
          <div className="mb-2 text-[16px] font-semibold text-text">{x.ism}</div>
          <div className="grid grid-cols-2 gap-2">
            <Katta aria-pressed={b === 'K'} onClick={() => void tabelBelgila({ [x.kadr_id]: 'K' })} className={b === 'K' ? 'bg-ok-soft' : ''}>{t('Keldi')}</Katta>
            <Katta aria-pressed={b === 'N'} onClick={() => void tabelBelgila({ [x.kadr_id]: 'N' })} className={b === 'N' ? 'bg-danger-soft' : ''}>{t('Kelmadi')}</Katta>
          </div></div>; })}
        {!tabelXato && xod.every((x) => x.ozim) && <p data-testid="tabel-brigadasiz" className="text-[15px] text-text-dim">{t('Brigadangizga hali odam yozilmagan. Prorab yoki kadrlar xodimi qo‘shsa, shu yerda chiqadi.')}</p>}
      </section>}
    </div>
  );
}
