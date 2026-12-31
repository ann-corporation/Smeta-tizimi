/**
 * Yuk egasi: «Mashina chaqirish» (yuk-taksi, docs/YUK_TAKSI.md) — bitta ekranda 3 qadam (nima · qayerdan→qayerga xaritada · qachon), narx darhol; e'lon faqat
 * TASDIQ oynasidan keyin (narx va uning sababi tasdiqdan oldin ko'rinadi). Foydalanuvchiga faqat narx va sabab — stavka/koeffitsiyent/formula ko'rsatilmaydi.
 * Tizim narxi (server 20270220150000, TizimNarxi.tsx): t·km va yuk turiga ko'ra SERVERDA; o'shanda bir qatorli hisob ko'rsatiladi (egasi so'rovi). Funksiya yo'q bo'lsa — eski baho.
 * Narx rejimi: qat'iy narx (sukut, lib/yuk-tashish/qadam.ts SUKUT_NARX_REJIMI) yoki «taklif so'rash». Narx QQS siz; stavka kiritilmagan bo'lsa narxni o'zingiz belgilaysiz.
 * Zayavka/buyurtmadan to'ldirish: ?nom=&tonna=&a_nom=&b_nom=&a_lat=&a_lng=&b_lat=&b_lng=&buyurtma=&zayavka= ; koordinata kelmasa — shu nom bilan oldin tanlangan nuqta
 * (manzil xotirasi). Buyurtma/so'rovdan ochilsa serverdagi nuqtalar (buyurtma > obyekt; A — yetkazuvchi) bo'sh nuqtani to'ldiradi, manbasi yoziladi
 * (t2_yb_p3_manzil_ol_v1; server funksiyasi yo'q bo'lsa — jim). Hajm (m³) ixtiyoriy: tonna yoki hajm kerak. Narx hisobi o'zgarmagan.
 * Joy: nomli joylar (JoyTanlash: obyekt, ombor, yetkazuvchi, hozir turgan joy, xarita) — koordinata so'ralmaydi va ko'rsatilmaydi. Bir nechta tushirish joyi: BekatTartib;
 * bekatlar yuk qoralama paytida, e'londan oldin yoziladi; masofa — barcha bekatlardan o'tgan yo'l. Oxirgi bekat — yukning B nuqtasi.
 * Masofa FAQAT yo'l bo'yicha: xizmat javob bermasa narx va e'lon to'xtaydi; odam masofani o'zi yozsa «qo'lda kiritilgan» manbasi bilan saqlanadi.
 * Kuzatuv: YukKuzatuv (holat chizig'i + oxirgi ma'lum joy, eskirgan joy ko'rsatilmaydi; ETA faqat yangi joydan).
 */
import { bugunToshkent } from '../../lib/aosr-sana';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { toast } from '../../umumiy/ui/Toast';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { FmtN } from '../../lib/format';
import { t } from '../../i18n/til';
import { ChevronRight, Plus, RotateCcw } from 'lucide-react';
import { XaritaVaraq, YolChizigi } from '../../umumiy/ui/Yuza';
import { useKompaniya } from '../../test02/KompaniyaTanlov';
import { yangiOperationId } from '../../api/supabase';
import { ybSozlama, ybXato, ybYoz, ybYuklarim, type YukQator } from '../../api/t2-yuk-birjasi';
import { YT_XATO, ytManzilOl, ytManzilSaqla, ytYukQosh } from '../../api/t2-yuk-tashish';
import type { NuqtaManba } from '../../lib/yuk-tashish/navbat';
import { parametrlarServerdan, shoshilinchlik, SUKUT_PARAMETR, tavsiyaNarx, YUK_TURLARI, type NarxParametr, type YukTuri } from '../../lib/yuk-birjasi/narx';
import { xaritaQamrov } from '../../lib/logistika/xarita';
import YolPaneli from '../../components/logistika/YolPaneli';
import { masofaMatni } from '../../lib/logistika/masofa';
import { GEO_PROVAYDER, UZ_MARKAZ, UZ_ZOOM, type Nuqta } from '../../lib/yuk-tashish/geo';
import { lgBekatlar, lgBekatSaqla, lgKerakSaqla, lgXato } from '../../api/t2-logistika';
import { qulayTartib } from '../../lib/logistika/tartib';
import { chiziqMasofaKm } from '../../lib/yuk-tashish/geo';
import { vaqtMatni } from './vaqt-matni';
import { sanaYaroqli } from '../../lib/yuk-tashish/sana-tekshir';
import type { TanlanganJoy } from '../../lib/logistika/joylar';
import { JoyTanlash } from '../../components/logistika/JoyTanlash';
import { BekatTartib } from '../../components/logistika/BekatTartib';
import { SUKUT_NARX_REJIMI } from '../../lib/yuk-tashish/qadam';
import { narxP2, narxP2Parametr } from '../../lib/yuk-tashish/narx-p2';
import { MASHINA_SINF } from '../../lib/yuk-tashish/shipper';
import { manzilEsla, manzilTop, narxSabablari, narxTanla, narxYetishmaydi, urlNuqta, type XotiraOmbori } from '../../lib/yuk-tashish/buyurtma';
import TileMap, { type XaritaBelgi } from '../../components/yuk/TileMap';
import { YUK_TURI_NOM, YukHolatBelgi } from '../yuk-birjasi/yuk-ui';
import type { YukHolat } from '../../lib/yuk-birjasi/holat';
import { MashinaRasm, YukRasm } from './MashinaRasm';
import { RasmTanlov } from './RasmTanlov';
import YukKuzatuv from './YukKuzatuv';
import { BahoSorovi, useBaho } from './BahoSorovi';
import { TizimNarxi, turdanSinf, useTizimNarxi } from './TizimNarxi';
import TarifVariantlar from './TarifVariantlar';
import { narxYoz } from '../../api/t2-yuk-narx';

const JoyOyna = lazy(() => import('../../components/logistika/JoyOyna'));
const maydon = 'dz-maydon';
const bugunISO = () => bugunToshkent();
type Nuq = { nom: string; p: Nuqta | null; obyekt_id?: number | null; tonna?: string; kalit?: string; manba?: 'havola' | 'xotira' | NuqtaManba };
const MANBA_YORLIQ: Record<string, string> = { xotira: 'oldingi tanlovdan', havola: 'so‘rovdan', buyurtma: 'buyurtmadan', obyekt: 'obyekt manzilidan', yetkazuvchi: 'yetkazuvchi manzilidan' };
/** Kuzatuvdagi yukning A/B nuqtalari (ETA uchun): shu sahifada e'lon qilingan yuk — o'sha nuqtalar; aks holda ro'yxat qatorida koordinata bo'lsa — u;
 *  bo'lmasa — null (ETA «noma'lum»; boshqa yukka forma nuqtasi qo'yilmaydi). */
const kuzatNuqta = (y: YukQator | undefined, lat: 'a_lat' | 'b_lat', lng: 'a_lng' | 'b_lng', elon: Nuqta | null | undefined): Nuqta | null => {
  if (elon !== undefined) return elon;
  if (!y) return null;
  const o = y as unknown as Record<string, unknown>;
  const la = Number(o[lat]), ln = Number(o[lng]);
  return o[lat] != null && o[lng] != null && Number.isFinite(la) && Number.isFinite(ln) ? { lat: la, lng: ln } : null;
};
const sonOl = (s: string) => { const n = Number(s.replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : null; };

const xotira = (): XotiraOmbori | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };
/** Boshlang'ich nuqta: URL koordinatasi > shu nom bilan oldin tanlangan nuqta > yo'q. Manba kichik matnda ko'rsatiladi (qoida 12). */
function boshNuqta(kompaniyaId: number, nom: string | null, lat: string | null, lng: string | null): Nuq {
  const u = urlNuqta(lat, lng);
  if (u) return { nom: nom ?? '', p: u, manba: 'havola' };
  const x = manzilTop(xotira(), kompaniyaId, nom);
  return x ? { nom: nom ?? '', p: x, manba: 'xotira' } : { nom: nom ?? '', p: null };
}

export default function YukChaqirish() {
  const { joriy } = useKompaniya();
  const [sp] = useSearchParams();
  const kompaniyaId = joriy?.id ?? 0;
  const [nom, setNom] = useState(sp.get('nom') ?? '');
  const [tonna, setTonna] = useState(sp.get('tonna') ?? '');
  const [hajm, setHajm] = useState(sp.get('hajm') ?? '');
  /** Obyektning saqlangan nuqtasi yo'q (server aytdi) — e'londan keyin B ni obyekt manzili sifatida bir marta saqlash taklif qilinadi. */
  const [obyektNuqtaYoq, setObyektNuqtaYoq] = useState(false);
  const [obyektgaSaqla, setObyektgaSaqla] = useState(true);
  const [yukTuri, setYukTuri] = useState<YukTuri>('sochma');
  /** Odam yuk turini o'zi bosgan (sukut emas): narx turi qayta so'ralmaydi. */
  const [turTanlandi, setTurTanlandi] = useState(false);
  const [yolUrinish, setYolUrinish] = useState(0);
  const [sinf, setSinf] = useState('');
  const [a, setA] = useState<Nuq>(() => boshNuqta(kompaniyaId, sp.get('a_nom'), sp.get('a_lat'), sp.get('a_lng')));
  const [b, setB] = useState<Nuq>(() => boshNuqta(kompaniyaId, sp.get('b_nom'), sp.get('b_lat'), sp.get('b_lng')));
  /** Qo'shimcha tushirish joylari (B dan keyin). Bo'sh — oddiy A → B yuk. */
  const [qosh, setQosh] = useState<Nuq[]>([]);
  const [qoshOyna, setQoshOyna] = useState(false);
  const [bekatYoq, setBekatYoq] = useState<string | null>(null);
  const [vaqt, setVaqt] = useState('');
  const [tasdiq, setTasdiq] = useState(false);
  const [qaysi, setQaysi] = useState<'a' | 'b'>('a');
  const [sanaDan, setSanaDan] = useState(bugunISO());
  const [rejim, setRejim] = useState<'qat_iy' | 'taklif'>(SUKUT_NARX_REJIMI);
  const [qatiy, setQatiy] = useState('');
  /** Yo'l so'rovi javobi (kalit — qaysi nuqtalar uchun); natija null — xizmat javob bermadi. */
  const [yol, setYol] = useState<{ kalit: string; natija: { km: number; daqiqa: number; iz?: Array<[number, number]> } | null } | null>(null);
  const [qolKm, setQolKm] = useState('');
  const [kutish, setKutish] = useState('');
  const [param, setParam] = useState<NarxParametr>(SUKUT_PARAMETR);
  const [xom, setXom] = useState<Record<string, unknown> | null>(null);
  const [band, setBand] = useState(false);
  const [yuklarim, setYuklarim] = useState<YukQator[]>([]);
  const [kuzat, setKuzat] = useState<number | null>(null);
  const [elonNuqta, setElonNuqta] = useState<{ id: number; a: Nuqta | null; b: Nuqta | null } | null>(null);
  const op = useRef(yangiOperationId());
  const bahoH = useBaho(kompaniyaId > 0);
  const buyurtmaId = Number(sp.get('buyurtma')) || undefined;
  const zayavkaId = Number(sp.get('zayavka')) || undefined;
  const [jonliIz, setJonliIz] = useState<Array<[number, number]>>();
  const [muqobil, setMuqobil] = useState<Array<Array<[number, number]>>>();
  /** Obyekt id URL dan olinmaydi: server uni buyurtma yoki ta'minot so'rovidan (shu kompaniya doirasida) topadi. */
  const havola = useMemo(() => ({ ...(buyurtmaId ? { buyurtma_id: buyurtmaId } : {}), ...(zayavkaId ? { zayavka_id: zayavkaId } : {}) }), [buyurtmaId, zayavkaId]);

  useEffect(() => { if (kompaniyaId) void ybSozlama(kompaniyaId).then((r) => { if (r.ok) { setParam(parametrlarServerdan(r.natija.parametrlar)); setXom(r.natija.parametrlar); } }); }, [kompaniyaId]);
  const yuklarniOl = useCallback(async () => { if (!kompaniyaId) return; const r = await ybYuklarim(kompaniyaId, { limit: 20 }); if (r.ok && Array.isArray(r.natija.yuklar)) setYuklarim(r.natija.yuklar); }, [kompaniyaId]);
  useEffect(() => { void yuklarniOl(); }, [yuklarniOl]);
  /* Kompaniya keyin yuklansa: nomi bor, nuqtasi yo'q manzilni xotiradan to'ldirish (bir marta). */
  useEffect(() => {
    if (!kompaniyaId) return;
    setA((x) => (x.p ? x : boshNuqta(kompaniyaId, x.nom || null, null, null)));
    setB((x) => (x.p ? x : boshNuqta(kompaniyaId, x.nom || null, null, null)));
  }, [kompaniyaId]);
  /* Buyurtma/obyektdan ochilgan bo'lsa: serverdagi ma'lum nuqtalar (buyurtma > obyekt; A — yetkazuvchi). Faqat bo'sh nuqtani to'ldiradi; server
     funksiyasi yo'q yoki xato — jim (qo'lda tanlash ishlayveradi). */
  useEffect(() => {
    if (!kompaniyaId || (!havola.buyurtma_id && !havola.zayavka_id)) return;
    let tirik = true;
    void ytManzilOl(kompaniyaId, havola).then((r) => {
      if (!tirik || !r.ok) return;
      const { a: sa, b: sb, obyekt_id } = r.natija;
      if (sa) setA((x) => (x.p ? x : { nom: x.nom || sa.nom || '', p: { lat: sa.lat, lng: sa.lng }, manba: sa.manba }));
      if (sb) setB((x) => (x.p ? x : { nom: x.nom || sb.nom || '', p: { lat: sb.lat, lng: sb.lng }, manba: sb.manba }));
      setObyektNuqtaYoq(!sb && obyekt_id != null);
    });
    return () => { tirik = false; };
  }, [kompaniyaId, havola]);
  /* Barcha nuqta belgilanganda yo'l so'raladi; nuqta o'zgarsa eski masofa (va qo'lda yozilgani) darhol bekor. */
  const tushirish = [b.p, ...qosh.map((q) => q.p)];
  const nuqtaKalit = a.p && tushirish.every(Boolean) ? JSON.stringify([a.p, ...tushirish]) : '';
  useEffect(() => { setQolKm(''); }, [nuqtaKalit]);
  useEffect(() => {
    if (!nuqtaKalit) return;
    let tirik = true;
    const [bosh, ...qolgan] = JSON.parse(nuqtaKalit) as Nuqta[];
    const oxir = qolgan[qolgan.length - 1], orqali = qolgan.slice(0, -1);
    setYol(null);
    void (orqali.length ? GEO_PROVAYDER.marshrut(bosh, oxir, orqali) : GEO_PROVAYDER.marshrut(bosh, oxir))
      .then((r) => { if (tirik) setYol({ kalit: nuqtaKalit, natija: r?.manba === 'yol' ? r : null }); });
    return () => { tirik = false; };
  }, [nuqtaKalit, yolUrinish]);
  const yolJoriy = nuqtaKalit && yol?.kalit === nuqtaKalit ? yol : null;
  const yolXato = !!yolJoriy && !yolJoriy.natija;
  const qolSon = sonOl(qolKm);
  /* Yo'l to'g'ri chiziqdan qisqa bo'lolmaydi (server ham shuni rad etadi) — chiziq faqat shu tekshiruv uchun. */
  const qolQisqa = qolSon != null && !!a.p && !!b.p && qolSon < chiziqMasofaKm(a.p, b.p) * 0.95 - 0.1;
  const masofa = useMemo(() => (yolJoriy?.natija ? { ...yolJoriy.natija, manba: 'yol' as const }
    : yolXato && qolSon != null && !qolQisqa ? { km: qolSon, daqiqa: null, manba: 'qolda' as const, iz: undefined } : null), [yolJoriy, yolXato, qolSon, qolQisqa]);
  /* Har qanday o'zgarish tasdiq oynasini yopadi: tasdiqlangan narx doim ko'rinib turgan narx. */
  useEffect(() => { setTasdiq(false); }, [nom, tonna, hajm, yukTuri, sinf, a.p, b.p, qosh, sanaDan, vaqt, rejim, qolKm]);

  const baho = useMemo(() => tavsiyaNarx({ masofaKm: masofa?.km ?? null, tonna: Number(tonna.replace(',', '.')) || null, yukTuri, shoshilinch: shoshilinchlik(sanaDan || null, bugunISO()), parametr: param }), [masofa, tonna, yukTuri, sanaDan, param]);
  const p2p = useMemo(() => narxP2Parametr(xom), [xom]);
  const p2 = useMemo(() => narxP2({ km: masofa?.km ?? null, sinf: sinf || 'orta' }, p2p), [masofa, sinf, p2p]);
  const tn = useTizimNarxi(kompaniyaId, masofa ? { nom: nom.trim(), yuk_turi: yukTuri, mashina_sinf: sinf || undefined, km: masofa.km, km_manba: masofa.manba, tonna: sonOl(tonna), hajm_m3: sonOl(hajm) } : null, { tanlanganSinf: turTanlandi ? turdanSinf(yukTuri) : undefined });
  const eski = narxTanla(baho, p2, rejim === 'qat_iy' ? qatiy : '');
  const tanlangan = tn.faol && eski.manba !== 'qolda' ? { qqsSiz: tn.natija?.narx ?? null, manba: 'tizim' as const } : eski;
  const taxmin = tn.faol ? tn.natija?.narx ?? null : baho.qqsSiz ?? p2.qqsSiz;
  const yakuniy = tanlangan.qqsSiz;
  const tonnaSon = Number(tonna.replace(',', '.')) || null;
  const sabablar = narxSabablari({ km: masofa?.km ?? null, tonna: tonnaSon, shoshilinch: shoshilinchlik(sanaDan || null, bugunISO()), sinfNom: MASHINA_SINF.find((x) => x.kod === sinf)?.nom ?? null });
  const sababMatn = [...sabablar.map((s) => t(s.kalit, s.n != null ? { n: s.n } : undefined)), ...(masofa?.manba === 'qolda' ? [t('masofa qo‘lda kiritilgan')] : [])].join(' · ');
  const hajmSon = sonOl(hajm);
  const miqdorBor = (tonnaSon ?? 0) > 0 || hajmSon != null;
  const tayyor = !!nom.trim() && !!a.p && !!b.p && !!masofa && miqdorBor && (rejim === 'taklif' || (yakuniy != null && yakuniy > 0));

  const belgilar: XaritaBelgi[] = [...(a.p ? [{ id: 'a', lat: a.p.lat, lng: a.p.lng, yorliq: 'A', rang: 'a' as const }] : []), ...(b.p ? [{ id: 'b', lat: b.p.lat, lng: b.p.lng, yorliq: 'B', rang: 'b' as const }] : []),
    ...qosh.flatMap((q, i) => (q.p ? [{ id: 'q' + i, lat: q.p.lat, lng: q.p.lng, yorliq: `${i + 2}. ${q.nom}`, rang: 'b' as const }] : []))];
  /* Yo'l chizig'i yo'q bo'lsa nuqtalar uzuq chiziq bilan bog'lanadi va «Taxminiy yo'nalish» deb yoziladi. */
  const yolIz = jonliIz ?? masofa?.iz;
  const nuqtalar = [a.p, b.p, ...qosh.map((q) => q.p)].filter((p): p is Nuqta => !!p);
  const togriIz = nuqtalar.length >= 2 ? nuqtalar.map((p): [number, number] => [p.lat, p.lng]) : undefined;
  /* Xaritada bosish: yozilgan nom saqlanadi; nom yo'q bo'lsa — tushunarli matn (koordinata emas). */
  const tanla = (p: Nuqta) => {
    const n = (x: Nuq): Nuq => ({ ...x, nom: x.nom.trim() || t('Xaritada belgilangan joy'), p, manba: undefined });
    if (qaysi === 'a') { setA(n); setQaysi('b'); } else setB(n);
  };
  const joyO = (qay: 'a' | 'b') => (j: TanlanganJoy) => { if (j.p) manzilEsla(xotira(), kompaniyaId, j.nom, j.p); (qay === 'a' ? setA : setB)({ nom: j.nom, p: j.p, obyekt_id: j.obyekt_id }); if (qay === 'a') setQaysi('b'); setTasdiq(false); };
  /* Nomni qo'lda o'zgartirish: nuqta qoladi (faqat nomi tuzatiladi), obyekt bog'i uziladi. */
  const nomO = (qay: 'a' | 'b') => (nom: string) => { (qay === 'a' ? setA : setB)((x) => ({ ...x, nom, obyekt_id: undefined })); setTasdiq(false); };
  const bekatlar: Nuq[] = [b, ...qosh];
  const bekatYoz = (x: Nuq[]) => { setB({ ...x[0], manba: undefined }); setQosh(x.slice(1)); };
  /* Bekatlar serveri bormi — birinchi bosishda so'raladi; yo'q bo'lsa tugma o'chadi va sababi yoziladi. */
  const bekatQosh = async () => {
    setBand(true); const r = await lgBekatlar([]); setBand(false);
    if (r.ok) setQoshOyna(true); else setBekatYoq(r.code === 'SERVER_YANGILANMAGAN' ? 'Bir nechta tushirish joyi server yangilangach ochiladi.' : lgXato(r.code));
  };

  /** 1-bosish: tekshiradi va tasdiq oynasini ochadi (narx + sabab). E'lon faqat «Tasdiqlash» bilan. */
  const chaqir = () => {
    if (!nom.trim() || !a.p || !b.p || !miqdorBor) { toast(t('Yuk nomi, tonna va ikkala manzilni kiriting.'), 'warn'); return; }
    if (sanaDan && !sanaYaroqli(sanaDan)) { toast(t('Sana noto‘g‘ri. Yilni to‘liq yozing.'), 'warn'); return; }
    if (!masofa) { if (!yolXato) setKutish(nuqtaKalit); toast(t(yolXato ? 'Yo‘l masofasi hisoblanmadi — qayta urinish' : 'Yo‘l hisoblanmoqda…'), 'warn'); return; }
    if (rejim === 'qat_iy' && yakuniy == null && tn.faol && !tn.natija) { toast(t('Narx hisoblanmoqda…'), 'warn'); return; }
    if (rejim === 'qat_iy' && !(yakuniy && yakuniy > 0)) { toast(t('Narxni kiriting (QQS siz).'), 'warn'); return; }
    setTasdiq(true);
  };
  /* Yo'l hisoblanayotganda bosilgan «Mashina chaqirish» yo'qolmaydi: javob kelgach tasdiq oynasi ochiladi. */
  useEffect(() => {
    if (!kutish || (kutish === nuqtaKalit && !yolJoriy)) return;
    setKutish('');
    if (kutish === nuqtaKalit) chaqir();
  });

  const elonQil = async () => {
    if (!tayyor || !a.p || !b.p) return;
    const oxir = bekatlar[bekatlar.length - 1];
    if (!oxir.p || bekatlar.some((x) => !x.p)) { toast(t('Har tushirish joyini belgilang.'), 'warn'); return; }
    setBand(true);
    const data = {
      nom: nom.trim(), yuk_turi: yukTuri, a_nom: a.nom || null, a_lat: a.p.lat, a_lng: a.p.lng, b_nom: oxir.nom || null, b_lat: oxir.p.lat, b_lng: oxir.p.lng,
      ...(a.obyekt_id ? { a_obyekt_id: a.obyekt_id } : {}), ...(oxir.obyekt_id ? { b_obyekt_id: oxir.obyekt_id } : {}), masofa_km: masofa?.km ?? null, ...(masofa ? { narx_hisob: { masofa_km: masofa.km, manba: masofa.manba } } : {}),
      tonna: tonnaSon, hajm_m3: hajmSon, sana_dan: sanaDan || null, sana_gacha: sanaDan || null, tolov_shakli: 'otkazma', escrow: false,
      narx_taklif_qqs_siz: rejim === 'qat_iy' ? yakuniy : null, narx_tavsiya_qqs_siz: taxmin, qqs_foiz: param.qqsFoiz,
    };
    const s = await ybYoz(kompaniyaId, 'saqla', data, op.current);
    if (!s.ok || !s.id) { setBand(false); toast(ybXato(s), 'danger'); return; }
    const q = await ytYukQosh(kompaniyaId, { yuk_id: s.id, narx_rejim: rejim, mashina_sinf: sinf || undefined, buyurtma_id: buyurtmaId, zayavka_id: zayavkaId });
    if (!q.ok) { setBand(false); toast(t(YT_XATO[q.code] ?? 'Xatolik yuz berdi. Qayta urining.'), 'danger'); return; }
    if (qosh.length) {
      const w = await lgBekatSaqla(kompaniyaId, s.id, bekatlar.flatMap((x) => (x.p ? [{ nom: x.nom || t('Tushirish joyi'), lat: x.p.lat, lng: x.p.lng, ...(sonOl(x.tonna ?? '') ? { tonna: sonOl(x.tonna ?? '') as number } : {}), ...(x.obyekt_id ? { obyekt_id: x.obyekt_id } : {}) }] : [])));
      if (!w.ok) { setBand(false); toast(t(lgXato(w.code)), 'danger'); return; }
    }
    /* Narx hisobi yuk bilan birga saqlanadi (server o'zi hisoblaydi). Saqlanmasa ham yuk e'lon qilinadi: tasdiqlangan narx o'zgarmaydi. */
    if (tn.natija) {
      const w = await narxYoz(kompaniyaId, { yuk_id: s.id, km_manba: masofa?.manba, ...tn.tanlov });
      if (!w.ok) toast(t('Narx hisobi yukka yozilmadi, yuk e‘lon qilinadi.'), 'warn');
    }
    if (vaqt && sanaDan) {
      const v = await lgKerakSaqla(kompaniyaId, s.id, `${sanaDan}T${vaqt}:00+05:00`);
      if (!v.ok) toast(t('Yetkazish soati saqlanmadi, sana saqlandi.'), 'warn');
    }
    const e = await ybYoz(kompaniyaId, 'elon', { id: s.id, versiya: s.versiya }, yangiOperationId());
    setBand(false);
    if (!e.ok) { toast(ybXato(e), 'danger'); return; }
    op.current = yangiOperationId();
    toast(t('Yuk e‘lon qilindi. Haydovchilar ko‘ryapti.'), 'ok');
    /* Bir marta kiritish: obyektning nuqtasi hali yo'q edi — tanlangan B saqlanadi, keyingi buyurtmada xaritada bosish shart emas. */
    if (obyektNuqtaYoq && obyektgaSaqla && b.p && !qosh.length) {
      void ytManzilSaqla(kompaniyaId, { nuqta: 'obyekt', ...havola, lat: b.p.lat, lng: b.p.lng, nom: b.nom || undefined, manba: 'xarita' })
        .then((r) => { if (r.ok) { setObyektNuqtaYoq(false); toast(t('Obyekt manzili saqlandi.'), 'ok'); } });
    }
    setTasdiq(false); setElonNuqta({ id: s.id, a: a.p, b: oxir.p }); setKuzat(s.id); setQosh([]); void yuklarniOl();
  };

  /** Oldingi buyurtmani bir bosishda takrorlash: nima va qayerdan-qayerga to'ladi; narx va sana yangidan ko'rinadi (tasdiqsiz e'lon qilinmaydi). */
  const takrorla = (y: YukQator) => {
    setNom(y.nom); setTonna(y.tonna != null ? String(y.tonna) : ''); setHajm(''); setQatiy(''); setQosh([]); setVaqt(''); setSanaDan(bugunISO());
    const nuq = (n: string | null, p: Nuqta | null): Nuq => ({ nom: n ?? '', p: p ?? manzilTop(xotira(), kompaniyaId, n) });
    setA(nuq(y.a_nom, kuzatNuqta(y, 'a_lat', 'a_lng', undefined))); setB(nuq(y.b_nom, kuzatNuqta(y, 'b_lat', 'b_lng', undefined)));
    window.scrollTo({ top: 0, behavior: 'smooth' }); toast(t('Oldingi buyurtma to‘ldirildi. Narxni ko‘rib, tasdiqlang.'), 'ok');
  };
  if (!joriy) return <Sahifa sarlavha={t('Yuk chaqirish')}><p className="p-4 text-text-mute">{t('Yuk chaqirish uchun ish joyi kerak.')} <Link className="underline" to="/admin/ish-joylarim">{t('Ish joylarim')}</Link></p></Sahifa>;
  // Hamma nuqta ekranga sig'adi; hali joy tanlanmagan bo'lsa — O'zbekiston.
  const qamrov = belgilar.length ? xaritaQamrov(belgilar, 320, 175) : { markaz: UZ_MARKAZ, zoom: UZ_ZOOM };
  return (
    <Sahifa keng xaritali sarlavha={t('Yuk chaqirish')} tavsif={t('Nima, qayerdan qayerga, qachon — narx darhol ko‘rinadi.')}>
      <XaritaVaraq mitti xarita={<TileMap markaz={qamrov.markaz} zoom={qamrov.zoom} belgilar={belgilar} iz={yolIz ?? togriIz} taxminiy={!yolIz} muqobil={muqobil} onTanla={tanla} sigdir={14} yorliq={t('Yo‘nalish xaritasi')} balandlik={240} />}>
        <BahoSorovi holat={bahoH.holat} yangila={bahoH.yangila} />
        <section className="dz-karta grid gap-3" aria-label={t('1. Nima')}>
          <h2 className="dz-sarlavha">{t('1. Nima tashiladi')}</h2>
          <input className={maydon} aria-label={t('Yuk nomi')} placeholder={t('Yuk nomi (masalan, sement)')} value={nom} onChange={(e) => setNom(e.target.value)} />
          <div className="grid grid-cols-2 gap-2">
            <input className={maydon} aria-label={t('Og‘irlik, tonna')} placeholder={t('Og‘irlik, tonna')} inputMode="decimal" value={tonna} onChange={(e) => setTonna(e.target.value)} />
            <input className={maydon} aria-label={t('Hajm, m³')} placeholder={t('Hajm, m³ (ixtiyoriy)')} inputMode="decimal" value={hajm} onChange={(e) => setHajm(e.target.value)} />
          </div>
          <RasmTanlov yorliq={t('Yuk turi')} qiymat={yukTuri} onTanla={(v) => { if (v) { setYukTuri(v); setTurTanlandi(true); } }} variantlar={YUK_TURLARI.map((x) => ({ kod: x, nom: t(YUK_TURI_NOM[x] ?? x), rasm: <YukRasm tur={x} /> }))} />
          <RasmTanlov yorliq={t('Mashina turi (ixtiyoriy)')} qiymat={sinf} ixtiyoriy onTanla={(v) => setSinf(v ?? '')} variantlar={MASHINA_SINF.map((x) => ({ kod: x.kod, nom: t(x.nom), rasm: <MashinaRasm tur={x.kod} /> }))} />
        </section>

        <section className="grid gap-3" aria-label={t('2. Qayerdan qayerga')}>
          <h2 className="dz-sarlavha">{t('2. Qayerdan → qayerga')}</h2>
          <div className="dz-manzil"><JoyTanlash kompaniyaId={kompaniyaId} yorliq={t('Qayerdan (A)')} qiymat={a} manba={a.manba ? MANBA_YORLIQ[a.manba] : undefined} onNom={nomO('a')} onTanla={joyO('a')} faol={qaysi === 'a'} onFaol={() => setQaysi('a')} />
          <JoyTanlash kompaniyaId={kompaniyaId} yorliq={t('Qayerga (B)')} qiymat={b} manba={b.manba ? MANBA_YORLIQ[b.manba] : undefined} onNom={nomO('b')} onTanla={joyO('b')} faol={qaysi === 'b'} onFaol={() => setQaysi('b')} /></div>
          {qosh.length > 0 && (
            <div className="dz-karta flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="dz-sarlavha">{t('Tushirish tartibi')}</h3>
                <button type="button" className="dz-havola" disabled={!a.p} onClick={() => bekatYoz(qulayTartib(a.p, bekatlar))}>{t('Qulay tartib')}</button></div>
              <BekatTartib qatorlar={bekatlar.map((x, i) => ({ id: String(i), nom: x.nom || t('joy noma’lum'), x,
                ost: <label className="mt-1 flex items-center gap-2 text-[12px] text-text-mute">{t('Shu yerda, tonna')}<input className="dz-maydon !h-11 !w-28" inputMode="decimal" value={x.tonna ?? ''} onChange={(e) => bekatYoz(bekatlar.map((q, j) => (j === i ? { ...q, tonna: e.target.value } : q)))} /></label> }))}
                onTartib={(q) => bekatYoz(q.map((z) => z.x))} onOchir={(id) => bekatYoz(bekatlar.filter((_, i) => String(i) !== id))} />
            </div>
          )}
          {b.p && <button type="button" disabled={band || bekatYoq != null || bekatlar.length >= 20} onClick={() => void bekatQosh()} className="dz-havola justify-self-start disabled:opacity-50"><Plus aria-hidden="true" />{t('Yana tushirish joyi')}</button>}
          {bekatYoq && <p className="dz-izoh">{t(bekatYoq)}</p>}
          {qoshOyna && <Suspense fallback={null}><JoyOyna kompaniyaId={kompaniyaId} sarlavha={t('Yana tushirish joyi')} onYop={() => setQoshOyna(false)}
            onTanla={(j) => { if (j.p) manzilEsla(xotira(), kompaniyaId, j.nom, j.p); setQosh((x) => [...x, { nom: j.nom, p: j.p, obyekt_id: j.obyekt_id }]); setQoshOyna(false); }} /></Suspense>}
          {a.p && bekatlar.every((x) => x.p) && <YolPaneli nuqtalar={[a.p, ...bekatlar.map((x) => x.p as Nuqta)]} onIz={(i, m) => { setJonliIz(i); setMuqobil(m); }} />}
          {nuqtaKalit && !yolJoriy && <p className="dz-izoh" role="status">{t('Yo‘l hisoblanmoqda…')}</p>}
          {yolJoriy?.natija && <p className="dz-matn m-0 font-semibold" data-testid="yol-masofa">{t('Yo‘l bo‘yicha')}: {masofaMatni(yolJoriy.natija.km, 'yol')}{vaqtMatni(yolJoriy.natija.daqiqa) ? ` · ${vaqtMatni(yolJoriy.natija.daqiqa)}` : ''}</p>}
          {yolXato && (
            <div className="dz-karta grid gap-2" data-testid="yol-xato">
              <p className="dz-izoh !text-warn m-0" role="alert">{t('Yo‘l masofasi hisoblanmadi — qayta urinish')}</p>
              <button type="button" className="dz-btn dz-btn--yumshoq" onClick={() => setYolUrinish((x) => x + 1)}>{t('Qayta urinish')}</button>
              <label className="dz-yorliq"><span>{t('Masofani qo‘lda kiritish, km')}</span><input className={maydon} inputMode="decimal" value={qolKm} onChange={(e) => setQolKm(e.target.value)} /></label>
              {qolQisqa && <p className="dz-izoh !text-warn m-0" role="alert">{t('Yo‘l to‘g‘ri chiziqdan qisqa bo‘lolmaydi.')}</p>}
              {masofa?.manba === 'qolda' && <p className="dz-belgi dz-belgi--warn m-0 justify-self-start">{t('Masofa qo‘lda kiritilgan')}</p>}
            </div>
          )}
          {obyektNuqtaYoq && b.p && (
            <label className="flex min-h-[44px] items-center gap-3 text-[14px] leading-5 [&_input]:h-5 [&_input]:w-5">
              <input type="checkbox" checked={obyektgaSaqla} onChange={(e) => setObyektgaSaqla(e.target.checked)} />
              {t('B nuqtani obyekt manzili sifatida saqlash (keyingi safar o‘zi to‘ladi)')}
            </label>
          )}
          <span className="dz-izoh">{t('Xaritada bosib {n} nuqtani belgilang.', { n: qaysi === 'a' ? 'A' : 'B' })}{masofa && masofaMatni(masofa.km, 'yol') ? ` · ${t('Narx hisobidagi masofa')}: ${masofaMatni(masofa.km, 'yol')}${masofa.manba === 'qolda' ? ' (' + t('qo‘lda kiritilgan') + ')' : ''}` : ''}</span>
        </section>

        <section className="dz-karta grid gap-3" aria-label={t('3. Qachon')}>
          <h2 className="dz-sarlavha">{t('3. Qachon')}</h2>
          <div className="grid grid-cols-2 gap-2">
            <label className="dz-yorliq">{t('Sana')}<input type="date" className={maydon} aria-label={t('Sana')} min={bugunISO()} value={sanaDan} onChange={(e) => setSanaDan(e.target.value)} /></label>
            <label className="dz-yorliq"><span>{t('Soat nechagacha')}</span><input type="time" className={maydon} value={vaqt} onChange={(e) => setVaqt(e.target.value)} /></label>
          </div>
        </section>

        <section className="dz-karta grid gap-2" aria-live="polite" aria-label={t('Narx')}>
          <div>
            <span className="dz-sarlavha block">{tanlangan.manba === 'qolda' ? t('Sizning narxingiz') : tanlangan.manba === 'tizim' ? (tn.natija?.narx != null && tn.natija.taxminiy ? t('Tizim narxi, taxminiy') : t('Tizim narxi')) : tanlangan.manba === 'taxminiy' ? t('Taxminiy narx') : t('Narx')}</span>
            {(yakuniy != null || !tn.faol) && <b className="dz-narx mt-1 block" data-testid="narx">{yakuniy != null ? <><FmtN val={yakuniy} /> <span className="dz-narx__birlik">UZS · {t('QQS siz')}</span></> : '—'}</b>}
          </div>
          {kompaniyaId > 0 && masofa && <TarifVariantlar kompaniyaId={kompaniyaId} km={masofa.km} tonna={sonOl(tonna) ?? null} daqiqa={masofa.daqiqa ?? null} />}
          {tn.faol && <TizimNarxi h={tn} kmQolda={masofa?.manba === 'qolda'} qolda={tanlangan.manba === 'qolda'} onTizimga={() => setQatiy('')} onOzgardi={() => setTasdiq(false)} />}
          {!tn.faol && sababMatn && <div className="dz-izoh">{t('Sabab')}: {sababMatn}</div>}
          {!tn.faol && yakuniy == null && <div className="dz-izoh">{t('Narx hali yo‘q: {n}.', { n: narxYetishmaydi(baho, p2).map((x) => t(x)).join(', ') || t('ma’lumot yetishmaydi') })}</div>}
          {tanlangan.manba === 'taxminiy' && <div className="dz-izoh">{t('Bu taxminiy baho; yakuniy narxni o‘zingiz belgilaysiz.')}</div>}
          <select className={`${maydon} mt-1`} aria-label={t('Narx rejimi')} value={rejim} onChange={(e) => setRejim(e.target.value as 'qat_iy' | 'taklif')}>
            <option value="qat_iy">{t('Qat‘iy narx — birinchi qabul qilgan haydovchi')}</option>
            <option value="taklif">{t('Taklif so‘rash — haydovchilar narx aytadi')}</option>
          </select>
          {rejim === 'qat_iy' && <MoneyInput aria-label={t('Narx (QQS siz)')} placeholder={taxmin == null ? t('Narx (QQS siz) — o‘zingiz belgilang') : t('Narxni o‘zgartirish (QQS siz)')} value={qatiy} onValueChange={(v) => { setQatiy(v); setTasdiq(false); }} className={maydon} />}
          {rejim === 'taklif' && <div className="dz-izoh">{t('Taklif so‘rashda narxni haydovchilar aytadi; siz tanlaysiz.')}</div>}
          <p className="dz-izoh">{t('To‘lov platformada ushlanmaydi: to‘lov holati tomonlar o‘rtasida belgilanadi.')}</p>
        </section>
        {!tasdiq && <div className="dz-pastki"><p className="mb-2 mt-0 text-[13.5px] leading-5 text-text">{t('Obyekt «Qayerga (B)» da «Tanlash» orqali belgilanadi. Bu tugma avval narxni ko‘rsatib tasdiq so‘raydi; tasdiqlasangiz buyurtma yuk birjasida haydovchilarga ko‘rinadi.')}</p><button type="button" disabled={band} onClick={chaqir} className="dz-btn dz-btn--keng dz-btn--katta dz-btn--asosiy">{t('Mashina chaqirish')}</button></div>}
        {tasdiq && (
          <section role="dialog" aria-modal="false" aria-label={t('Buyurtmani tasdiqlang')} className="dz-pastki dz-pastki--panel dz-chiq !gap-4 !p-5">
            <h2 className="dz-sarlavha">{t('Buyurtmani tasdiqlang')}</h2>
            <div className="text-[16px] leading-6">{rejim === 'qat_iy'
              ? <><span className="sr-only">{t('Narx')}: </span><b className="dz-narx" data-testid="tasdiq-narx">{yakuniy != null ? <FmtN val={yakuniy} /> : '—'}</b> <span className="dz-izoh">UZS · {t('QQS siz')}</span></>
              : <b className="dz-sarlavha">{t('Narxni haydovchilar taklif qiladi')}</b>}</div>
            <YolChizigi a={a.nom || '—'} b={bekatlar.map((x) => x.nom || '—').join(' → ')} />
            <div className="dz-matn">{nom.trim()}{tonnaSon ? ` · ${tonnaSon} ${t('t')}` : ''}{hajmSon != null ? ` · ${hajmSon} ${t('m³')}` : ''}<span className="dz-izoh block">{t('Sana')}: {sanaDan || '—'}{vaqt ? ` · ${t('soat {n} gacha', { n: vaqt })}` : ''}</span></div>
            {sababMatn && <div className="dz-izoh">{t('Sabab')}: {sababMatn}</div>}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setTasdiq(false)} className="dz-btn !px-3">{t('O‘zgartirish')}</button>
              <button type="button" autoFocus disabled={band || !tayyor} onClick={() => void elonQil()} className="dz-btn dz-btn--asosiy !px-3">{t('Tasdiqlash')}</button>
            </div>
          </section>
        )}

        {yuklarim.length > 0 && (
          <section aria-label={t('Yuklarim')} className="dz-karta">
            <h2 className="dz-sarlavha mb-1">{t('Yuklarim')}</h2>
            <ul className="dz-royxat">{yuklarim.slice(0, 8).map((y) => <li key={y.id} className="flex items-center gap-1"><button type="button" onClick={() => setKuzat(y.id)} className={`dz-qator flex-1 text-left ${kuzat === y.id ? 'text-accent' : ''}`}><span className="dz-qator__o"><b className="block break-words text-[15px] font-semibold leading-5">{y.nom}</b><span className="dz-izoh">{y.a_nom ?? '—'} → {y.b_nom ?? '—'}</span></span><YukHolatBelgi holat={y.holat as YukHolat} /><ChevronRight size={18} className="shrink-0 text-text-mute" aria-hidden="true" /></button><button type="button" className="dz-btn dz-btn--doira dz-btn--kichik" title={t('Takrorlash')} aria-label={t('Takrorlash')} onClick={() => takrorla(y)}><RotateCcw aria-hidden="true" /></button></li>)}</ul>
          </section>
        )}
        {kuzat != null && <YukKuzatuv kompaniyaId={kompaniyaId} yukId={kuzat} a={kuzatNuqta(yuklarim.find((y) => y.id === kuzat), 'a_lat', 'a_lng', elonNuqta?.id === kuzat ? elonNuqta.a : undefined)} b={kuzatNuqta(yuklarim.find((y) => y.id === kuzat), 'b_lat', 'b_lng', elonNuqta?.id === kuzat ? elonNuqta.b : undefined)} />}
      </XaritaVaraq>
    </Sahifa>
  );
}
