/** Hajm va cho'kish bo'limlarining umumiy qismlari: ma'lumotni olish (aloqasiz — oxirgi ko'rinish), qoralama, asbob, saqlash yo'li, kichik bo'laklar. */
import { useCallback, useEffect, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { t } from '../../i18n/til';
import type { GeoOqish } from '../../api/t2-geodezist';
import type { GeodezYuk } from '../../lib/quruvchi/geodezist-navbat';
import { asbobYaroqli } from '../../lib/quruvchi/sifat';
import { keshOqi, keshYoz } from '../../lib/usta/navbat';
import { vaqtinchalikXato } from '../../api/t2-usta';
import type { AsbobMalumot } from './sifat-korinish';

export type GeoYuk = Extract<GeodezYuk, { shakl: 'hajm' | 'chokish' }> extends infer U ? (U extends unknown ? Omit<U, 'aktorId' | 'aosrId' | 'qatorId' | 'ish' | 'navbatKaliti'> : never) : never;
export type SaqlashNatija = { t: 'ketdi'; oshgan?: number } | { t: 'telefonda' } | { t: 'rad'; xato: string };
/** Bo'limga tashqaridan beriladigan narsalar. `yubor` — telefonda navbat orqali, ofisda to'g'ridan-to'g'ri. */
export type BolimProps = { kompaniyaId: number; obyektId: number; obyektNom: string; uid: number | null; men: string | null; asboblar: readonly AsbobMalumot[]; yozadi: boolean; yangilik?: number; yubor: (y: GeoYuk, fayl: File | null) => Promise<SaqlashNatija> };

/** O'qish: aloqa yo'q bo'lsa oxirgi saqlangan ko'rinish (vaqti bilan); ruxsat rad etilsa eski ma'lumot ko'rsatilmaydi. */
export function useGeoMalumot<T>(kalit: string, ol: () => Promise<GeoOqish<T>>, parse: (x: unknown) => T | null, yangilik: number) {
  const [data, setData] = useState<T | null>(null); const [xato, setXato] = useState<string | null>(null); const [eski, setEski] = useState<number | null>(null); const [v, setV] = useState(0);
  const olR = useRef(ol); olR.current = ol; const pR = useRef(parse); pR.current = parse;
  useEffect(() => { setData(null); setEski(null); setXato(null); }, [kalit]);
  useEffect(() => {
    let b = false;
    void olR.current().then(async (r) => {
      if (b) return;
      if (r.ok) { setData(r.data); setXato(null); setEski(null); void keshYoz(kalit, { vaqt: Date.now(), xom: r.xom }); return; }
      const k = r.code === 'NETWORK' || vaqtinchalikXato(r.code ?? undefined) ? await keshOqi<{ vaqt: number; xom: unknown }>(kalit) : null; const d = k ? pR.current(k.xom) : null;
      if (b) return;
      setData(d); setEski(d ? k!.vaqt : null); setXato(r.xato);
    });
    return () => { b = true; };
  }, [kalit, v, yangilik]);
  return { data, xato, eski, yangila: useCallback(() => setV((x) => x + 1), []) };
}
/** Yozilayotgan shakl shu qurilmada saqlanadi: ilova yopilsa ham o'lchovlar yo'qolmaydi. */
export function useQoralama<H>(kalit: string) {
  const [q, setQ] = useState<H | null | undefined>(undefined); const taymer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { let b = false; setQ(undefined); void keshOqi<H>(kalit).then((x) => { if (!b) setQ(x); }); return () => { b = true; if (taymer.current) clearTimeout(taymer.current); }; }, [kalit]);
  const yoz = useCallback((h: H | null) => { if (taymer.current) clearTimeout(taymer.current); if (h === null) { setQ(null); void keshYoz(kalit, null); } else taymer.current = setTimeout(() => { void keshYoz(kalit, h); }, 400); }, [kalit]);
  return { qoralama: q, yoz, saqla: setQ };
}

export const lbl = 'flex min-w-0 flex-col gap-1 text-[13px] text-text-dim';
export const inp = 'input h-12 w-full min-w-0 px-3 text-[16px] text-text';
export const Maydon = ({ nom, izoh, className = '', ...p }: InputHTMLAttributes<HTMLInputElement> & { nom: string; izoh?: string }) => <label className={`${lbl} ${className}`}>{nom}<input className={inp} autoComplete="off" {...p} />{izoh && <span className="text-[12px] text-text-mute">{izoh}</span>}</label>;
export const Belgi = ({ rang, children }: { rang: 'ok' | 'warn' | 'danger' | 'dim'; children: ReactNode }) => <span className={`inline-flex items-center rounded-[var(--radius-sm)] px-2 py-0.5 text-[12px] font-semibold text-text ${{ ok: 'bg-[var(--ok-soft)]', warn: 'bg-[var(--warn-soft)]', danger: 'bg-[var(--danger-soft)]', dim: 'bg-surface-2' }[rang]}`}>{children}</span>;
const NF = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 });
export const son = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? '—' : NF.format(x));
export const kunMatn = (iso: string | null) => (iso ? iso.split('-').reverse().join('.') : '—');

export const asbobXatosi = (a: AsbobMalumot, bajardi: string, sana: string): string | null => {
  const y = asbobYaroqli(a.tekshiruv || null, a.amal || null, sana);
  return a.nom.trim().length < 2 ? 'Asbob nomini yozing' : y === null ? 'Asbob qiyoslash sanasi va muddatini yozing' : y === false ? 'Asbob qiyoslash muddati hujjat sanasida amal qilmaydi' : bajardi.trim().length < 2 ? 'Kim bajarganini yozing' : null;
};
export const asbobYuki = (a: AsbobMalumot, bajardi: string) => ({ asbob_nom: a.nom.trim(), ...(a.raqam.trim() ? { asbob_raqam: a.raqam.trim() } : {}), asbob_tekshiruv_sana: a.tekshiruv, asbob_amal_gacha: a.amal, bajardi_fio: bajardi.trim() });
export const BOSH_ASBOB: AsbobMalumot = { nom: '', raqam: '', tekshiruv: '', amal: '' };
/** Asbob va bajaruvchi: to'liq bo'lsa yig'ilgan turadi (oxirgi hujjatdan olingan). */
export function AsbobQismi({ asbob, bajardi, sana, asboblar, onAsbob, onBajardi }: { asbob: AsbobMalumot; bajardi: string; sana: string; asboblar: readonly AsbobMalumot[]; onAsbob: (a: AsbobMalumot) => void; onBajardi: (v: string) => void }) {
  const xato = asbobXatosi(asbob, bajardi, sana); const [ochiq, setOchiq] = useState(!!xato);
  return (
    <details className="rounded-[var(--radius-md)] border border-border p-3" open={ochiq || !!xato} onToggle={(e) => setOchiq(e.currentTarget.open)}>
      <summary className="min-h-11 cursor-pointer text-[14px] text-text"><b className="block">{asbob.nom || t('Asbob')}{asbob.raqam ? ` № ${asbob.raqam}` : ''}</b><span className="text-[13px] text-text-dim">{xato ? t(xato) : `${t('qiyoslash')} ${kunMatn(asbob.tekshiruv)} – ${kunMatn(asbob.amal)} · ${bajardi}`}</span></summary>
      <div className="mt-2 flex flex-col gap-2">
        {asboblar.length > 0 && <div className="flex flex-wrap gap-2" role="group" aria-label={t('Asbob')}>{asboblar.map((a) => { const shu = a.nom === asbob.nom && a.raqam === asbob.raqam; return <button key={`${a.nom}|${a.raqam}`} type="button" aria-pressed={shu} onClick={() => onAsbob({ ...a })} className={`fz-chip min-h-11 ${shu ? 'fz-chip--accent' : ''}`}>{a.nom}{a.raqam ? ` № ${a.raqam}` : ''}</button>; })}</div>}
        <div className="grid grid-cols-2 gap-2">
          <Maydon nom={t('Nomi (taxeometr, nivelir)')} value={asbob.nom} maxLength={200} onChange={(e) => onAsbob({ ...asbob, nom: e.target.value })} /><Maydon nom={t('Zavod raqami')} value={asbob.raqam} maxLength={100} onChange={(e) => onAsbob({ ...asbob, raqam: e.target.value })} />
          <Maydon nom={t('Qiyoslangan sana')} type="date" value={asbob.tekshiruv} onChange={(e) => onAsbob({ ...asbob, tekshiruv: e.target.value })} /><Maydon nom={t('Amal qilish muddati')} type="date" value={asbob.amal} onChange={(e) => onAsbob({ ...asbob, amal: e.target.value })} />
        </div>
        <Maydon nom={t('Bajardi (geodezist)')} value={bajardi} maxLength={200} onChange={(e) => onBajardi(e.target.value)} />
      </div>
    </details>
  );
}

/** Excel dan ko'chirilgan jadval, CSV, TXT yoki xlsx (birinchi varaq) → matn. */
export async function jadvalFayli(f: File): Promise<string> {
  if (!/\.xlsx?$/i.test(f.name)) return f.text();
  const XLSX = await import('xlsx'); const w = XLSX.read(await f.arrayBuffer(), { type: 'array' });
  return XLSX.utils.sheet_to_csv(w.Sheets[w.SheetNames[0]], { FS: '\t', rawNumbers: true, blankrows: false });
}
export function JadvalOqish({ namuna, onMatn }: { namuna: string; onMatn: (matn: string) => void }) {
  const [matn, setMatn] = useState(''); const [xato, setXato] = useState<string | null>(null);
  return (
    <details className="rounded-[var(--radius-md)] border border-border p-3">
      <summary className="min-h-11 cursor-pointer text-[14px] font-semibold text-text">{t('Jadvaldan o‘qish (Excel, CSV, asbob fayli)')}</summary>
      <div className="mt-2 flex flex-col gap-2">
        <p className="m-0 text-[13px] text-text-dim">{t('Ustunlar tartibi')}: <span className="font-mono">{namuna}</span></p>
        <textarea className="input min-h-28 w-full p-2 font-mono text-[14px] text-text" aria-label={t('Jadvalni shu yerga qo‘ying')} placeholder={t('Jadvalni shu yerga qo‘ying')} value={matn} onChange={(e) => setMatn(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="fz-btn min-h-12 flex-1" disabled={!matn.trim()} onClick={() => onMatn(matn)}>{t('O‘qish')}</button>
          <label className="fz-btn flex min-h-12 flex-1 cursor-pointer items-center justify-center focus-within:outline focus-within:outline-2 focus-within:outline-accent">{t('Fayl tanlash')}
            <input type="file" accept=".csv,.txt,.xlsx,.xls" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setXato(null); jadvalFayli(f).then((m) => { setMatn(m); onMatn(m); }, () => setXato('Fayl o‘qilmadi. Jadvalni ko‘chirib qo‘ying.')); }} /></label>
        </div>
        {xato && <p role="alert" className="m-0 text-[13px] text-danger">{t(xato)}</p>}
      </div>
    </details>
  );
}
/** Sabab bilan bekor qilish. */
export function SababliAmal({ nom, savol, band, onTasdiq }: { nom: string; savol: string; band: boolean; onTasdiq: (sabab: string) => void }) {
  const [och, setOch] = useState(false); const [s, setS] = useState('');
  if (!och) return <button type="button" className="fz-btn fz-btn--ghost min-h-11" onClick={() => setOch(true)}>{nom}</button>;
  return <span className="flex w-full flex-wrap gap-2"><input className={`${inp} flex-1`} aria-label={savol} placeholder={savol} value={s} maxLength={500} onChange={(e) => setS(e.target.value)} />
    <button type="button" className="fz-btn min-h-12" disabled={band || s.trim().length < 3} onClick={() => onTasdiq(s.trim())}>{t('Tasdiqlash')}</button><button type="button" className="fz-btn fz-btn--ghost min-h-12" onClick={() => setOch(false)}>{t('Yopish')}</button></span>;
}
export const EskiOgoh = ({ xato, eski, onQayta }: { xato: string | null; eski: number | null; onQayta: () => void }) => (!xato ? null : (
  <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] bg-[var(--warn-soft)] p-3 text-[14px] text-text"><span>{t(xato)}{eski != null && ` · ${t('Ro‘yxat {s} dagi holat.', { s: new Date(eski).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) })}`}</span>
    <button type="button" className="fz-btn min-h-11" onClick={onQayta}>{t('Qayta urinish')}</button></div>));
