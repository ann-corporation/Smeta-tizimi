/**
 * Darvoza ekranining holati: server javobi + telefondagi navbat. Aloqa yo'q bo'lsa oxirgi saqlangan ko'rinish ochiladi va yozish davom etadi.
 * Doimiy so'rov (polling) yo'q: ochilganda, ekranga qaytganda, aloqa tiklanganda va yozuvdan keyin yangilanadi; taymer faqat yuborilmagan yozuv bo'lsa.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { darvozaOl, serverSoatFarqi } from '../../api/t2-darvoza';
import { kechikish } from '../../lib/qayta-urinish';
import { keshOqi, keshYoz, type NavbatOmbor, type NavbatYozuv } from '../../lib/usta/navbat';
import { birlashtir, kunniYangila, toshkentKuni } from '../../lib/darvoza/mantiq';
import { darvozaYubor, kunXatoNavbati, ombor as omborOch, ozimniki, yangiNavbatYozuvi } from '../../lib/darvoza/navbat';
import type { DarvozaHolat, DarvozaObyekt, YangiYozuv } from '../../lib/darvoza/tur';

type Kesh = { vaqt: number; holat: DarvozaHolat | null; royxat: DarvozaObyekt[] | null };
export type Foto = { blob: Blob; operationId: string; kalit: { r2Kalit: string; sha256: string } | null };
/** Zaif internetda shuncha kutilgach saqlangan ko'rinish ochiladi (javob kelsa — yangisi bilan almashadi). */
const KUTISH_MS = 3_000;
export type Amal = () => Promise<void>;
export type Yozish = (y: YangiYozuv, foto?: Foto | null) => Promise<void>;
export type XavfYozish = (obyektId: number, matn: string, foto: Foto | null) => Promise<void>;
export type Javob = Promise<{ ok: boolean; code?: string }>;

/** Telefondagi navbat: yozish, yuborish, rad etilganlar. `ketdi` — kamida bittasi yuborilgach (ro'yxatni yangilash uchun). */
export function useDarvozaNavbat(kid: number | null, uid: number | null, ketdi?: () => Promise<void>) {
  const [onlayn, setOnlayn] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [navbat, setNavbat] = useState<NavbatYozuv[]>([]);
  const ombor = useRef<NavbatOmbor | null>(null);
  ombor.current ??= omborOch();
  const ketdiRef = useRef(ketdi);
  useEffect(() => { ketdiRef.current = ketdi; }, [ketdi]);

  const navbatOqi = useCallback(async () => {
    if (uid == null) return;
    setNavbat((await ombor.current!.hammasi()).filter((y) => ozimniki(y, uid) && y.kompaniyaId === kid));
  }, [uid, kid]);
  const yubor = useCallback(async () => {
    if (uid == null) return;
    const h = await darvozaYubor(ombor.current!, uid);
    if (h.yuborildi > 0) await ketdiRef.current?.();
    await navbatOqi();
  }, [uid, navbatOqi]);

  useEffect(() => { void navbatOqi().then(() => yubor()); }, [navbatOqi, yubor]);
  useEffect(() => {
    const on = () => { setOnlayn(true); void yubor(); }; const off = () => setOnlayn(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, [yubor]);
  const kutmoqda = navbat.filter((y) => !y.xato).length;
  /* Har muvaffaqiyatsiz urinishdan keyin uzoqroq kutiladi (15 soniyadan 15 daqiqagacha); internet qaytsa, ekran ochilsa yoki yangi yozuv qo'shilsa — darhol. */
  useEffect(() => {
    if (!kutmoqda) return;
    let id: ReturnType<typeof setTimeout>; let n = 1; let faol = true;
    const keyingi = () => { id = setTimeout(() => void yubor().finally(() => { n++; if (faol) keyingi(); }), kechikish(n)); };
    keyingi();
    return () => { faol = false; clearTimeout(id); };
  }, [kutmoqda, yubor]);

  const yoz = useCallback(async (oid: number, yozuv: YangiYozuv, foto?: Foto | null) => {
    if (kid == null || uid == null) return;
    const y = yangiNavbatYozuvi({ kompaniyaId: kid, obyektId: oid, aktorId: uid, yozuv, foto: foto?.blob });
    /* Rasm yozayotgan paytda yuklanib bo'lgan bo'lsa — qayta yuborilmaydi. */
    if (foto) y.fotoOperationId = foto.operationId;
    if (foto?.kalit) { y.payload.foto_r2 = foto.kalit.r2Kalit; y.payload.foto_sha256 = foto.kalit.sha256; y.foto = null; }
    await ombor.current!.qosh(y);
    await navbatOqi();
    void yubor();
  }, [kid, uid, navbatOqi, yubor]);
  /** Ishchi: shu kun noto'g'ri yozilgan (tabel yurituvchiga xabar). */
  const kunXato = useCallback(async (sana: string, matn: string) => {
    if (kid == null || uid == null) return;
    await ombor.current!.qosh(kunXatoNavbati({ kompaniyaId: kid, aktorId: uid, sana, matn }));
    await navbatOqi();
    void yubor();
  }, [kid, uid, navbatOqi, yubor]);
  const ochir = useCallback(async (id: string) => { await ombor.current!.ochir(id); await navbatOqi(); }, [navbatOqi]);
  const qayta = useCallback(async (y: NavbatYozuv) => { await ombor.current!.yangila({ ...y, xato: null, urinish: 0 }); await navbatOqi(); void yubor(); }, [navbatOqi, yubor]);
  return { onlayn, navbat, kutmoqda, rad: navbat.filter((y) => !!y.xato), yoz, kunXato, ochir, qayta, yubor };
}

export function useDarvoza(kid: number | null, uid: number | null, obyektId: number | null, kun: string | null = null) {
  const [holat, setHolat] = useState<DarvozaHolat | null>(null);
  const [royxat, setRoyxat] = useState<DarvozaObyekt[] | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [eski, setEski] = useState<number | null>(null);
  const [yuklanmoqda, setYuklanmoqda] = useState(true);
  const [hozir, setHozir] = useState(() => Date.now() + serverSoatFarqi());
  const soni = useRef(0); const tugadi = useRef(0);
  useEffect(() => { const id = setInterval(() => setHozir(Date.now() + serverSoatFarqi()), 60_000); return () => clearInterval(id); }, []);

  const ol = useCallback(async () => {
    if (kid == null || uid == null) return;
    const men = ++soni.current; const kalit = `darvoza:${kid}:${uid}:${obyektId ?? 'uy'}`;
    /* Internet bor-u, sekin: qorovul bo'sh ekranga qarab turmasin. */
    const sekin = kun == null ? setTimeout(() => void keshOqi<Kesh>(kalit).then((k) => {
      if (!k || men !== soni.current || tugadi.current === men) return;
      setHolat((h) => (h && (obyektId == null || h.obyekt.id === obyektId) ? h : k.holat)); setRoyxat((x) => x ?? k.royxat); setEski((e) => e ?? k.vaqt); setYuklanmoqda(false);
    }), KUTISH_MS) : undefined;
    const r = await darvozaOl(kid, obyektId, kun);
    clearTimeout(sekin); tugadi.current = Math.max(tugadi.current, men);
    if (men !== soni.current) return;
    setHozir(Date.now() + serverSoatFarqi());
    if (r.ok) {
      const h = r.natija.t === 'obyekt' ? r.natija.holat : null; const ro = r.natija.t === 'royxat' ? r.natija.obyektlar : null;
      setHolat(h); setRoyxat(ro); setXato(null); setEski(null);
      if (kun == null) void keshYoz(kalit, { vaqt: Date.now(), holat: h, royxat: ro } satisfies Kesh);
    } else {
      setXato(r.code);
      const k = kun == null ? await keshOqi<Kesh>(kalit) : null;
      if (men !== soni.current) return;
      if (k && r.code !== 'PERMISSION_DENIED' && r.code !== 'OBYEKT_DOIRA') { setHolat(k.holat); setRoyxat(k.royxat); setEski(k.vaqt); } else { setHolat(null); setRoyxat(null); }
    }
    setYuklanmoqda(false);
  }, [kid, uid, obyektId, kun]);

  const n = useDarvozaNavbat(kid, uid, ol);
  useEffect(() => { setYuklanmoqda(true); void ol(); }, [ol]);
  useEffect(() => {
    const qaytdi = () => { if (document.visibilityState === 'visible') void ol(); };
    window.addEventListener('online', qaytdi); document.addEventListener('visibilitychange', qaytdi);
    return () => { window.removeEventListener('online', qaytdi); document.removeEventListener('visibilitychange', qaytdi); };
  }, [ol]);
  const { navbat } = n;
  const bugun = toshkentKuni(hozir);
  const birga = useMemo(() => (holat ? birlashtir(kun == null ? kunniYangila(holat, hozir) : holat, navbat) : null), [holat, navbat, kun, hozir]);
  /* Ekran ochiq turganda kun almashsa — yangi kun serverdan olinadi. */
  const kunRef = useRef(bugun);
  useEffect(() => { if (kunRef.current !== bugun) { kunRef.current = bugun; void ol(); } }, [bugun, ol]);
  return { ...n, holat: birga, royxat, xato, eski, yuklanmoqda, hozir, yangila: ol };
}
