/**
 * QulfProvider -- tizim darajasidagi ilova qulfi (bo'sh turish / yashirin varaq) + step-up tasdiq oynasi (STEP_UP_KERAK).
 * Sayt va Windows ilova (Tauri) uchun bir xil. Yoqilgan bo'lsa (PIN yoki biometrik sozlangan) -- N daqiqa harakatsiz qolsa to'liq ekran qulf.
 * Qulf holati localStorage'da saqlanadi: sahifani yangilash/yopib-ochish qulfni olib tashlamaydi.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { qulfSoz, tauriMi, type QulfHolatJavob } from './api';
import { interseptorOrnat } from './interseptor';
import { BOSH_STANDART_DAQ, biometrikIshlaydi, keyingiTekshiruvMs, muddatMs, qulfKerakmi, yangiSessiyami } from './mantiq';
import { QulfOyna } from './QulfOyna';
import { tizimdanChiq } from '../umumiy/kontekst/chiqish';
import { sessiyaOl } from '../lib/sessiya-holat';
import { qobiqOynaMi } from '../qobiq/reestr';
import { oraliqOtdimi } from '../lib/yagona-sorov';
import { menKeshTozala } from '../api/men-kesh';

const LS_OXIRGI = 'qulf.oxirgi';
const LS_QULF = 'qulf.qulf';
const LS_DAQ = 'qulf.daq';
const LS_YOQ = 'qulf.yoqilgan';
const LS_SESSIYA = 'qulf.sessiya';
const FAOLLIK_YOZISH_MS = 5000;
/** Qobiq asbob oynasi (iframe, o'z origin) ichidagi harakat: ota oynaga uzatiladi. */
const OYNA_FAOL_HODISA = 'qulf:faol';
/* Asbob oynasi shu ilovaning ichida: qulfni faqat OTA oyna boshqaradi (u oyna bilan birga hammasini yashiradi). */
const otaBoshqaradi = () => { try { return qobiqOynaMi() && window.parent.location.origin === window.location.origin; } catch { return false; } };
/** Fokusda holatni qayta o'qishning eng kam oralig'i (avval har fokusda: /api/sessiya + /api/qulf = t2_men_v1 + 3 qulf so'rovi). */
const QULF_FOKUS_MIN_MS = 120_000;

const lsOl = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsYoz = (k: string, v: string | null) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* xotira yopiq */ } };

type Ctx = { holat: QulfHolatJavob | null; yangila(): Promise<void>; qulfla(): void };
const QulfKontekst = createContext<Ctx>({ holat: null, yangila: async () => {}, qulfla: () => {} });
export const useQulf = () => useContext(QulfKontekst);

export function QulfProvider({ children }: { children: ReactNode }) {
  const [holat, setHolat] = useState<QulfHolatJavob | null>(null);
  const [qulflangan, setQulflangan] = useState<boolean>(() => lsOl(LS_QULF) === '1');
  const [tasdiq, setTasdiq] = useState<{ usullar: string[] } | null>(null);
  const kutish = useRef<((ok: boolean) => void)[]>([]);
  const oxirgiFaol = useRef<number>(Number(lsOl(LS_OXIRGI)) || Date.now());
  const yashirinBoshi = useRef<number | null>(null);
  const yozilgan = useRef(0);
  const sessiyaBoshi = useRef<number | null>(null);
  const tekshirRef = useRef<() => boolean>(() => false);

  const kalitlar = holat?.kalitlar ?? [];
  const webauthnBor = biometrikIshlaydi({
    pinBor: !!holat?.pin_bor, webauthnKalit: kalitlar.some((k) => k.tur === 'webauthn'), rpId: holat?.rp_id, hostname: typeof location !== 'undefined' ? location.hostname : '',
    tauri: tauriMi(), webauthnMavjud: typeof window !== 'undefined' && !!window.PublicKeyCredential && !!navigator.credentials?.get,
  });
  /* Holat yuklanguncha oxirgi ma'lum qiymatdan (localStorage) foydalanamiz: sahifa yangilanganda kontent bir lahza ham ochilib qolmasin. */
  /* Qulf FAQAT PIN bor bo'lsa yoqiladi (PINsiz biometrik zaxirasiz tutib qo'yadi). Server qulf_yoqilgan: global o'chirgich (QULF_YOQILGAN=0), kompaniya siyosati 'off', PIN boshqa kalit bilan yozilgani. */
  const yoqilganHolat = holat ? (holat.ok && (holat.qulf_yoqilgan ?? (!!holat.pin_bor && !holat.pin_kalit_boshqa))) : lsOl(LS_YOQ) === '1';
  const oynaIchida = otaBoshqaradi();
  const yoqilgan = yoqilganHolat && !oynaIchida;
  const daq = holat?.bosh_vaqt_daq ?? (Number(lsOl(LS_DAQ)) || BOSH_STANDART_DAQ);

  const oxirgiHolat = useRef(0);
  const kirgan = useRef(false);
  const yangiSessiya = useRef(false);
  const yangila = useCallback(async () => {
    const yangiKirish = yangiSessiya.current; yangiSessiya.current = false;
    /* Ilova qulfi FAQAT kirgan foydalanuvchi uchun: kirmagan odam (ommaviy kirish sahifasi) uchun /api/qulf so'ralmaydi.
       Sessiya so'rovi qobiq/kirish sahifasi bilan BIRLASHADI (lib/sessiya-holat) — qo'shimcha yuk yo'q. */
    if (!kirgan.current) {
      const s = await sessiyaOl({ yangi: yangiKirish });
      /* Sessiya yo'q (chiqildi): kirish sahifasi ustida qulf qolib tutib qo'ymasin. LS_QULF tegilmaydi — boshqa varaq ochilib ketmaydi. */
      if (s.holat === 'yoq') { setHolat(null); lsYoz(LS_YOQ, null); setQulflangan(false); return; }
      if (s.holat === 'xato') return; // vaqtincha xato: oldingi holat saqlanadi
      kirgan.current = true;
    }
    const r = await qulfSoz<QulfHolatJavob>('holat');
    if (r.status === 401 || r.status === 501) { if (r.status === 401) kirgan.current = false; setHolat(null); lsYoz(LS_YOQ, null); setQulflangan(false); return; }
    if (!r.ok) return; // vaqtincha xato: oldingi holat saqlanadi
    /* Yangi kirish (server sessiya_iat saqlanganidan yangi): eski faollik vaqti va qulf bayrog'i yaroqsiz -- kirgan zahoti qulflanmasin. */
    if (typeof r.sessiya_iat === 'number') {
      sessiyaBoshi.current = r.sessiya_iat;
      if (yangiSessiyami(r.sessiya_iat, Number(lsOl(LS_SESSIYA)) || 0)) {
        lsYoz(LS_SESSIYA, String(r.sessiya_iat));
        const n = Date.now(); oxirgiFaol.current = n; yashirinBoshi.current = null; lsYoz(LS_OXIRGI, String(n)); lsYoz(LS_QULF, null); setQulflangan(false);
      }
    }
    oxirgiHolat.current = Date.now();
    setHolat(r);
    lsYoz(LS_DAQ, String(r.bosh_vaqt_daq ?? BOSH_STANDART_DAQ));
    lsYoz(LS_YOQ, (r.qulf_yoqilgan ?? (r.pin_bor && !r.pin_kalit_boshqa)) ? '1' : null);
  }, []);

  const qulfla = useCallback(() => { lsYoz(LS_QULF, '1'); menKeshTozala(); setQulflangan(true); }, []);
  const ochish = useCallback(() => {
    oxirgiFaol.current = Date.now(); yashirinBoshi.current = null;
    lsYoz(LS_OXIRGI, String(oxirgiFaol.current)); lsYoz(LS_QULF, null);
    setQulflangan(false);
    const k = kutish.current; kutish.current = []; setTasdiq(null);
    k.forEach((f) => f(true)); // ochilish PIN/biometrik tasdiqi serverda ham tasdiq tokenini bergan
  }, []);

  // Boshlang'ich holat + sessiya o'zgarishi (kirish) + fokus
  useEffect(() => {
    void yangila();
    /* Fokus: holat (/api/qulf + /api/sessiya) shu oraliqdan keyin qayta o'qiladi (KAM-SOROV); kirish/PIN o'zgarishi (`qulf:yangila`, qo'lda yangila) — darhol. */
    const f = () => { if (document.visibilityState === 'visible' && oraliqOtdimi(oxirgiHolat.current, Date.now(), QULF_FOKUS_MIN_MS)) void yangila(); };
    window.addEventListener('focus', f);
    const kirdi = () => { yangiSessiya.current = true; void yangila(); }; // kirish tugadi: sessiya keshini o'tkazib qayta o'qiymiz
    window.addEventListener('qulf:yangila', kirdi);
    return () => { window.removeEventListener('focus', f); window.removeEventListener('qulf:yangila', kirdi); };
  }, [yangila]);

  // Step-up interseptori
  useEffect(() => {
    function sora(usullar: string[]) {
      return new Promise((resolve: (value: boolean) => void) => { kutish.current.push(resolve); setTasdiq({ usullar }); });
    }
    return interseptorOrnat(sora);
  }, []);

  const muddatRef = useRef(muddatMs(daq));
  muddatRef.current = muddatMs(daq);

  // Faollik kuzatuvi
  useEffect(() => {
    const faol = () => {
      const n = Date.now();
      /* Muddat o'tib bo'lgan (uyqu/to'xtab qolgan taymer): harakat qulfni «tiriltirmaydi», avval tekshiriladi. */
      if (n - oxirgiFaol.current >= muddatRef.current && tekshirRef.current()) return;
      oxirgiFaol.current = n;
      if (n - yozilgan.current > FAOLLIK_YOZISH_MS) { yozilgan.current = n; lsYoz(LS_OXIRGI, String(n)); }
      if (otaBoshqaradi()) { try { window.parent.dispatchEvent(new Event(OYNA_FAOL_HODISA)); } catch { /* ota yopilgan */ } }
    };
    window.addEventListener(OYNA_FAOL_HODISA, faol);
    const hodisalar: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'pointermove'];
    hodisalar.forEach((h) => window.addEventListener(h, faol, { passive: true }));
    return () => { window.removeEventListener(OYNA_FAOL_HODISA, faol); hodisalar.forEach((h) => window.removeEventListener(h, faol)); };
  }, []);

  // Qulflash qarori: taymer + varaq ko'rinishi + ochilishdagi tekshiruv
  useEffect(() => {
    if (!yoqilgan) { tekshirRef.current = () => false; return; }
    const tekshir = () => {
      /* Faollik BARCHA varaq va asbob oynalari bo'yicha bitta: aks holda eskirgan varaq ishlab turgan odamni qulflab qo'yardi. */
      const boshqa = Number(lsOl(LS_OXIRGI)) || 0;
      const yashirin = yashirinBoshi.current == null ? null : Math.max(yashirinBoshi.current, boshqa);
      const kerak = qulfKerakmi({ yoqilgan, oxirgiFaol: Math.max(oxirgiFaol.current, boshqa), yashirinBoshi: yashirin, hozir: Date.now(), daqiqa: daq, sessiyaBoshi: sessiyaBoshi.current });
      if (kerak) qulfla();
      return kerak;
    };
    tekshirRef.current = tekshir;
    const korinish = () => {
      if (document.visibilityState === 'hidden') yashirinBoshi.current = Date.now();
      else { tekshir(); yashirinBoshi.current = null; }
    };
    document.addEventListener('visibilitychange', korinish);
    tekshir();
    const iv = window.setInterval(tekshir, Math.min(15_000, keyingiTekshiruvMs(oxirgiFaol.current, Date.now(), daq)));
    return () => { document.removeEventListener('visibilitychange', korinish); window.clearInterval(iv); };
  }, [yoqilgan, daq, qulfla]);

  /* Varaqlar bir xil: birida qulflansa hammasi qulflanadi; PIN bilan ochilsa (o'sha sessiya) qolganlari ham ochiladi. */
  useEffect(() => {
    const f = (e: StorageEvent) => {
      if (e.key !== LS_QULF) return;
      if (e.newValue === '1') { setQulflangan(true); return; }
      if (sessiyaBoshi.current != null && Number(lsOl(LS_SESSIYA)) === sessiyaBoshi.current) { oxirgiFaol.current = Date.now(); yashirinBoshi.current = null; setQulflangan(false); }
    };
    window.addEventListener('storage', f);
    return () => window.removeEventListener('storage', f);
  }, []);

  // Qulf paytida kontent yashiriladi: ildiz inert (klaviatura/ekran o'quvchi ham yetmaydi)
  useEffect(() => {
    const root = document.getElementById('root'); if (!root) return;
    if (!(qulflangan && yoqilgan)) { root.removeAttribute('inert'); root.style.visibility = ''; return; }
    root.setAttribute('inert', ''); root.style.visibility = 'hidden';
    /* Ochiq qolgan oynalar (body portallari) ham klaviaturadan yopiladi; holati (saqlanmagan shakl) o'z joyida qoladi. */
    const boshqalar = Array.from(document.body.children).filter((el) => el !== root && !el.matches('[data-qulf]') && !el.querySelector('[data-qulf]') && !el.hasAttribute('inert'));
    boshqalar.forEach((el) => el.setAttribute('inert', ''));
    return () => { root.removeAttribute('inert'); root.style.visibility = ''; boshqalar.forEach((el) => el.removeAttribute('inert')); };
  }, [qulflangan, yoqilgan]);

  // Qulf bayrog'i bor, lekin PIN endi yo'q (o'chirilgan): qulfni olib tashlaymiz
  useEffect(() => { if (!oynaIchida && holat && !yoqilgan && qulflangan) ochish(); }, [oynaIchida, holat, yoqilgan, qulflangan, ochish]);

  /* Xavfsizlik klapani: server PIN_YOQ / 501 / PIN_KALIT_BOSHQA / kutilmagan xato desa, qulf foydalanuvchini tutib qolmasin -- eski bayroqni tozalab, ochamiz va holatni qayta o'qiymiz. */
  const tutilgan = useCallback(() => { lsYoz(LS_YOQ, null); ochish(); void yangila(); }, [ochish, yangila]);
  const bekor = useCallback(() => { const k = kutish.current; kutish.current = []; setTasdiq(null); k.forEach((f) => f(false)); }, []);
  const qiymat = useMemo(() => ({ holat, yangila, qulfla }), [holat, yangila, qulfla]);

  return (
    <QulfKontekst.Provider value={qiymat}>
      {children}
      {yoqilgan && qulflangan && (
        <QulfOyna rejim="qulf" pinBor={holat ? !!holat.pin_bor : true} biometrik={webauthnBor} onOchildi={ochish} pinUzunlik={holat?.pin_uzunlik} qolganUrinish={holat?.qolgan_urinish} qolganSoniya={holat?.qolgan_soniya} onTutilgan={tutilgan} onChiqish={() => { void tizimdanChiq(); }} />
      )}
      {tasdiq && !(qulflangan && yoqilgan) && (
        <QulfOyna rejim="tasdiq" pinBor={tasdiq.usullar.includes('pin')} biometrik={webauthnBor} usullar={tasdiq.usullar} onOchildi={ochish} onBekor={bekor} onTutilgan={bekor} pinUzunlik={holat?.pin_uzunlik} qolganUrinish={holat?.qolgan_urinish} qolganSoniya={holat?.qolgan_soniya} />
      )}
    </QulfKontekst.Provider>
  );
}
