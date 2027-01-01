/**
 * Geodezist ekranining holati: server javobi (yoki aloqa yo'q bo'lsa oxirgi saqlangan ko'rinish), telefondagi navbat va tugallanmagan qoralamalar.
 * Doimiy so'rov yo'q: ochilganda, ekranga qaytganda, aloqa tiklanganda va yozuvdan keyin yangilanadi; taymer faqat yuborilmagan yozuv bo'lsa.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { geodezistRejaOl } from '../../api/t2-quruvchi';
import { SIFAT_XATO, sbOqish } from '../../api/t2-sifat';
import { geodezistOqi } from '../../lib/quruvchi/geodezist';
import { geodezistYubor, OSHGAN, ombor as omborOch, yangiGeodezYozuvi, yukOl, type GeodezYuk } from '../../lib/quruvchi/geodezist-navbat';
import type { GeodezTur, NavbatGrafik } from '../../lib/quruvchi/sifat';
import { keshOqi, keshYoz, type NavbatOmbor, type NavbatYozuv } from '../../lib/usta/navbat';
import type { GeoYuk, SaqlashNatija } from './geodezist-turlar';
import type { FormaBoshi } from './sifat-korinish';

const QAYTA_MS = 30_000;
export type OchiqForma = { kalit: string; shakl: 'sxema' | 'geodez'; tur: GeodezTur; aosrId: number | null; qatorId: number | null; ish: string | null };
export type Qoralama = { och: OchiqForma; holat: FormaBoshi; vaqt: number };

export function useGeodezist(kid: number | null, uid: number | null, tanlangan: number | null) {
  const [xom, setXom] = useState<unknown>(null);
  const [xato, setXato] = useState<{ yoq: boolean; matn: string } | null>(null);
  const [eski, setEski] = useState<number | null>(null);
  const [yuklanmoqda, setYuklanmoqda] = useState(true);
  const [reja, setReja] = useState<NavbatGrafik[] | null>(null);
  const [onlayn, setOnlayn] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [navbat, setNavbat] = useState<NavbatYozuv[]>([]);
  const [qoralamalar, setQoralamalar] = useState<Record<string, Qoralama>>({});
  const soni = useRef(0);
  const ombor = useRef<NavbatOmbor | null>(null); ombor.current ??= omborOch();
  const malumot = useMemo(() => geodezistOqi(xom), [xom]);
  const obyektId = malumot?.obyekt?.id ?? null;

  const ol = useCallback(async () => {
    if (kid == null || uid == null) return;
    const men = ++soni.current; const kalit = `geodezist:${kid}:${uid}:${tanlangan ?? 'uy'}`;
    const r = await sbOqish('aosr_ijro_geodezist_v1', kid, tanlangan);
    if (men !== soni.current) return;
    const rad = r.ok ? (r.natija as { ok?: unknown; code?: unknown } | null) : null;
    if (r.ok && geodezistOqi(r.natija)) { setXom(r.natija); setXato(null); setEski(null); void keshYoz(kalit, { vaqt: Date.now(), xom: r.natija }); }
    else {
      const code = r.ok ? String(rad?.code ?? '') : r.code ?? '';
      setXato({ yoq: !r.ok && r.yoq, matn: SIFAT_XATO[code] ?? (r.ok ? 'Geodezist ma’lumoti kutilgan shaklda emas' : r.yoq ? 'Geodezist ekrani serverda hali yoqilmagan. Yoqilgach shu yerda ochiladi.' : code === 'NETWORK' ? 'Internet yo‘q yoki server javob bermadi.' : r.sabab) });
      /* Ruxsat yoki biriktirish olingan bo'lsa eski ma'lumot ko'rsatilmaydi. */
      const k = r.ok || code === 'PERMISSION_DENIED' ? null : await keshOqi<{ vaqt: number; xom: unknown }>(kalit);
      if (men !== soni.current) return;
      setXom(k?.xom ?? null); setEski(k?.vaqt ?? null);
    }
    setYuklanmoqda(false);
  }, [kid, uid, tanlangan]);

  const navbatOqi = useCallback(async () => {
    if (uid == null) return;
    setNavbat((await ombor.current!.hammasi()).filter((y) => yukOl(y).aktorId === uid && y.kompaniyaId === kid));
  }, [uid, kid]);
  const yubor = useCallback(async () => {
    if (uid == null) return;
    const h = await geodezistYubor(ombor.current!, uid);
    if (h.yuborildi > 0) await ol();
    await navbatOqi();
  }, [uid, navbatOqi, ol]);

  useEffect(() => { setYuklanmoqda(true); void ol(); }, [ol]);
  useEffect(() => { void navbatOqi().then(() => yubor()); }, [navbatOqi, yubor]);
  useEffect(() => {
    if (kid == null || obyektId == null) return;
    let b = false; setReja(null);
    void geodezistRejaOl(kid, obyektId).then((r) => { if (!b) setReja(r.ok ? r.qatorlar : null); });
    return () => { b = true; };
  }, [kid, obyektId]);
  useEffect(() => {
    const on = () => { setOnlayn(true); void yubor(); void ol(); }; const off = () => setOnlayn(false);
    const qaytdi = () => { if (document.visibilityState === 'visible') void ol(); };
    window.addEventListener('online', on); window.addEventListener('offline', off); document.addEventListener('visibilitychange', qaytdi);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); document.removeEventListener('visibilitychange', qaytdi); };
  }, [yubor, ol]);
  const kutmoqda = navbat.filter((y) => !y.xato);
  const kutmoqdaSoni = kutmoqda.length;
  useEffect(() => { if (!kutmoqdaSoni) return; const i = setInterval(() => void yubor(), QAYTA_MS); return () => clearInterval(i); }, [kutmoqdaSoni, yubor]);

  /* Qoralamalar: har shakl (ish + tur) uchun bittadan; fayl ham shu qurilmada saqlanadi. */
  const qKalit = kid != null && uid != null && obyektId != null ? `geodezist-qoralama:${kid}:${uid}:${obyektId}` : null;
  const qRef = useRef<Record<string, Qoralama>>({});
  useEffect(() => {
    qRef.current = {}; setQoralamalar({}); if (!qKalit) return;
    let b = false; void keshOqi<Record<string, Qoralama>>(qKalit).then((q) => { if (!b && q) { qRef.current = q; setQoralamalar(q); } });
    return () => { b = true; };
  }, [qKalit]);
  const qoralamaYoz = useCallback((kalit: string, q: Qoralama | null) => {
    if (!qKalit) return;
    const n = { ...qRef.current }; if (q) n[kalit] = q; else delete n[kalit];
    qRef.current = n; setQoralamalar(n); void keshYoz(qKalit, n);
  }, [qKalit]);

  /** Avval telefonga, keyin serverga. Natija: ketdimi, telefonda turibdimi yoki server rad etdimi. */
  const yoz = useCallback(async (oid: number, yuk: Omit<GeodezYuk, 'aktorId'>, fayl: File | null, onYozuv?: (id: string) => void): Promise<'ketdi' | 'telefonda' | 'rad'> => {
    if (kid == null || uid == null) return 'telefonda';
    const y = yangiGeodezYozuvi({ kompaniyaId: kid, obyektId: oid, yuk: { ...yuk, aktorId: uid } as GeodezYuk, fayl });
    onYozuv?.(y.id);
    await ombor.current!.qosh(y);
    const holat = async () => (await ombor.current!.hammasi()).find((x) => x.id === y.id);
    await yubor();
    let h = await holat();
    if (h && !h.xato && h.urinish === 0 && navigator.onLine) { await yubor(); h = await holat(); } /* boshqa yuborish ketayotgan bo'lsa bu yozuv unga kirmagan */
    return !h ? 'ketdi' : h.xato ? 'rad' : 'telefonda';
  }, [kid, uid, yubor]);
  const ochir = useCallback(async (id: string) => { await ombor.current!.ochir(id); await navbatOqi(); }, [navbatOqi]);
  const qayta = useCallback(async (y: NavbatYozuv) => { await ombor.current!.yangila({ ...y, xato: null, urinish: 0, birinchiXato: undefined }); await navbatOqi(); void yubor(); }, [navbatOqi, yubor]);

  /** Hajm va cho'kish bo'limlari uchun: rad sababi shu zahoti shaklga qaytadi, yozuv rad ro'yxatida turib qolmaydi. */
  const bolimYoz = useCallback(async (oid: number, y: GeoYuk, fayl: File | null): Promise<SaqlashNatija> => {
    let id = '';
    const r = await yoz(oid, { ...y, aosrId: null, qatorId: null, ish: null, navbatKaliti: `${y.shakl}:${oid}` } as Omit<GeodezYuk, 'aktorId'>, fayl, (x) => { id = x; });
    if (r === 'telefonda') return { t: 'telefonda' };
    if (r === 'ketdi') { const oshgan = OSHGAN.get(id); OSHGAN.delete(id); return { t: 'ketdi', oshgan }; }
    const xato = (await ombor.current!.hammasi()).find((x) => x.id === id)?.xato ?? 'Saqlanmadi'; await ombor.current!.ochir(id); await navbatOqi();
    return { t: 'rad', xato };
  }, [yoz, navbatOqi]);

  const joriy = navbat.filter((y) => y.obyektId === obyektId);
  return { malumot, xato, eski, yuklanmoqda, reja, onlayn, navbat: joriy, kutmoqda, rad: navbat.filter((y) => !!y.xato), qoralamalar, qoralamaYoz, yoz, bolimYoz, ochir, qayta, yubor, yangila: ol };
}
