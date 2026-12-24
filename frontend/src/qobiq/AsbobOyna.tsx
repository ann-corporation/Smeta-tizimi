/**
 * Asbob oynasi: mavjud /admin sahifasi Qobiqning o'ng oynasida ochiladi (sahifa qayta yozilmaydi). Oxirgi 3 ta ochilgan oyna
 * XOTIRADA saqlanadi (OynaXotira): tablar orasida qaytganda qayta yuklanmaydi. Oyna yuklanguncha asbob nomi yozilgan skelet turadi.
 * Oyna ichida havola bosilsa ota /q/a/... manzilini yangilaydi (postMessage) — ota manzili oyna aytgan manzilga teng bo'lsa QAYTA yuklanmaydi.
 */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { t } from '../i18n/til';
import { QOBIQ_OYNA_NOMI } from './reestr';
import { oynagaYolYubor, xabardanQobiqYol } from './oynaXabar';

export const OYNA_MAX = 3;

type Elem = { manzil: string; sarlavha?: string };
type Yozuv = { id: number; kompKey: string; manzil: string; joriy: string; sarlavha: string; yuklandi: boolean; tegdi: number };
type Rect = { l: number; t: number; w: number; h: number };
type Ctx = { korsat(e: Elem | null): void; slot(el: HTMLElement | null): void };

const OynaKontekst = createContext<Ctx | null>(null);

const yolQismi = (m: string) => m.split('?')[0];

/** Sof: yangi so'rov uchun yozuv topish/qo'shish; OYNA_MAX dan oshsa eng eski (faoldan boshqa) chiqariladi.
 *  Yuklangan oynada shu sahifa ochiq bo'lsa (faqat `?…` farq qiladi, masalan «+» → `?yangi=1`), yangi oyna ochilmaydi:
 *  `yonalt` — oyna ichida (qayta yuklamasdan) shu manzilga o'tish kerak. */
export function oynaXotiraYangila(royxat: readonly Yozuv[], kompKey: string, e: Elem, hozir: number, keyingiId: number): { royxat: Yozuv[]; faolId: number; yonalt: string | null } {
  const joriy = royxat.filter((y) => y.kompKey === kompKey);
  const bor = joriy.find((y) => y.joriy === e.manzil)
    ?? joriy.find((y) => y.yuklandi && yolQismi(y.joriy) === yolQismi(e.manzil))
    ?? joriy.find((y) => y.manzil === e.manzil);
  if (bor) {
    const yonalt = bor.joriy !== e.manzil && bor.yuklandi ? e.manzil : null;
    return { royxat: joriy.map((y) => (y.id === bor.id ? { ...y, tegdi: hozir, joriy: yonalt ?? y.joriy } : y)), faolId: bor.id, yonalt };
  }
  const yangi: Yozuv = { id: keyingiId, kompKey, manzil: e.manzil, joriy: e.manzil, sarlavha: e.sarlavha ?? '', yuklandi: false, tegdi: hozir };
  const qoldi = [...joriy].sort((a, b) => b.tegdi - a.tegdi).slice(0, OYNA_MAX - 1);
  return { royxat: [...qoldi, yangi], faolId: yangi.id, yonalt: null };
}

export function OynaXotira({ children }: { children: ReactNode }) {
  const k = useKompaniya();
  const navigate = useNavigate();
  const kompKey = k.globalRejim ? 'g' : String(k.joriyId ?? '');
  const [royxat, setRoyxat] = useState<Yozuv[]>([]);
  const [faolId, setFaolId] = useState<number | null>(null);
  const [slotEl, setSlotEl] = useState<HTMLElement | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const idSon = useRef(0);
  const quti = useRef<HTMLDivElement>(null);
  const oynalar = useRef(new Map<number, HTMLIFrameElement>());

  const korsat = useCallback((e: Elem | null) => {
    if (!e) { setFaolId(null); return; }
    const n = oynaXotiraYangila(royxatRef.current, kompKey, e, Date.now(), idSon.current + 1);
    if (n.faolId > idSon.current) idSon.current = n.faolId;
    royxatRef.current = n.royxat;
    setRoyxat(n.royxat);
    setFaolId(n.faolId);
    if (n.yonalt) oynagaYolYubor(oynalar.current.get(n.faolId)?.contentWindow ?? null, n.yonalt);
  }, [kompKey]);
  const royxatRef = useRef<Yozuv[]>([]);
  const faolRef = useRef<number | null>(null);
  faolRef.current = faolId;
  royxatRef.current = royxat;

  useEffect(() => { royxatRef.current = []; setRoyxat([]); setFaolId(null); }, [kompKey]);

  const olch = useCallback(() => {
    if (!slotEl || !quti.current) { setRect(null); return; }
    const a = slotEl.getBoundingClientRect(), b = quti.current.getBoundingClientRect();
    setRect((eski) => {
      const yangi = { l: a.left - b.left, t: a.top - b.top, w: a.width, h: a.height };
      return eski && eski.l === yangi.l && eski.t === yangi.t && eski.w === yangi.w && eski.h === yangi.h ? eski : yangi;
    });
  }, [slotEl]);
  useLayoutEffect(() => {
    olch();
    if (!slotEl || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(olch);
    ro.observe(slotEl); if (quti.current) ro.observe(quti.current);
    window.addEventListener('resize', olch);
    return () => { ro.disconnect(); window.removeEventListener('resize', olch); };
  }, [slotEl, olch, faolId]);

  /* Oyna ichidagi havola: ota manzilini yangilaydi; yozuvning `joriy` manzili yangilanadi (qayta yuklash yo'q). */
  useEffect(() => {
    const f = (e: MessageEvent) => {
      const qy = xabardanQobiqYol(e.data, e.origin, window.location.origin);
      if (!qy) return;
      const [yol, qidiruv = ''] = qy.split('?');
      const yangi = '/admin/' + yol.slice('/q/a/'.length) + (qidiruv ? `?${qidiruv}` : '');
      let manba: Yozuv | undefined;
      for (const [id, w] of oynalar.current) if (w.contentWindow === e.source) manba = royxatRef.current.find((y) => y.id === id);
      if (manba && manba.joriy === yangi) return;
      if (manba) setRoyxat((r) => r.map((y) => (y.id === manba!.id ? { ...y, joriy: yangi } : y)));
      if (manba && manba.id !== faolRef.current) return;
      /* replace: oyna ichidagi o'tish tarixga allaqachon yozilgan; push takror yozuv ochib, brauzer Orqaga tugmasini boshqa sahifaga olib ketardi. */
      navigate(qy, { replace: true });
    };
    window.addEventListener('message', f);
    return () => window.removeEventListener('message', f);
  }, [navigate]);

  const yuklandi = (y: Yozuv) => {
    setRoyxat((r) => r.map((x) => (x.id === y.id ? { ...x, yuklandi: true } : x)));
  };

  const ctx = useMemo<Ctx>(() => ({ korsat, slot: setSlotEl }), [korsat]);
  const faol = royxat.find((y) => y.id === faolId) ?? null;
  return (
    <OynaKontekst.Provider value={ctx}>
      <div ref={quti} className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        {children}
        {royxat.map((y) => {
          const korinadi = y.id === faolId && !!rect;
          return (
            <iframe
              key={y.id}
              ref={(el) => { if (el) oynalar.current.set(y.id, el); else oynalar.current.delete(y.id); }}
              name={QOBIQ_OYNA_NOMI}
              src={y.manzil}
              title={y.sarlavha || t('Asbob')}
              data-testid="qobiq-asbob-oyna"
              data-faol={y.id === faolId ? '1' : '0'}
              onLoad={() => yuklandi(y)}
              className="absolute border-0 bg-bg"
              style={korinadi && rect ? { left: rect.l, top: rect.t, width: rect.w, height: rect.h } : { display: 'none' }}
            />
          );
        })}
        {faol && !faol.yuklandi && rect && (
          <div role="status" data-testid="qobiq-oyna-skelet" className="pointer-events-none absolute flex flex-col gap-3 bg-bg p-6"
            style={{ left: rect.l, top: rect.t, width: rect.w, height: rect.h }}>
            <p className="text-base font-medium text-text-dim">{faol.sarlavha || t('Asbob')} · {t('Yuklanmoqda…')}</p>
            <div className="h-8 w-1/2 animate-pulse rounded bg-surface-2" /><div className="h-24 w-full animate-pulse rounded bg-surface-2" /><div className="h-24 w-full animate-pulse rounded bg-surface-2" />
          </div>
        )}
      </div>
    </OynaKontekst.Provider>
  );
}

export function AsbobOyna({ manzil, sarlavha }: { manzil: string | null; sarlavha?: string }) {
  const ctx = useContext(OynaKontekst);
  const slotRef = useRef<HTMLDivElement>(null);
  const korsat = ctx?.korsat, slot = ctx?.slot;
  useLayoutEffect(() => { if (slot) slot(slotRef.current); return () => { if (slot) slot(null); }; }, [slot]);
  useEffect(() => {
    if (!korsat || !manzil) return;
    korsat({ manzil, sarlavha });
    return () => korsat(null);
  }, [korsat, manzil, sarlavha]);
  if (!manzil) return <p role="alert" className="p-6 text-base text-text-dim">{t('Sahifa topilmadi.')}</p>;
  if (!ctx) {
    return <iframe name={QOBIQ_OYNA_NOMI} src={manzil} title={sarlavha ?? t('Asbob')} data-testid="qobiq-asbob-oyna" className="h-full w-full border-0 bg-bg" />;
  }
  return <div ref={slotRef} data-testid="qobiq-oyna-joy" className="h-full w-full" />;
}
