/**
 * BirMartaMaydon.tsx — «Hujjat shablonlari» uchun «bir marta kiritish» ko'rinishi va ulagichi (mantiq: lib/hujjat-aylanish/bir-marta*.ts).
 * Tizim biladigan maydon qiymat + kichik manba yozuvi bilan chiqadi va faqat «O'zgartirish» taklif qilinadi; yetishmaganlari tepada
 * BIR MARTA, doimiy to'ldiriladigan joyga havola bilan ko'rsatiladi. Qo'lda yozilgan qiymat avtomatikdan ustun; manbasi yo'q maydonlar
 * shu obyekt uchun eslab qolinadi. Qiymat o'ylab topilmaydi.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useGlobalObyektId } from '../../umumiy/kontekst/PTOWorkspaceContext';
import { bugunToshkent } from '../../lib/aosr-sana';
import { t } from '../../i18n/til';
import type { ShablonTuri } from '../../lib/hujjat-aylanish/toliqlik';
import { MANBA_YORLIG, MAYDON, SHABLON_MAYDON, birMarta, sanaRu, xotiraOl, xotiraYoz, xotiragaYoziladi, type Kontekst, type Reja } from '../../lib/hujjat-aylanish/bir-marta';
import { birMartaObyektlar, birMartaTozala, birMartaYukla } from '../../lib/hujjat-aylanish/bir-marta-yuklash';
import { inp, tugma } from './tomon-yordam';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';

export type BirMartaHolat = {
  faol: boolean;
  tur: ShablonTuri;
  q: Record<string, string>;
  ol: (k: string, v: string) => void;
  obyektlar: Array<{ id: number; nom: string }>;
  obyektId: number | null;
  tanlaObyekt: (id: number | null) => void;
  reja: Reja | null;
  kontekst: Kontekst | null;
  yuklanmoqda: boolean;
  ochiq: ReadonlySet<string>;
  ochish: (k: string) => void;
  qaytar: (k: string) => void;
  /** Hujjat chiqarilgandan keyin chaqiriladi: qo'lda yozilgan, manbasi yo'q qiymatlar shu obyekt uchun eslab qolinadi. */
  saqla: () => void;
  qayta: () => void;
};

export function useBirMarta(p: { kompaniyaId: number | null; kompaniyaNom: string | null; tur: ShablonTuri; ozRol: string | null; faol: boolean; q: Record<string, string>; ol: (k: string, v: string) => void }): BirMartaHolat {
  const { kompaniyaId, kompaniyaNom, tur, ozRol, faol, q, ol } = p;
  const [obyektlar, setObyektlar] = useState<Array<{ id: number; nom: string }>>([]);
  const [obyektId, setObyektId] = useState<number | null>(null);
  const [kontekst, setKontekst] = useState<Kontekst | null>(null);
  const [yuklanmoqda, setYuklanmoqda] = useState(false);
  const [ochiq, setOchiq] = useState<ReadonlySet<string>>(new Set());
  const [versiya, setVersiya] = useState(0);
  const [xv, setXv] = useState(0);
  const [globalId] = useGlobalObyektId();
  const avto = useRef<Record<string, string>>({});
  const qRef = useRef(q); qRef.current = q;
  const olRef = useRef(ol); olRef.current = ol;

  useEffect(() => {
    if (!faol || kompaniyaId == null) return;
    let bekor = false;
    void birMartaObyektlar(kompaniyaId).then((r) => { if (!bekor) setObyektlar(r); }).catch(() => { if (!bekor) setObyektlar([]); });
    return () => { bekor = true; };
  }, [faol, kompaniyaId, versiya]);

  // Yagona yuqori obyekt tanlovi (PTO ish joyi) — hali tanlanmagan bo'lsa shundan boshlanadi.
  useEffect(() => { if (faol && obyektId == null && globalId != null && obyektlar.some((o) => o.id === globalId)) setObyektId(globalId); }, [faol, globalId, obyektlar, obyektId]);

  useEffect(() => {
    if (!faol || kompaniyaId == null) { setKontekst(null); return; }
    let bekor = false;
    setYuklanmoqda(true);
    void birMartaYukla(kompaniyaId, obyektId, kompaniyaNom, bugunToshkent())
      .then((c) => { if (!bekor) setKontekst(c); })
      .catch((e) => { if (!bekor) setKontekst({ obyektId, kompaniyaNom, bugun: bugunToshkent(), xatolar: [e instanceof Error ? e.message : 'o‘qilmadi'] }); })
      .finally(() => { if (!bekor) setYuklanmoqda(false); });
    return () => { bekor = true; };
  }, [faol, kompaniyaId, obyektId, kompaniyaNom, versiya]);

  const xotira = useMemo(() => (faol && kompaniyaId != null && obyektId != null ? xotiraOl(globalThis.localStorage, kompaniyaId, obyektId) : {}), [faol, kompaniyaId, obyektId, xv]);

  // Avtomatik qiymatlarni forma holatiga yozadi: faqat bo'sh yoki avvalgi avto-qiymat turgan maydon almashadi.
  useEffect(() => {
    if (!faol || !kontekst) return;
    const r = birMarta({ tur, kontekst, q: qRef.current, oldingiAvto: avto.current, xotira, ozRol });
    for (const [k, v] of Object.entries(r.yozish)) olRef.current(k, v);
    const yangi = { ...avto.current };
    for (const k of SHABLON_MAYDON[tur]) { if (k in r.yangiAvto) yangi[k] = r.yangiAvto[k]; else delete yangi[k]; }
    avto.current = yangi;
  }, [faol, kontekst, tur, ozRol, xotira]);

  const reja = useMemo(() => (faol && kontekst ? birMarta({ tur, kontekst, q, oldingiAvto: avto.current, xotira, ozRol }) : null), [faol, kontekst, tur, q, xotira, ozRol]);

  const tanlaObyekt = useCallback((id: number | null) => {
    setKontekst(null); setObyektId(id); setOchiq(new Set());
    olRef.current('obyekt', ''); delete avto.current.obyekt; // aniq tanlov: oldin qo'lda yozilgan nom almashadi
  }, []);
  const ochish = useCallback((k: string) => setOchiq((x) => new Set(x).add(k)), []);
  const qaytar = useCallback((k: string) => {
    const a = reja?.maydonlar[k]?.avto; if (!a) return;
    avto.current = { ...avto.current, [k]: a.qiymat }; olRef.current(k, a.qiymat);
    setOchiq((x) => { const y = new Set(x); y.delete(k); return y; });
  }, [reja]);
  const saqla = useCallback(() => {
    if (!reja || kompaniyaId == null || obyektId == null) return;
    xotiraYoz(globalThis.localStorage, kompaniyaId, obyektId, xotiragaYoziladi(reja));
    setXv((v) => v + 1);
  }, [reja, kompaniyaId, obyektId]);
  const qayta = useCallback(() => { birMartaTozala(); setVersiya((v) => v + 1); }, []);

  return { faol, tur, q, ol, obyektlar, obyektId, tanlaObyekt, reja, kontekst, yuklanmoqda, ochiq, ochish, qaytar, saqla, qayta };
}

/** Maydon: tizim to'ldirgan bo'lsa — qiymat + manba + «O'zgartirish»; aks holda oddiy kiritish (children yoki sukut kiritish) + takliflar. */
export function BirMartaMaydon({ pf, k, nom, katta, children }: { pf: BirMartaHolat; k: string; nom?: string; katta?: boolean; children?: ReactNode }) {
  const meta = MAYDON[k]; const h = pf.reja?.maydonlar[k];
  const sarlavha = t(nom ?? meta?.nom ?? k);
  const qiymat = pf.q[k] ?? '';
  const kontrol = children ?? (katta || meta?.turi === 'katta'
    ? <textarea className={`${inp} mt-1 block h-16 w-full`} value={qiymat} onChange={(e) => pf.ol(k, e.target.value)} />
    : <input type={meta?.turi === 'sana' ? 'date' : 'text'} className={`${inp} mt-1 block w-full`} value={qiymat} onChange={(e) => pf.ol(k, e.target.value)} />);
  const keng = katta || meta?.turi === 'katta' ? 'md:col-span-2' : '';
  if (h && h.qiymat && h.manba && h.manba !== 'qolda' && !pf.ochiq.has(k)) {
    const korinish = meta?.turi === 'sana' ? sanaRu(h.qiymat) ?? h.qiymat : h.qiymat;
    return (
      <div className={`text-xs text-text-dim ${keng}`} data-testid={`bm-maydon-${k}`}>
        <div>{sarlavha}</div>
        <div className="mt-1 whitespace-pre-wrap break-words rounded border border-border bg-surface-2/40 px-2 py-1.5 text-sm text-text" data-testid={`bm-qiymat-${k}`}>{korinish}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px]">
          <span data-testid={`bm-manba-${k}`}>{t(MANBA_YORLIG[h.manba])}{h.avto?.izoh === 'sana' ? ` · ${t('sanasi shartnomada kiritilmagan')}` : ''}</span>
          <button type="button" className="text-accent underline focus-visible:outline focus-visible:outline-2" onClick={() => pf.ochish(k)} aria-label={`${t('O‘zgartirish')}: ${sarlavha}`}>{t('O‘zgartirish')}</button>
        </div>
      </div>
    );
  }
  return (
    <label className={`text-xs text-text-dim ${keng}`} data-testid={`bm-maydon-${k}`}>{sarlavha}
      {kontrol}
      {h?.manba === 'qolda' && h.avto && (
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px]">
          <span data-testid={`bm-manba-${k}`}>{t(MANBA_YORLIG.qolda)}</span>
          <button type="button" className="text-accent underline" onClick={(e) => { e.preventDefault(); pf.qaytar(k); }}>{t('Avtomatik qiymatni qaytarish')} ({t(MANBA_YORLIG[h.avto.manba])})</button>
        </span>)}
      {h && h.taklif.length > 0 && !qiymat.trim() && (
        <span className="mt-0.5 flex flex-wrap gap-1" data-testid={`bm-taklif-${k}`}>
          {h.taklif.slice(0, 6).map((x) => <button key={x} type="button" className={`${tugma} !w-auto !px-1.5 !py-0.5 text-[11px]`} onClick={(e) => { e.preventDefault(); pf.ol(k, x); }}>{x}</button>)}
        </span>)}
    </label>
  );
}

/** Obyekt tanlovi + yetishmaganlar ro'yxati (bir marta, tepada) + o'qilmagan manbalar haqida xabar. */
export function BirMartaYuqori({ pf }: { pf: BirMartaHolat }) {
  if (!pf.faol) return null;
  const yet = pf.reja?.yetishmaydi ?? [];
  const xatolar = pf.kontekst?.xatolar ?? [];
  return (
    <div className="mb-3 space-y-2" data-testid="bir-marta-yuqori">
      {pf.obyektlar.length > 0 && (
        <label className="block text-xs text-text-dim md:max-w-md">{t('Obyekt')}
          <select className={`${inp} mt-1 block w-full`} value={pf.obyektId ?? ''} onChange={(e) => pf.tanlaObyekt(e.target.value ? Number(e.target.value) : null)}>
            <option value="">{t('— obyektni tanlang —')}</option><ObyektOptionlari yordamchi obyektlar={pf.obyektlar} /></select></label>)}
      {pf.obyektId == null && <p className="text-xs text-text-dim" data-testid="bm-obyekt-yoq">{t('Obyektni tanlang: tomonlar, shartnoma va imzochilar shundan o‘zi to‘ladi.')}</p>}
      {pf.obyektId != null && yet.length > 0 && (
        <div className="rounded border border-border p-2 text-xs" role="status" data-testid="bm-yetishmaydi">
          <div className="font-semibold">{t('Tizimda hali yo‘q — bir marta to‘ldiring, keyingi hujjatlarda o‘zi chiqadi:')}</div>
          <ul className="mt-1 space-y-0.5">{yet.map((y) => (
            <li key={y.k} data-testid={`bm-yet-${y.k}`}>{t(y.nom)}{y.joy && <> — <Link className="text-accent underline" to={y.joy.yol}>{t(y.joy.nom)}</Link></>}</li>))}</ul>
        </div>)}
      {xatolar.length > 0 && (
        <p className="text-xs text-text-dim" role="status" data-testid="bm-xato">{t('Ba’zi ma’lumot o‘qilmadi: tegishli maydonlar bo‘sh qoldi.')} <button type="button" className="text-accent underline" onClick={pf.qayta}>{t('Qayta o‘qish')}</button></p>)}
    </div>
  );
}

/** Shakldagi kiritish maydonlariga kirmagan, lekin hujjatda chiqadigan maydonlar (tomonlar, imzochilar): tizim to'ldirgan bo'lsa ko'rsatiladi. */
export function BirMartaQoshimcha({ pf, forma }: { pf: BirMartaHolat; forma: readonly string[] }) {
  if (!pf.faol || !pf.reja) return null;
  const qolgan = SHABLON_MAYDON[pf.tur].filter((k) => !forma.includes(k) && (pf.reja!.maydonlar[k]?.qiymat || (MAYDON[k]?.joy && pf.obyektId != null)));
  if (!qolgan.length) return null;
  return (
    <fieldset className="md:col-span-4" data-testid="bir-marta-qoshimcha">
      <legend className="text-xs font-semibold">{t('Hujjatga tizimdan tushadigan maydonlar')}</legend>
      <div className="mt-1 grid gap-2 md:grid-cols-4">{qolgan.map((k) => <BirMartaMaydon key={k} pf={pf} k={k} />)}</div>
    </fieldset>
  );
}
