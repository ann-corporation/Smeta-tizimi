/**
 * sifat-korinish.tsx — SIFAT va GEODEZIYA (20270212014200) ko'rinishlari: kirish nazorati yozuvi (har kirimga), karantin ogohi (M-29),
 * ijro sxemasi va geodezik hujjat formalari, geodezist ish ekrani, rasmiy (ruscha) ko'rinish. Hisob — lib/quruvchi/sifat.ts (sof, aniq);
 * yozish — api/t2-sifat.ts. Server funksiyasi hali yo'q bo'lsa — yozish tugmalari o'chiq, sababi ko'rinadi. Pul yo'q.
 * «Bir marta kiritish»: kirim (sana, material, miqdor, yetkazuvchi) omborda bor — qayta so'ralmaydi; tekshirgan, asbob, dopusk — oxirgi
 * yozuvdan (manbasi yozilgan), faqat «O'zgartirish». Telefon: 390 px — kartalar, katta tugmalar (≥ 40 px).
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { t } from '../../i18n/til';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';
import { useFaqatOqish } from '../../umumiy/kontekst/FaqatOqish';
import { toast } from '../../umumiy/ui/Toast';
import { bugunToshkent } from '../../lib/aosr-sana';
import {
  chetlanishlarXulosa, geodezistNavbati, nazoratFormaXato, GEODEZ_TUR_NOMI, NAZORAT_NOMI, nuqtaHisob, asbobYaroqli,
  type ChetlanishKirish, type GeodezTur, type GeodezYozuv, type IjroRoyxat, type Karantin, type NavbatQator, type NazoratNatija, type NazoratRoyxat,
  type NazoratYozuv, type NuqtaKirish, type SertifikatTuri, type SxemaYozuv,
} from '../../lib/quruvchi/sifat';
import { kirishJurnalHujjat, ijroSxemaHujjat, geodezAktHujjat, type RasmiyJadval } from '../../lib/quruvchi/sifat-hujjat';
import { HUJJAT_TURLARI } from '../../lib/hujjat-dvigatel/reestr';
import {
  geodezYoz, ijroBekor, ijroRoyxatOl, ijroSxemaYoz, kirishNazoratYop, kirishNazoratYoz, nazoratRoyxatOl,
  SIFAT_YOQ_SABAB, type SifatOqish,
} from '../../api/t2-sifat';
import { geodezistManbaOl, nazoratTanlovOl } from '../../api/t2-quruvchi';
import type { KirishQator } from '../../lib/quruvchi/kirish-jurnal';
import { hujjatYukla } from '../../api/t2-hujjat-canonical';
import { sbLoyihaUmumiy } from '../../api/t2-loyiha';
import { KattaSon, NuqtaKatta, OlchovKatta } from './geodezist-qator';
import { QaytarishForma } from './Qaytarish';

/** Asl fayl — kanonik yuklash (R2 + reyestr); fayl tanlanmagan bo‘lsa id = null. */
export async function sifatFaylYukla(kompaniyaId: number, fayl: File | null, documentType: 'sifat_sertifikat' | 'ijro_sxema' | 'geodezik_akt' | 'loyiha_ish_ishlab_chiqarish' | 'texnologik_karta') {
  if (!fayl) return { ok: true as const, id: null };
  const lr = await sbLoyihaUmumiy(kompaniyaId);
  if (!lr.ok || !lr.id) return { ok: false as const, xato: lr.error || 'Fayl uchun loyiha topilmadi' };
  const y = await hujjatYukla({ file: fayl, kompaniyaId, loyihaId: lr.id, documentType });
  if (!y.ok) return { ok: false as const, xato: y.xato || 'Fayl yuklanmadi' };
  return { ok: true as const, id: y.data.document_id };
}

/**
 * Telefon rejimi (GeodezistUyi.tsx): shakl shu, faqat o'lchov qatorlari katta, tayyor ma'lumot yig'ilgan holda, qoralama tashqarida saqlanadi va
 * yuborish telefondagi navbat orqali ketadi. Berilmasa — prorab va PTO tabidagi avvalgi ko'rinish.
 */
export type SxemaYuki = Parameters<typeof ijroSxemaYoz>[0]['forma'];
export type GeodezYuki = Parameters<typeof geodezYoz>[0]['forma'];
export type SxemaHolati = { nom: string; raqam: string; varaq: string; sana: string; chizdi: string; tekshirdi: string; qatorlar: ChetlanishKirish[]; fayl: File | null };
export type AsbobMalumot = { nom: string; raqam: string; tekshiruv: string; amal: string };
export type GeodezHolati = { tur: GeodezTur; raqam: string; sana: string; joy: string; asbob: AsbobMalumot; bajardi: string; dopPlan: string; dopBal: string; rollar: string[]; nuqtalar: NuqtaKirish[]; fayl: File | null };
/** Shaklning boshlang'ich (qoralama yoki tayyor) qiymatlari. */
export type FormaBoshi = Partial<SxemaHolati & GeodezHolati>;
export type FormaTelefon<H, Y> = {
  boshlangich: Partial<H>; onHolat: (h: H) => void; yubor(forma: Y, fayl: File | null): Promise<void>;
  asboblar?: readonly AsbobMalumot[]; imzochilar?: readonly { rol: string; fio: string | null }[];
};
/** Holat o'zgarganda (birinchi ko'rinishda emas) qoralamani tashqariga beradi. */
function useHolatXabari<H>(holat: H, onHolat: ((h: H) => void) | undefined) {
  const birinchi = useRef(true); const cb = useRef(onHolat); cb.current = onHolat;
  const kalit = JSON.stringify(holat) + ((holat as { fayl?: File | null }).fayl?.name ?? '');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (birinchi.current) { birinchi.current = false; return; } cb.current?.(holat); }, [kalit]);
}
const SXEMA_FAYL_TURI = 'image/*,application/pdf,.dwg,.dxf';

/* ───── kichik bo'laklar ───── */
/** Fayl tanlash maydoni; saqlash doim sifatFaylYukla (R2 + reyestr) orqali. */
export const SifatFaylMaydoni = ({ onFayl }: { onFayl: (f: File | null) => void }) => (
  <input type="file" className="mt-1 block min-h-[44px] text-[13px]" onChange={(e) => onFayl(e.target.files?.[0] ?? null)} />
);
const inp = 'mt-1 block min-h-[40px] w-full rounded border border-border bg-transparent px-2 text-[14px]';
const lbl = 'block text-[12px] text-text-dim';
const NF = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 });
const son = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? '—' : NF.format(x));
export const SChip = ({ rang, children }: { rang: 'ok' | 'warn' | 'danger' | 'dim'; children: ReactNode }) => {
  const c = { ok: 'text-ok border-ok', warn: 'text-warn border-warn', danger: 'text-danger border-danger', dim: 'text-text-mute border-border' }[rang];
  return <span className={`inline-block rounded border px-1.5 py-0.5 text-[11px] leading-none ${c}`}>{children}</span>;
};
const Manbasi = ({ matn }: { matn: string }) => <span className="mt-0.5 block text-[11px] text-text-mute">{t(matn)}</span>;

/** Oxirgi kiritilgan qiymat (shu qurilmada) — «bir marta kiritish»: keyingi safar o'zi to'ladi, manbasi ko'rsatiladi. */
function oxirgi<T>(kalit: string): T | null {
  try { const v = globalThis.localStorage?.getItem('sifat:' + kalit); return v ? (JSON.parse(v) as T) : null; } catch { return null; }
}
function eslab<T>(kalit: string, v: T) { try { globalThis.localStorage?.setItem('sifat:' + kalit, JSON.stringify(v)); } catch { /* xotira to'lgan — majburiy emas */ } }

export function SifatYoqOgoh({ sabab }: { sabab: string }) {
  return <div className="rounded border border-border px-2 py-1.5 text-[12px] text-text-dim" data-testid="sifat-yoq">{t(sabab)}</div>;
}

/* ───── Rasmiy ko'rinish (ruscha) + yuklab olish holati ───── */
export function RasmiyKorinish({ jadval, tur }: { jadval: RasmiyJadval; tur: 'kirish_nazorat_jurnal' | 'ijro_sxema' | 'geodezik_akt' }) {
  const h = HUJJAT_TURLARI[tur];
  return (
    <div className="mt-2 rounded border border-border p-2" data-testid="rasmiy-korinish">
      <div className="text-center text-[13px] font-semibold" lang="ru">{jadval.sarlavha}</div>
      <div className="mt-1 text-[12px]" lang="ru">{jadval.qism.map((q) => <div key={q}>{q}</div>)}</div>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full border-collapse text-[11px]" lang="ru">
          <thead><tr>{jadval.ustunlar.map((u) => <th key={u} className="border border-border px-1 py-0.5 text-left font-medium">{u}</th>)}</tr></thead>
          <tbody>{jadval.qatorlar.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={`border border-border px-1 py-0.5 ${c === 'НЕТ' ? 'text-danger font-semibold' : ''}`}>{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <div className="mt-2 grid gap-1 text-[12px] sm:grid-cols-2" lang="ru">{jadval.imzolar.map((s, i) => <div key={i}>{s.rol}: {s.fio || '________________'}</div>)}</div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" className="fz-btn fz-btn--sm min-h-[40px]" disabled={!h.tokenKalit} aria-describedby={`yuklash-sabab-${tur}`}>{t('Yuklab olish (Excel)')}</button>
        {!h.tokenKalit && <span id={`yuklash-sabab-${tur}`} className="text-[11px] text-text-mute" data-testid="yuklash-sabab">{t(h.tokenYoq ?? '')}</span>}
      </div>
    </div>
  );
}

/* ───── Karantin ogohi (M-29 va kirish nazorati) ───── */
export function KarantinOgoh({ karantin }: { karantin: readonly Karantin[] }) {
  if (!karantin.length) return null;
  return (
    <div className="rounded border border-danger px-2 py-1.5 text-[12px]" role="alert" data-testid="karantin">
      <div className="font-semibold text-danger">{t('Rad etilgan materiallar karantinda — ishga berilmaydi')}</div>
      <ul className="mt-1 flex flex-col gap-0.5">{karantin.map((k) => (
        <li key={k.nomi + (k.birligi ?? '')}>{k.nomi}: <b>{son(k.miqdor)} {k.birligi ?? ''}</b>{k.sabab ? ` — ${k.sabab}` : ''}</li>
      ))}</ul>
      <div className="mt-1 text-text-mute">{t('Yetkazuvchiga qaytarilgach «Kirish nazorati» bo‘limida «Qaytarildi» belgisini qo‘ying.')}</div>
    </div>
  );
}

/** M-29 ichida: obyekt karantinini o'qib ogohlantiradi (server funksiyasi yo'q bo'lsa — hech narsa ko'rsatmaydi, chiqim server qo'riqchisiz). */
export function M29KarantinOgoh({ kompaniyaId, obyektId }: { kompaniyaId: number; obyektId: number }) {
  const [k, setK] = useState<Karantin[]>([]);
  useEffect(() => {
    let b = false;
    void nazoratRoyxatOl(kompaniyaId, obyektId).then((r) => { if (!b) setK(r.ok ? r.data.karantin : []); }, () => { if (!b) setK([]); });
    return () => { b = true; };
  }, [kompaniyaId, obyektId]);
  return <KarantinOgoh karantin={k} />;
}

/* ───── Kirish nazorati: har kirim qatori ───── */
const NATIJA_RANG: Record<KirishQator['natija'], 'ok' | 'warn' | 'danger' | 'dim'> = { nomalum: 'dim', tekshirilmagan: 'warn', qabul: 'ok', izohli: 'warn', rad: 'danger', qaytarildi: 'dim' };
const NATIJA_MATN: Record<KirishQator['natija'], string> = {
  nomalum: 'Natija: noma’lum', tekshirilmagan: 'Tekshirilmagan', qabul: 'Qabul qilindi', izohli: 'Izoh bilan qabul', rad: 'Rad etildi', qaytarildi: 'Yetkazuvchiga qaytarildi',
};
export function KirishNatijaChip({ q }: { q: KirishQator }) {
  return <SChip rang={NATIJA_RANG[q.natija]}>{t(NATIJA_MATN[q.natija])}</SChip>;
}
export function SertifikatChip({ q, malum }: { q: KirishQator; malum: boolean }) {
  if (!malum || q.natija === 'nomalum') return <SChip rang="dim">{t('Sertifikat: noma’lum')}</SChip>;
  if (!q.nazorat) return <SChip rang="dim">{t('Sifat hujjati kiritilmagan')}</SChip>;
  return q.sertifikat ? <SChip rang="ok">{t('Sifat hujjati')}: {q.sertifikat}</SChip> : <SChip rang="warn">{t('Sifat hujjati raqami yo‘q')}</SChip>;
}

type Tanlov = Awaited<ReturnType<typeof nazoratTanlovOl>>;

/** Kirish nazorati formasi: 1) natija (3 tugma) 2) sifat hujjati 3) «Saqlash». Kirim ma'lumoti qayta so'ralmaydi. */
export function NazoratForma({ kompaniyaId, obyektId, q, yoqilgan, onSaqlandi, onYop, tanlovTayyor }: {
  kompaniyaId: number; obyektId: number; q: KirishQator; yoqilgan: boolean; onSaqlandi: () => void; onYop: () => void; tanlovTayyor?: Tanlov;
}) {
  const bugun = bugunToshkent();
  const oldingi = oxirgi<{ fio: string }>('tekshirdi');
  const [natija, setNatija] = useState<NazoratNatija | null>(null);
  const [tur, setTur] = useState<SertifikatTuri | ''>('sertifikat');
  const [raqam, setRaqam] = useState(''); const [sSana, setSSana] = useState(''); const [bergan, setBergan] = useState(''); const [amal, setAmal] = useState('');
  const [ttn, setTtn] = useState(''); const [ttnSana, setTtnSana] = useState(q.sana);
  const [izoh, setIzoh] = useState(''); const [radMiqdor, setRadMiqdor] = useState(String(q.hajm));
  const [fio, setFio] = useState(oldingi?.fio ?? ''); const [fioOzgar, setFioOzgar] = useState(!oldingi?.fio);
  const [tSana, setTSana] = useState(bugun); const [lab, setLab] = useState(false);
  const [ish, setIsh] = useState<number | ''>(''); const [protokol, setProtokol] = useState<number | ''>('');
  const [fayl, setFayl] = useState<File | null>(null); const [band, setBand] = useState(false);
  const [tanlov, setTanlov] = useState<Tanlov | null>(tanlovTayyor ?? null);
  /* Fayl yuklash alohida ruxsat: inspektor va sifat xodimida u yo'q, natijani esa yoza oladi. */
  const faylYuklaydi = useRuxsat('document.write');
  useEffect(() => { if (tanlovTayyor) return; let b = false; void nazoratTanlovOl({ kompaniyaId, obyektId }).then((x) => { if (!b) setTanlov(x); }); return () => { b = true; }; }, [kompaniyaId, obyektId, tanlovTayyor]);
  const muddatOtgan = !!amal && amal < tSana;
  const sababKerak = natija === 'izohli' || natija === 'rad';
  const xato = nazoratFormaXato({ natija, izoh, amalGacha: amal, tekshiruvSana: tSana, bugun, kirimSana: q.sana, radMiqdor, hajm: q.hajm });
  const saqla = async () => {
    if (!natija || xato || !yoqilgan) return;
    setBand(true);
    try {
      const f = await sifatFaylYukla(kompaniyaId, fayl, 'sifat_sertifikat');
      if (!f.ok) { toast(t(f.xato), 'danger'); return; }
      const r = await kirishNazoratYoz({ kompaniyaId, obyektId, harakatId: q.id, qatorId: ish === '' ? null : ish, documentId: f.id, protokolId: protokol === '' ? null : protokol,
        forma: { natija, izoh: izoh.trim() || undefined, rad_miqdor: natija === 'rad' ? radMiqdor.replace(',', '.') : undefined, yetkazuvchi_hujjat: ttn.trim() || undefined,
          yetkazuvchi_hujjat_sana: ttn.trim() ? ttnSana : undefined, sertifikat_turi: raqam.trim() ? tur : undefined, sertifikat_raqam: raqam.trim() || undefined,
          sertifikat_sana: sSana || undefined, sertifikat_bergan: bergan.trim() || undefined, sertifikat_amal_gacha: amal || undefined, tekshirdi_fio: fio.trim() || undefined,
          tekshiruv_sana: tSana, lab_namuna: lab || protokol !== '' } });
      if (!r.ok) { toast(t(r.xato), 'danger'); return; }
      if (fio.trim()) eslab('tekshirdi', { fio: fio.trim() });
      toast(natija === 'rad' ? t('Rad etildi — material karantinga olindi, ishga berilmaydi.') : t('Kirish nazorati yozildi.'), natija === 'rad' ? 'warn' : 'ok');
      onSaqlandi();
    } finally { setBand(false); }
  };
  const NBtn = ({ k, rang }: { k: NazoratNatija; rang: string }) => (
    <button type="button" aria-pressed={natija === k} onClick={() => setNatija(k)} data-testid={`natija-${k}`}
      className={`fz-btn min-h-[44px] flex-1 ${natija === k ? rang : ''}`}>{t(NAZORAT_NOMI[k])}</button>
  );
  return (
    <div className="mt-2 flex flex-col gap-2 rounded border border-border p-2" data-testid="nazorat-forma">
      <div className="text-[12px] text-text-mute">{t('Kirim (ombordan)')}: {q.sana} · {q.nomi} · {son(q.hajm)} {q.birlik ?? ''} · {q.yetkazuvchi ?? t('yetkazuvchi yozilmagan')}</div>
      <div className="flex gap-1" role="group" aria-label={t('Ko‘rik natijasi')}>
        <NBtn k="qabul" rang="fz-btn--primary" /><NBtn k="izohli" rang="fz-btn--primary" /><NBtn k="rad" rang="fz-btn--danger" />
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className={lbl}>{t('Sifat hujjati turi')}
          <select className={inp} value={tur} onChange={(e) => setTur(e.target.value as SertifikatTuri)}>
            <option value="sertifikat">{t('Sertifikat')}</option><option value="pasport">{t('Pasport')}</option><option value="deklaratsiya">{t('Deklaratsiya')}</option>
          </select>
        </label>
        <label className={lbl}>{t('Raqami')}<input className={inp} value={raqam} onChange={(e) => setRaqam(e.target.value)} maxLength={200} /></label>
        <label className={lbl}>{t('Sanasi')}<input type="date" className={inp} value={sSana} max={tSana} onChange={(e) => setSSana(e.target.value)} /></label>
        <label className={lbl}>{t('Amal qilish muddati')}<input type="date" className={inp} value={amal} onChange={(e) => setAmal(e.target.value)} />{muddatOtgan && <span className="text-[11px] text-danger">{t('Muddati o‘tgan')}</span>}</label>
        <label className={`${lbl} sm:col-span-2`}>{t('Kim bergan (ishlab chiqaruvchi / organ)')}<input className={inp} value={bergan} onChange={(e) => setBergan(e.target.value)} maxLength={300} /></label>
        {faylYuklaydi && <label className={`${lbl} sm:col-span-2`}>{t('Sifat hujjati fayli (skan, PDF)')}<input type="file" accept=".pdf,image/*" className="mt-1 block min-h-[40px] text-[13px]" onChange={(e) => setFayl(e.target.files?.[0] ?? null)} /></label>}
        <label className={lbl}>{t('Yetkazuvchi hujjati (TTN, yuk xati)')}<input className={inp} value={ttn} onChange={(e) => setTtn(e.target.value)} maxLength={200} /></label>
        <label className={lbl}>{t('Uning sanasi')}<input type="date" className={inp} value={ttnSana} onChange={(e) => setTtnSana(e.target.value)} /></label>
        {sababKerak && <label className={`${lbl} sm:col-span-2`}>{t('Sabab / izoh (majburiy)')}<textarea className={`${inp} min-h-[60px] py-1`} value={izoh} onChange={(e) => setIzoh(e.target.value)} maxLength={1000} /></label>}
        {natija === 'rad' && <label className={lbl}>{t('Rad miqdori')} ({q.birlik ?? ''})<input inputMode="decimal" className={inp} value={radMiqdor} onChange={(e) => setRadMiqdor(e.target.value)} /><Manbasi matn="Manba: kirim miqdori (butun partiya); qismi rad bo‘lsa o‘zgartiring" /></label>}
        <label className={lbl}>{t('Tekshirdi (F.I.Sh.)')}
          {fioOzgar ? <input className={inp} value={fio} onChange={(e) => setFio(e.target.value)} maxLength={200} />
            : <span className="mt-1 flex min-h-[40px] items-center gap-2 text-[14px]">{fio}<button type="button" className="fz-btn fz-btn--sm" onClick={() => setFioOzgar(true)}>{t('O‘zgartirish')}</button></span>}
          {!fioOzgar && <Manbasi matn="Manba: oxirgi yozuvingiz (shu qurilmada)" />}
        </label>
        <label className={lbl}>{t('Tekshiruv sanasi')}<input type="date" className={inp} value={tSana} min={q.sana} max={bugun} onChange={(e) => e.target.value && setTSana(e.target.value)} /></label>
        <label className={lbl}>{t('Qaysi ishga (ixtiyoriy)')}
          <select className={inp} value={ish} onChange={(e) => setIsh(e.target.value ? Number(e.target.value) : '')}>
            <option value="">{tanlov ? t('— tanlanmagan —') : t('Yuklanmoqda…')}</option>
            {(tanlov?.ishlar ?? []).map((x) => <option key={x.id} value={x.id}>{x.kod ? `${x.kod} · ` : ''}{x.nom}</option>)}
          </select>
          <Manbasi matn="Ijro to‘liqligida shu ishning material sertifikati sifatida ko‘rinadi" />
        </label>
        <label className={lbl}>{t('Laboratoriya protokoli (ixtiyoriy)')}
          <select className={inp} value={protokol} onChange={(e) => setProtokol(e.target.value ? Number(e.target.value) : '')}>
            <option value="">{t('— tanlanmagan —')}</option>
            {(tanlov?.protokollar ?? []).map((x) => <option key={x.id} value={x.id}>№ {x.raqam} · {x.natija}</option>)}
          </select>
        </label>
        <label className="flex min-h-[40px] items-center gap-2 text-[13px] sm:col-span-2"><input type="checkbox" checked={lab || protokol !== ''} disabled={protokol !== ''} onChange={(e) => setLab(e.target.checked)} />{t('Laboratoriyaga namuna olindi')}</label>
      </div>
      {tanlov?.sabab && <div className="text-[11px] text-text-mute">{t(tanlov.sabab)}</div>}
      {!yoqilgan && <SifatYoqOgoh sabab={SIFAT_YOQ_SABAB} />}
      {xato && natija && <div className="text-[12px] text-warn" role="status">{t(xato)}</div>}
      <div className="flex gap-2">
        <button type="button" className="fz-btn fz-btn--primary min-h-[44px] flex-1" disabled={band || !!xato || !yoqilgan} onClick={() => void saqla()} data-testid="nazorat-saqla">{band ? t('Saqlanmoqda…') : t('Saqlash')}</button>
        <button type="button" className="fz-btn min-h-[44px]" onClick={onYop}>{t('Yopish')}</button>
      </div>
    </div>
  );
}

/** Nazorat yozuvi ustidagi amal: rad partiyani yetkazuvchiga qaytarish (dalolatnoma bilan) yoki xato yozuvni «Bekor qilish» (sabab bilan). */
export function NazoratYopish({ kompaniyaId, n, yoqilgan, aktBor = false, onYopildi }: { kompaniyaId: number; n: NazoratYozuv; yoqilgan: boolean; /** Shu yozuv bo'yicha dalolatnoma tuzilgan. */ aktBor?: boolean; onYopildi: () => void }) {
  const [amal, setAmal] = useState<'qaytarildi' | 'bekor' | null>(null);
  const [sabab, setSabab] = useState(''); const [band, setBand] = useState(false);
  const qaytarish = n.natija === 'rad' && !aktBor;
  const forma = amal === 'qaytarildi' && <QaytarishForma kompaniyaId={kompaniyaId} n={n} onYozildi={() => { setAmal(null); onYopildi(); }} onYop={() => setAmal(null)} />;
  if (n.holat !== 'faol') return (
    <div className="mt-1 text-[12px] text-text-mute">
      {n.yopishSabab && <div>{t('Qaytarildi')}: {n.yopishSabab}</div>}
      {qaytarish && yoqilgan && !forma && <button type="button" className="fz-btn fz-btn--sm mt-1 min-h-[40px]" onClick={() => setAmal('qaytarildi')}>{t('Qaytarish dalolatnomasini tuzish')}</button>}
      {forma}
    </div>
  );
  const yubor = async () => {
    if (amal !== 'bekor' || sabab.trim().length < 3) return;
    setBand(true);
    try {
      const r = await kirishNazoratYop({ kompaniyaId, nazoratId: n.id, amal, sabab: sabab.trim() });
      if (!r.ok) { toast(t(r.xato), 'danger'); return; }
      toast(t('Yozuv bekor qilindi — kirimni qayta tekshirishingiz mumkin.'), 'ok');
      onYopildi();
    } finally { setBand(false); }
  };
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1">
      {qaytarish && <button type="button" className="fz-btn fz-btn--sm fz-btn--primary min-h-[40px]" disabled={!yoqilgan} aria-expanded={amal === 'qaytarildi'} onClick={() => setAmal('qaytarildi')}>{t('Yetkazuvchiga qaytarish')}</button>}
      <button type="button" className="fz-btn fz-btn--sm min-h-[40px]" disabled={!yoqilgan} aria-expanded={amal === 'bekor'} onClick={() => setAmal('bekor')}>{t('Bekor qilish')}</button>
      {amal === 'bekor' && (
        <span className="flex w-full flex-wrap gap-1">
          <input className={`${inp} mt-0 flex-1`} placeholder={t('Bekor qilish sababi')} aria-label={t('Sabab')} value={sabab} onChange={(e) => setSabab(e.target.value)} />
          <button type="button" className="fz-btn fz-btn--sm min-h-[40px]" disabled={band || sabab.trim().length < 3} onClick={() => void yubor()}>{t('Tasdiqlash')}</button>
        </span>
      )}
      {forma}
    </div>
  );
}

/** Kirish jurnali: karantin + yozuvlar soni + rasmiy ko'rinish. */
export function KirishNazoratXulosa({ nazorat, obyektNom, son: s }: { nazorat: SifatOqish<NazoratRoyxat>; obyektNom: string; son: { tekshirilmagan: number; qabul: number; izohli: number; rad: number } | null }) {
  const [rasmiy, setRasmiy] = useState(false);
  if (!nazorat.ok) return <SifatYoqOgoh sabab={nazorat.yoq ? SIFAT_YOQ_SABAB : nazorat.sabab} />;
  return (
    <div className="mb-2 flex flex-col gap-2">
      <KarantinOgoh karantin={nazorat.data.karantin} />
      {s && <div className="flex flex-wrap gap-1 text-[12px]">
        <SChip rang={s.tekshirilmagan ? 'warn' : 'dim'}>{t('Tekshirilmagan')}: {s.tekshirilmagan}</SChip><SChip rang="ok">{t('Qabul')}: {s.qabul}</SChip>
        <SChip rang={s.izohli ? 'warn' : 'dim'}>{t('Izoh bilan')}: {s.izohli}</SChip><SChip rang={s.rad ? 'danger' : 'dim'}>{t('Rad')}: {s.rad}</SChip>
      </div>}
      <div><button type="button" className="fz-btn fz-btn--sm min-h-[40px]" aria-expanded={rasmiy} onClick={() => setRasmiy((x) => !x)} data-testid="jurnal-rasmiy">{rasmiy ? t('Rasmiy ko‘rinishni yopish') : t('Rasmiy jurnal (ruscha)')}</button></div>
      {rasmiy && <RasmiyKorinish tur="kirish_nazorat_jurnal" jadval={kirishJurnalHujjat({ obyekt: obyektNom, yozuvlar: nazorat.data.yozuvlar })} />}
    </div>
  );
}

/* ───── Telefon rejimi bo'laklari ───── */
const inpT = 'input mt-1 block h-12 w-full px-3 text-[16px] text-text';
export function FaylKatta({ fayl, onFayl }: { fayl: File | null; onFayl: (f: File | null) => void }) {
  return (
    <div className="flex items-center gap-2">
      <label className="flex min-h-14 flex-1 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-border bg-surface px-3 text-center text-[15px] font-semibold text-text focus-within:outline focus-within:outline-2 focus-within:outline-accent">
        {fayl ? fayl.name : t('Sxema fayli yoki surati (DWG, DXF, PDF, rasm)')}
        <input type="file" accept={SXEMA_FAYL_TURI} className="sr-only" onChange={(e) => { onFayl(e.target.files?.[0] ?? null); e.target.value = ''; }} />
      </label>
      {fayl && <button type="button" className="fz-btn fz-btn--ghost min-h-11" onClick={() => onFayl(null)}>{t('Olib tashlash')}</button>}
    </div>
  );
}
function SaqlashTelefon({ xato, band, yoqilgan, onSaqla, onYop, testid }: { xato: string | null; band: boolean; yoqilgan: boolean; onSaqla: () => void; onYop: () => void; testid: string }) {
  return <>
    {!yoqilgan && <SifatYoqOgoh sabab={SIFAT_YOQ_SABAB} />}
    {xato && <div className="text-[14px] text-text-dim" role="status">{t(xato)}</div>}
    <div className="flex gap-2">
      <button type="button" className="fz-btn fz-btn--primary min-h-14 flex-1 text-[17px]" disabled={band || !!xato || !yoqilgan} onClick={onSaqla} data-testid={testid}>{band ? t('Saqlanmoqda…') : t('Saqlash')}</button>
      <button type="button" className="fz-btn min-h-14" onClick={onYop}>{t('Yopish')}</button>
    </div>
  </>;
}

/* ───── Ijro sxemasi formasi ───── */
const boshChet = (): ChetlanishKirish => ({ nom: '', loyiha: '', haqiqiy: '', birlik: 'mm', dopusk_minus: '', dopusk_plus: '' });
export function SxemaForma({ kompaniyaId, obyektId, aosrId, qatorId, ishNom, yoqilgan, onSaqlandi, onYop, telefon }: {
  kompaniyaId: number; obyektId: number; aosrId: number | null; qatorId: number | null; ishNom: string; yoqilgan: boolean; onSaqlandi: () => void; onYop: () => void;
  telefon?: FormaTelefon<SxemaHolati, SxemaYuki>;
}) {
  const b = telefon?.boshlangich;
  const oldingi = oxirgi<{ chizdi: string; tekshirdi: string }>('sxema');
  const [nom, setNom] = useState(b?.nom ?? `${t('Ijro sxemasi')}: ${ishNom}`.slice(0, 300));
  const [raqam, setRaqam] = useState(b?.raqam ?? ''); const [varaq, setVaraq] = useState(b?.varaq ?? '1'); const [sana, setSana] = useState(b?.sana ?? bugunToshkent());
  const [chizdi, setChizdi] = useState(b?.chizdi ?? oldingi?.chizdi ?? ''); const [tekshirdi, setTekshirdi] = useState(b?.tekshirdi ?? oldingi?.tekshirdi ?? '');
  const [qatorlar, setQatorlar] = useState<ChetlanishKirish[]>(b?.qatorlar?.length ? b.qatorlar : [boshChet()]);
  const [fayl, setFayl] = useState<File | null>(b?.fayl ?? null); const [band, setBand] = useState(false);
  useHolatXabari<SxemaHolati>({ nom, raqam, varaq, sana, chizdi, tekshirdi, qatorlar, fayl }, telefon?.onHolat);
  const x = useMemo(() => chetlanishlarXulosa(qatorlar.filter((q) => q.nom || q.loyiha || q.haqiqiy)), [qatorlar]);
  const xato = nom.trim().length < 2 ? 'Sxema nomini yozing' : chizdi.trim().length < 2 ? 'Kim chizganini yozing' : x.xato ? 'Chetlanishlar jadvalida xato bor'
    : telefon && x.qatorlar.length === 0 && !fayl ? 'Kamida bitta o‘lchov yoki sxema fayli kerak' : null;
  const ozgar = (i: number, k: keyof ChetlanishKirish, v: string) => setQatorlar((s) => s.map((q, j) => (j === i ? { ...q, [k]: v } : q)));
  const saqla = async () => {
    if (xato || !yoqilgan) return;
    setBand(true);
    try {
      const forma: SxemaYuki = { nom: nom.trim(), raqam: raqam.trim() || undefined, varaq: varaq.trim() || undefined, sana, chizdi_fio: chizdi.trim(), tekshirdi_fio: tekshirdi.trim() || undefined,
        chetlanishlar: x.qatorlar.map(({ nom: n, loyiha, haqiqiy, birlik, dopusk_minus, dopusk_plus }) => ({ nom: n, loyiha, haqiqiy, birlik, dopusk_minus, dopusk_plus })) };
      if (telefon) { eslab('sxema', { chizdi: chizdi.trim(), tekshirdi: tekshirdi.trim() }); await telefon.yubor(forma, fayl); return; }
      const f = await sifatFaylYukla(kompaniyaId, fayl, 'ijro_sxema');
      if (!f.ok) { toast(t(f.xato), 'danger'); return; }
      const r = await ijroSxemaYoz({ kompaniyaId, obyektId, aosrId, qatorId, documentId: f.id, forma });
      if (!r.ok) { toast(t(r.xato), 'danger'); return; }
      eslab('sxema', { chizdi: chizdi.trim(), tekshirdi: tekshirdi.trim() });
      toast(r.chetda ? t('Ijro sxemasi saqlandi: {n} ta o‘lchov dopuskdan chiqqan.', { n: r.chetda }) : t('Ijro sxemasi saqlandi.'), r.chetda ? 'warn' : 'ok');
      onSaqlandi();
    } finally { setBand(false); }
  };
  if (telefon) return (
    <div className="flex flex-col gap-3" data-testid="sxema-forma">
      <ul className="m-0 flex list-none flex-col gap-3 p-0">{qatorlar.map((q, i) => <OlchovKatta key={i} i={i} q={q} onOzgar={(y) => setQatorlar((s) => s.map((z, j) => (j === i ? { ...z, ...y } : z)))}
        onOlib={qatorlar.length > 1 ? () => setQatorlar((s) => s.filter((_, j) => j !== i)) : undefined} />)}</ul>
      {/* Keyingi o'lchov: birlik va dopusk odamning o'zi yozgan oxirgisidan — qayta terilmaydi. */}
      <button type="button" className="fz-btn min-h-12 text-[15px]" onClick={() => setQatorlar((s) => { const o = s[s.length - 1]; return [...s, { ...boshChet(), birlik: o?.birlik ?? 'mm', dopusk_minus: o?.dopusk_minus ?? '', dopusk_plus: o?.dopusk_plus ?? '' }]; })}>{t('+ Yana o‘lchov')}</button>
      <FaylKatta fayl={fayl} onFayl={setFayl} />
      <details className="rounded-[var(--radius-md)] border border-border p-3" open={chizdi.trim().length < 2 || nom.trim().length < 2}>
        <summary className="min-h-11 cursor-pointer text-[14px] text-text"><b className="block">{nom}</b><span className="text-[13px] text-text-dim">{sana} · {t('Kim chizdi')}: {chizdi || '—'}</span></summary>
        <div className="mt-2 flex flex-col gap-2">
          <label className={lbl}>{t('Sxema nomi')}<input className={inpT} value={nom} onChange={(e) => setNom(e.target.value)} maxLength={300} /></label>
          <label className={lbl}>{t('Sana')}<input type="date" className={inpT} value={sana} max={bugunToshkent()} onChange={(e) => e.target.value && setSana(e.target.value)} /></label>
          <label className={lbl}>{t('Kim chizdi')}<input className={inpT} value={chizdi} onChange={(e) => setChizdi(e.target.value)} maxLength={200} /></label>
          <label className={lbl}>{t('Kim tekshirdi')}<input className={inpT} value={tekshirdi} onChange={(e) => setTekshirdi(e.target.value)} maxLength={200} /></label>
          <div className="grid grid-cols-2 gap-2"><label className={lbl}>{t('Raqami')}<input className={inpT} value={raqam} onChange={(e) => setRaqam(e.target.value)} maxLength={100} /></label>
            <label className={lbl}>{t('Varaq')}<input className={inpT} value={varaq} onChange={(e) => setVaraq(e.target.value)} maxLength={50} /></label></div>
        </div>
      </details>
      <SaqlashTelefon xato={xato} band={band} yoqilgan={yoqilgan} onSaqla={() => void saqla()} onYop={onYop} testid="sxema-saqla" />
    </div>
  );
  return (
    <div className="mt-2 flex flex-col gap-2 rounded border border-border p-2" data-testid="sxema-forma">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className={`${lbl} sm:col-span-2`}>{t('Sxema nomi')}<input className={inp} value={nom} onChange={(e) => setNom(e.target.value)} maxLength={300} /></label>
        <label className={lbl}>{t('Raqami')}<input className={inp} value={raqam} onChange={(e) => setRaqam(e.target.value)} maxLength={100} /></label>
        <label className={lbl}>{t('Varaq')}<input className={inp} value={varaq} onChange={(e) => setVaraq(e.target.value)} maxLength={50} /></label>
        <label className={lbl}>{t('Sana')}<input type="date" className={inp} value={sana} max={bugunToshkent()} onChange={(e) => e.target.value && setSana(e.target.value)} /></label>
        <label className={lbl}>{t('Fayl (DWG, PDF, rasm)')}<input type="file" className="mt-1 block min-h-[40px] text-[13px]" onChange={(e) => setFayl(e.target.files?.[0] ?? null)} /></label>
        <label className={lbl}>{t('Kim chizdi')}<input className={inp} value={chizdi} onChange={(e) => setChizdi(e.target.value)} maxLength={200} />{oldingi?.chizdi && <Manbasi matn="Manba: oxirgi sxemangiz (shu qurilmada)" />}</label>
        <label className={lbl}>{t('Kim tekshirdi')}<input className={inp} value={tekshirdi} onChange={(e) => setTekshirdi(e.target.value)} maxLength={200} /></label>
      </div>
      <div className="text-[12px] font-medium">{t('Chetlanishlar (loyiha / haqiqiy / dopusk)')}</div>
      <ul className="flex flex-col gap-1">{qatorlar.map((q, i) => {
        const r = chetlanishlarXulosa([q]).qatorlar[0];
        return (
          <li key={i} className="grid grid-cols-2 gap-1 rounded border border-border p-1 sm:grid-cols-7" data-testid="chetlanish-qator">
            <input className={`${inp} col-span-2 mt-0`} placeholder={t('Parametr')} aria-label={t('Parametr')} value={q.nom} onChange={(e) => ozgar(i, 'nom', e.target.value)} />
            <input className={`${inp} mt-0`} inputMode="decimal" placeholder={t('Loyiha')} aria-label={t('Loyiha')} value={q.loyiha} onChange={(e) => ozgar(i, 'loyiha', e.target.value)} />
            <input className={`${inp} mt-0`} inputMode="decimal" placeholder={t('Haqiqiy')} aria-label={t('Haqiqiy')} value={q.haqiqiy} onChange={(e) => ozgar(i, 'haqiqiy', e.target.value)} />
            <input className={`${inp} mt-0`} inputMode="decimal" placeholder={t('Dopusk −')} aria-label={t('Dopusk −')} value={q.dopusk_minus ?? ''} onChange={(e) => ozgar(i, 'dopusk_minus', e.target.value)} />
            <input className={`${inp} mt-0`} inputMode="decimal" placeholder={t('Dopusk +')} aria-label={t('Dopusk +')} value={q.dopusk_plus ?? ''} onChange={(e) => ozgar(i, 'dopusk_plus', e.target.value)} />
            <span className="flex min-h-[40px] items-center text-[12px]">{!(q.nom || q.loyiha || q.haqiqiy) ? null : r.xato ? <SChip rang="warn">{t(r.xato)}</SChip>
              : <>{r.farq ?? '—'} {q.birlik ?? ''}&nbsp;<SChip rang={r.ichida === true ? 'ok' : r.ichida === false ? 'danger' : 'dim'}>{r.ichida === true ? t('ichida') : r.ichida === false ? t('chetda') : t('dopusk yo‘q')}</SChip></>}</span>
          </li>
        );
      })}</ul>
      <div className="flex flex-wrap gap-2 text-[12px]">
        <button type="button" className="fz-btn fz-btn--sm min-h-[40px]" onClick={() => setQatorlar((s) => [...s, boshChet()])}>{t('+ O‘lchov')}</button>
        <span className="self-center">{t('Ichida')}: {x.ichida} · <span className={x.chetda ? 'text-danger' : ''}>{t('Chetda')}: {x.chetda}</span> · {t('Dopusksiz')}: {x.nomalum}</span>
      </div>
      {!yoqilgan && <SifatYoqOgoh sabab={SIFAT_YOQ_SABAB} />}
      {xato && <div className="text-[12px] text-warn" role="status">{t(xato)}</div>}
      <div className="flex gap-2">
        <button type="button" className="fz-btn fz-btn--primary min-h-[44px] flex-1" disabled={band || !!xato || !yoqilgan} onClick={() => void saqla()} data-testid="sxema-saqla">{band ? t('Saqlanmoqda…') : t('Saqlash')}</button>
        <button type="button" className="fz-btn min-h-[44px]" onClick={onYop}>{t('Yopish')}</button>
      </div>
    </div>
  );
}

/* ───── Geodezik hujjat formasi ───── */
const boshNuqta = (): NuqtaKirish => ({ nom: '', x_l: '', y_l: '', z_l: '', x_h: '', y_h: '', z_h: '' });
type AsbobXotira = { nom: string; raqam: string; tekshiruv: string; amal: string; bajardi: string; dopPlan: Partial<Record<GeodezTur, string>>; dopBal: Partial<Record<GeodezTur, string>> };
export function keyingiRaqam(tur: GeodezTur, mavjud: readonly Pick<GeodezYozuv, 'tur' | 'raqam'>[]): string {
  const prefiks = { razbivka: 'R', reper: 'RP', syomka: 'IS' }[tur];
  const n = mavjud.filter((g) => g.tur === tur).map((g) => Number(/(\d+)\s*$/.exec(g.raqam)?.[1] ?? 0)).reduce((a, b) => Math.max(a, b), 0);
  return `${prefiks}-${n + 1}`;
}
export function GeodezForma({ kompaniyaId, obyektId, tur: boshTur, aosrId, qatorId, ishNom, mavjud, yoqilgan, onSaqlandi, onYop, telefon }: {
  kompaniyaId: number; obyektId: number; tur: GeodezTur; aosrId: number | null; qatorId: number | null; ishNom: string | null; mavjud: readonly Pick<GeodezYozuv, 'tur' | 'raqam'>[];
  yoqilgan: boolean; onSaqlandi: () => void; onYop: () => void; telefon?: FormaTelefon<GeodezHolati, GeodezYuki>;
}) {
  const b = telefon?.boshlangich;
  const bugun = bugunToshkent();
  const xot = oxirgi<AsbobXotira>('asbob');
  const [tur, setTur] = useState<GeodezTur>(b?.tur ?? boshTur);
  const [raqam, setRaqam] = useState(b?.raqam ?? keyingiRaqam(boshTur, mavjud));
  const [sana, setSana] = useState(b?.sana ?? bugun); const [joy, setJoy] = useState(b?.joy ?? ishNom ?? '');
  const [asbob, setAsbob] = useState<AsbobMalumot>(b?.asbob ?? { nom: xot?.nom ?? '', raqam: xot?.raqam ?? '', tekshiruv: xot?.tekshiruv ?? '', amal: xot?.amal ?? '' });
  const [asbobOzgar, setAsbobOzgar] = useState(!asbob.nom);
  const [bajardi, setBajardi] = useState(b?.bajardi ?? xot?.bajardi ?? '');
  const [dopPlan, setDopPlan] = useState(b?.dopPlan ?? xot?.dopPlan?.[boshTur] ?? ''); const [dopBal, setDopBal] = useState(b?.dopBal ?? xot?.dopBal?.[boshTur] ?? '');
  const [rollar, setRollar] = useState<string[]>(b?.rollar ?? ['texnadzor', 'pudratchi']);
  const [nuqtalar, setNuqtalar] = useState<NuqtaKirish[]>(b?.nuqtalar?.length ? b.nuqtalar : [boshNuqta()]);
  const [fayl, setFayl] = useState<File | null>(b?.fayl ?? null); const [band, setBand] = useState(false);
  useHolatXabari<GeodezHolati>({ tur, raqam, sana, joy, asbob, bajardi, dopPlan, dopBal, rollar, nuqtalar, fayl }, telefon?.onHolat);
  const turBirinchi = useRef(true); /* ochilishda qoralamadagi raqam va dopusk ustidan yozilmasin */
  useEffect(() => { if (turBirinchi.current) { turBirinchi.current = false; return; } setRaqam(keyingiRaqam(tur, mavjud)); setDopPlan(xot?.dopPlan?.[tur] ?? ''); setDopBal(xot?.dopBal?.[tur] ?? ''); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tur]);
  const hisob = useMemo(() => nuqtalar.map((n) => (n.nom || n.x_l || n.y_l || n.z_l ? nuqtaHisob(n, tur, dopPlan || null, dopBal || null) : null)), [nuqtalar, tur, dopPlan, dopBal]);
  const toliq = hisob.filter((h): h is NonNullable<typeof h> => !!h);
  const yaroqli = asbobYaroqli(asbob.tekshiruv || null, asbob.amal || null, sana);
  const xato = !raqam.trim() ? 'Hujjat raqamini yozing' : asbob.nom.trim().length < 2 ? 'Asbob nomini yozing' : yaroqli === null ? 'Asbob qiyoslash sanasi va muddatini yozing'
    : yaroqli === false ? 'Asbob qiyoslash muddati hujjat sanasida amal qilmaydi' : bajardi.trim().length < 2 ? 'Kim bajarganini yozing'
    : tur !== 'reper' && !dopPlan && !dopBal ? 'Dopusk (mm) yozing' : toliq.length === 0 ? 'Kamida bitta nuqta' : toliq.some((h) => h.xato) ? 'Nuqtalar jadvalida xato bor' : null;
  const ozgar = (i: number, k: keyof NuqtaKirish, v: string) => setNuqtalar((s) => s.map((q, j) => (j === i ? { ...q, [k]: v } : q)));
  const saqla = async () => {
    if (xato || !yoqilgan) return;
    setBand(true);
    try {
      const forma: GeodezYuki = {
        tur, raqam: raqam.trim(), sana, joy: joy.trim() || undefined, asbob_nom: asbob.nom.trim(), asbob_raqam: asbob.raqam.trim() || undefined,
        asbob_tekshiruv_sana: asbob.tekshiruv, asbob_amal_gacha: asbob.amal, dopusk_plan_mm: dopPlan || undefined, dopusk_balandlik_mm: dopBal || undefined,
        bajardi_fio: bajardi.trim(), nuqtalar: toliq.map(({ nom, x_l, y_l, z_l, x_h, y_h, z_h }) => ({ nom, x_l, y_l, z_l, x_h, y_h, z_h })), imzochi_rollar: rollar };
      const xotira: AsbobXotira = { ...asbob, bajardi: bajardi.trim(), dopPlan: { ...(xot?.dopPlan ?? {}), [tur]: dopPlan }, dopBal: { ...(xot?.dopBal ?? {}), [tur]: dopBal } };
      if (telefon) { eslab('asbob', xotira); await telefon.yubor(forma, fayl); return; }
      const f = await sifatFaylYukla(kompaniyaId, fayl, 'geodezik_akt');
      if (!f.ok) { toast(t(f.xato), 'danger'); return; }
      const r = await geodezYoz({ kompaniyaId, obyektId, aosrId, qatorId, documentId: f.id, forma });
      if (!r.ok) { toast(t(r.xato), 'danger'); return; }
      eslab('asbob', xotira);
      toast(r.chetda ? t('Akt saqlandi: {n} ta nuqta dopuskdan chiqqan.', { n: r.chetda }) : t('Akt saqlandi.'), r.chetda ? 'warn' : 'ok');
      onSaqlandi();
    } finally { setBand(false); }
  };
  const reper = tur === 'reper';
  if (telefon) {
    const fio = (rol: string) => telefon.imzochilar?.find((x) => x.rol === rol)?.fio ?? null;
    return (
      <div className="flex flex-col gap-3" data-testid="geodez-forma">
        <div className="flex flex-col gap-1" role="group" aria-label={t('Akt turi')}>
          {(['razbivka', 'reper', 'syomka'] as const).map((k) => <button key={k} type="button" aria-pressed={tur === k} onClick={() => setTur(k)} className={`fz-btn min-h-12 text-[14px] ${tur === k ? 'fz-btn--primary' : ''}`}>{t(GEODEZ_TUR_NOMI[k])}</button>)}
        </div>
        {!reper && <div><div className="grid grid-cols-2 gap-2">
          <KattaSon nom={t('Dopusk plan bo‘yicha, mm')} qiymat={dopPlan} onQiymat={setDopPlan} /><KattaSon nom={t('Dopusk balandlik bo‘yicha, mm')} qiymat={dopBal} onQiymat={setDopBal} /></div>
          <Manbasi matn="Dopuskni loyiha yoki norma bo‘yicha yozing; oxirgi aktingizdagi qiymat o‘zi turadi." /></div>}
        <ul className="m-0 flex list-none flex-col gap-3 p-0">{nuqtalar.map((n, i) => <NuqtaKatta key={i} i={i} q={n} natija={hisob[i]} reper={reper} onOzgar={(k, v) => ozgar(i, k, v)} onOlib={nuqtalar.length > 1 ? () => setNuqtalar((s) => s.filter((_, j) => j !== i)) : undefined} />)}</ul>
        <button type="button" className="fz-btn min-h-12 text-[15px]" onClick={() => setNuqtalar((s) => [...s, boshNuqta()])}>{t('+ Yana nuqta')}</button>
        <FaylKatta fayl={fayl} onFayl={setFayl} />
        <details className="rounded-[var(--radius-md)] border border-border p-3" open={asbobOzgar || yaroqli !== true || bajardi.trim().length < 2}>
          <summary className="min-h-11 cursor-pointer text-[14px] text-text"><b className="block">№ {raqam} · {sana}</b><span className="text-[13px] text-text-dim">{asbob.nom || t('Asbob')}{asbob.raqam ? ` № ${asbob.raqam}` : ''}{asbob.amal ? ` · ${t('qiyoslash')} ${asbob.amal}` : ''} · {bajardi || '—'}</span></summary>
          <div className="mt-2 flex flex-col gap-2">
            {yaroqli === false && <SChip rang="danger">{t('Qiyoslash muddati o‘tgan')}</SChip>}
            {(telefon.asboblar?.length ?? 0) > 0 && <div className="flex flex-wrap gap-2" role="group" aria-label={t('Asbob')}>{telefon.asboblar!.map((a) => (
              <button key={`${a.nom}|${a.raqam}`} type="button" aria-pressed={a.nom === asbob.nom && a.raqam === asbob.raqam} onClick={() => setAsbob({ ...a })} className={`fz-chip min-h-11 ${a.nom === asbob.nom && a.raqam === asbob.raqam ? 'fz-chip--accent' : ''}`}>{a.nom}{a.raqam ? ` № ${a.raqam}` : ''}</button>))}</div>}
            <label className={lbl}>{t('Nomi (taxeometr, nivelir)')}<input className={inpT} value={asbob.nom} onChange={(e) => setAsbob({ ...asbob, nom: e.target.value })} /></label>
            <label className={lbl}>{t('Zavod raqami')}<input className={inpT} value={asbob.raqam} onChange={(e) => setAsbob({ ...asbob, raqam: e.target.value })} /></label>
            <div className="grid grid-cols-2 gap-2"><label className={lbl}>{t('Qiyoslangan sana')}<input type="date" className={inpT} value={asbob.tekshiruv} onChange={(e) => setAsbob({ ...asbob, tekshiruv: e.target.value })} /></label>
              <label className={lbl}>{t('Amal qilish muddati')}<input type="date" className={inpT} value={asbob.amal} onChange={(e) => setAsbob({ ...asbob, amal: e.target.value })} /></label></div>
            <div className="grid grid-cols-2 gap-2"><label className={lbl}>{t('Raqami')}<input className={inpT} value={raqam} onChange={(e) => setRaqam(e.target.value)} maxLength={100} /></label>
              <label className={lbl}>{t('Sana')}<input type="date" className={inpT} value={sana} max={bugun} onChange={(e) => e.target.value && setSana(e.target.value)} /></label></div>
            <label className={lbl}>{t('Joyi (o‘qlar, qavat)')}<input className={inpT} value={joy} onChange={(e) => setJoy(e.target.value)} maxLength={500} /></label>
            <label className={lbl}>{t('Bajardi (geodezist)')}<input className={inpT} value={bajardi} onChange={(e) => setBajardi(e.target.value)} maxLength={200} /></label>
          </div>
        </details>
        <fieldset className="m-0 flex flex-col rounded-[var(--radius-md)] border border-border p-3 text-[14px]"><legend className="px-1 text-[13px] text-text-dim">{t('Imzochilar (imzochilar ma’lumotnomasidan olinadi)')}</legend>
          {(['texnadzor', 'pudratchi', 'zakazchik', 'loyihachi'] as const).map((r) => (
            <label key={r} className="flex min-h-11 items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={rollar.includes(r)} onChange={(e) => setRollar((s) => (e.target.checked ? [...s, r] : s.filter((z) => z !== r)))} /><span>{t(ROL_NOMI[r])}<span className="block text-[12px] text-text-dim">{fio(r) ?? t('ma’lumotnomada yo‘q')}</span></span></label>))}
        </fieldset>
        <SaqlashTelefon xato={xato} band={band} yoqilgan={yoqilgan} onSaqla={() => void saqla()} onYop={onYop} testid="geodez-saqla" />
      </div>
    );
  }
  return (
    <div className="mt-2 flex flex-col gap-2 rounded border border-border p-2" data-testid="geodez-forma">
      <div className="flex flex-wrap gap-1" role="group" aria-label={t('Akt turi')}>
        {(['razbivka', 'reper', 'syomka'] as const).map((k) => <button key={k} type="button" aria-pressed={tur === k} onClick={() => setTur(k)} className={`fz-btn min-h-[44px] flex-1 text-[12px] ${tur === k ? 'fz-btn--primary' : ''}`}>{t(GEODEZ_TUR_NOMI[k])}</button>)}
      </div>
      {ishNom && <div className="text-[12px] text-text-mute">{t('Ish')}: {ishNom}</div>}
      <div className="grid gap-2 sm:grid-cols-3">
        <label className={lbl}>{t('Raqami')}<input className={inp} value={raqam} onChange={(e) => setRaqam(e.target.value)} maxLength={100} /><Manbasi matn="Taklif: shu obyektdagi oxirgi raqamdan keyingisi" /></label>
        <label className={lbl}>{t('Sana')}<input type="date" className={inp} value={sana} max={bugun} onChange={(e) => e.target.value && setSana(e.target.value)} /></label>
        <label className={lbl}>{t('Joyi (o‘qlar, qavat)')}<input className={inp} value={joy} onChange={(e) => setJoy(e.target.value)} maxLength={500} /></label>
      </div>
      <div className="rounded border border-border p-2">
        <div className="mb-1 flex flex-wrap items-center gap-2 text-[12px] font-medium">{t('Asbob')}
          {!asbobOzgar && <><span className="font-normal">{asbob.nom}{asbob.raqam ? ` · № ${asbob.raqam}` : ''} · {t('qiyoslash')} {asbob.tekshiruv} — {asbob.amal}</span>
            <button type="button" className="fz-btn fz-btn--sm" onClick={() => setAsbobOzgar(true)}>{t('O‘zgartirish')}</button></>}
          {yaroqli === false && <SChip rang="danger">{t('Qiyoslash muddati o‘tgan')}</SChip>}
        </div>
        {!asbobOzgar && <Manbasi matn="Manba: oxirgi aktingiz (shu qurilmada)" />}
        {asbobOzgar && <div className="grid gap-2 sm:grid-cols-4">
          <label className={lbl}>{t('Nomi (taxeometr, nivelir)')}<input className={inp} value={asbob.nom} onChange={(e) => setAsbob({ ...asbob, nom: e.target.value })} /></label>
          <label className={lbl}>{t('Zavod raqami')}<input className={inp} value={asbob.raqam} onChange={(e) => setAsbob({ ...asbob, raqam: e.target.value })} /></label>
          <label className={lbl}>{t('Qiyoslangan sana')}<input type="date" className={inp} value={asbob.tekshiruv} onChange={(e) => setAsbob({ ...asbob, tekshiruv: e.target.value })} /></label>
          <label className={lbl}>{t('Amal qilish muddati')}<input type="date" className={inp} value={asbob.amal} onChange={(e) => setAsbob({ ...asbob, amal: e.target.value })} /></label>
        </div>}
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {!reper && <label className={lbl}>{t('Dopusk plan bo‘yicha, mm')}<input inputMode="decimal" className={inp} value={dopPlan} onChange={(e) => setDopPlan(e.target.value)} /></label>}
        {!reper && <label className={lbl}>{t('Dopusk balandlik bo‘yicha, mm')}<input inputMode="decimal" className={inp} value={dopBal} onChange={(e) => setDopBal(e.target.value)} /></label>}
        <label className={lbl}>{t('Bajardi (geodezist)')}<input className={inp} value={bajardi} onChange={(e) => setBajardi(e.target.value)} maxLength={200} /></label>
      </div>
      <div className="text-[12px] font-medium">{reper ? t('Reperlar (loyiha koordinatalari, m)') : t('Nuqtalar: loyiha va haqiqiy koordinatalar, m')}</div>
      <ul className="flex flex-col gap-1">{nuqtalar.map((n, i) => {
        const h = hisob[i];
        const maydon = (k: keyof NuqtaKirish, nom: string) => <input className={`${inp} mt-0`} inputMode="decimal" placeholder={t(nom)} aria-label={t(nom)} value={n[k] ?? ''} onChange={(e) => ozgar(i, k, e.target.value)} />;
        return (
          <li key={i} className={`grid gap-1 rounded border border-border p-1 ${reper ? 'grid-cols-4' : 'grid-cols-3 sm:grid-cols-8'}`} data-testid="nuqta-qator">
            <input className={`${inp} mt-0`} placeholder={t('Nuqta')} aria-label={t('Nuqta')} value={n.nom} onChange={(e) => ozgar(i, 'nom', e.target.value)} />
            {maydon('x_l', 'X loyiha')}{maydon('y_l', 'Y loyiha')}{maydon('z_l', 'H loyiha')}
            {!reper && <>{maydon('x_h', 'X haqiqiy')}{maydon('y_h', 'Y haqiqiy')}{maydon('z_h', 'H haqiqiy')}</>}
            {!reper && <span className="col-span-3 flex min-h-[40px] flex-wrap items-center gap-1 text-[12px] sm:col-span-1">{!h ? null : h.xato ? <SChip rang="warn">{t(h.xato)}</SChip> : <>
              {h.plan != null && <span>{t('plan')} {h.plan} {t('mm')}</span>}{h.dz != null && <span>ΔH {h.dz}</span>}
              <SChip rang={h.ichida === true ? 'ok' : h.ichida === false ? 'danger' : 'dim'}>{h.ichida === true ? t('ichida') : h.ichida === false ? t('chetda') : t('dopusk yo‘q')}</SChip></>}</span>}
          </li>
        );
      })}</ul>
      <div className="flex flex-wrap gap-2 text-[12px]">
        <button type="button" className="fz-btn fz-btn--sm min-h-[40px]" onClick={() => setNuqtalar((s) => [...s, boshNuqta()])}>{t('+ Nuqta')}</button>
        {!reper && <span className="self-center">{t('Nuqtalar')}: {toliq.length} · <span className={toliq.some((h) => h.ichida === false) ? 'text-danger' : ''}>{t('Chetda')}: {toliq.filter((h) => h.ichida === false).length}</span></span>}
      </div>
      <fieldset className="flex flex-wrap gap-3 text-[13px]"><legend className="text-[12px] text-text-dim">{t('Imzochilar (imzochilar ma’lumotnomasidan olinadi)')}</legend>
        {(['texnadzor', 'pudratchi', 'zakazchik', 'loyihachi'] as const).map((r) => (
          <label key={r} className="flex min-h-[40px] items-center gap-1"><input type="checkbox" checked={rollar.includes(r)} onChange={(e) => setRollar((s) => (e.target.checked ? [...s, r] : s.filter((x) => x !== r)))} />{t(ROL_NOMI[r])}</label>
        ))}
      </fieldset>
      <label className={lbl}>{t('Fayl (skan, PDF, DWG)')}<input type="file" className="mt-1 block min-h-[40px] text-[13px]" onChange={(e) => setFayl(e.target.files?.[0] ?? null)} /></label>
      {!yoqilgan && <SifatYoqOgoh sabab={SIFAT_YOQ_SABAB} />}
      {xato && <div className="text-[12px] text-warn" role="status">{t(xato)}</div>}
      <div className="flex gap-2">
        <button type="button" className="fz-btn fz-btn--primary min-h-[44px] flex-1" disabled={band || !!xato || !yoqilgan} onClick={() => void saqla()} data-testid="geodez-saqla">{band ? t('Saqlanmoqda…') : t('Saqlash')}</button>
        <button type="button" className="fz-btn min-h-[44px]" onClick={onYop}>{t('Yopish')}</button>
      </div>
    </div>
  );
}
const ROL_NOMI: Record<string, string> = { texnadzor: 'Texnik nazorat', pudratchi: 'Pudratchi', zakazchik: 'Buyurtmachi', loyihachi: 'Loyihachi (mualliflik nazorati)', subpudratchi: 'Subpudratchi' };

/* ───── Hujjat kartalari (sxema / geodezik akt) ───── */
export function SxemaKarta({ s, ish = null, obyektNom, kompaniyaId, yoqilgan, onBekor, bekorMumkin = true }: { s: SxemaYozuv; ish?: string | null; obyektNom: string; kompaniyaId: number; yoqilgan: boolean; onBekor: () => void; bekorMumkin?: boolean }) {
  const [ochiq, setOchiq] = useState(false);
  return (
    <li className="rounded border border-border px-2 py-1.5 text-[13px]" data-testid="sxema-karta">
      <div className="flex flex-wrap items-center justify-between gap-1"><span className="font-medium">{s.nom}</span><span className="text-[12px] text-text-mute">{s.sana}</span></div>
      <div className="mt-0.5 flex flex-wrap gap-1 text-[12px]">
        {s.aosrRaqam && <SChip rang="dim">АОСР № {s.aosrRaqam}</SChip>}{s.varaq && <SChip rang="dim">{t('varaq')} {s.varaq}</SChip>}
        <SChip rang={s.chetdaSoni ? 'danger' : 'ok'}>{s.chetdaSoni ? t('{n} ta o‘lchov chetda', { n: s.chetdaSoni }) : t('{n} ta o‘lchov, hammasi dopuskda', { n: s.olchovSoni })}</SChip>
        <SChip rang={s.fayl ? 'ok' : 'warn'}>{s.fayl ? `${t('Fayl')}: ${s.fayl}` : t('Fayl biriktirilmagan')}</SChip>
      </div>
      <div className="mt-1 flex flex-wrap gap-1">
        <button type="button" className="fz-btn fz-btn--sm min-h-[36px]" aria-expanded={ochiq} onClick={() => setOchiq((x) => !x)}>{ochiq ? t('Yopish') : t('Rasmiy ko‘rinish')}</button>
        {bekorMumkin && <BekorTugma kompaniyaId={kompaniyaId} tur="sxema" id={s.id} yoqilgan={yoqilgan} onBekor={onBekor} />}
      </div>
      {ochiq && <RasmiyKorinish tur="ijro_sxema" jadval={ijroSxemaHujjat({ obyekt: obyektNom, ish, sxema: s })} />}
    </li>
  );
}
export function GeodezKarta({ g, ish = null, obyektNom, kompaniyaId, yoqilgan, onBekor, bekorMumkin = true }: { g: GeodezYozuv; ish?: string | null; obyektNom: string; kompaniyaId: number; yoqilgan: boolean; onBekor: () => void; bekorMumkin?: boolean }) {
  const [ochiq, setOchiq] = useState(false);
  const topilmadi = g.imzochilar.filter((i) => i.topilmadi).map((i) => t(ROL_NOMI[i.rol] ?? i.rol));
  return (
    <li className="rounded border border-border px-2 py-1.5 text-[13px]" data-testid="geodez-karta">
      <div className="flex flex-wrap items-center justify-between gap-1"><span className="font-medium">{t(GEODEZ_TUR_NOMI[g.tur])} № {g.raqam}</span><span className="text-[12px] text-text-mute">{g.sana}</span></div>
      <div className="mt-0.5 flex flex-wrap gap-1 text-[12px]">
        {g.joy && <SChip rang="dim">{g.joy}</SChip>}
        {g.tur !== 'reper' && <SChip rang={g.chetdaSoni ? 'danger' : 'ok'}>{g.chetdaSoni ? t('{n} ta nuqta chetda', { n: g.chetdaSoni }) : t('{n} ta nuqta, hammasi dopuskda', { n: g.nuqtaSoni })}</SChip>}
        <SChip rang="dim">{g.asbobNom}</SChip>
        {topilmadi.length > 0 && <SChip rang="warn">{t('Imzochi topilmadi')}: {topilmadi.join(', ')}</SChip>}
      </div>
      <div className="mt-1 flex flex-wrap gap-1">
        <button type="button" className="fz-btn fz-btn--sm min-h-[36px]" aria-expanded={ochiq} onClick={() => setOchiq((x) => !x)}>{ochiq ? t('Yopish') : t('Rasmiy ko‘rinish')}</button>
        {bekorMumkin && <BekorTugma kompaniyaId={kompaniyaId} tur="geodez" id={g.id} yoqilgan={yoqilgan} onBekor={onBekor} />}
      </div>
      {ochiq && <RasmiyKorinish tur="geodezik_akt" jadval={geodezAktHujjat({ obyekt: obyektNom, ish, akt: g })} />}
    </li>
  );
}
function BekorTugma({ kompaniyaId, tur, id, yoqilgan, onBekor }: { kompaniyaId: number; tur: 'sxema' | 'geodez'; id: number; yoqilgan: boolean; onBekor: () => void }) {
  const [ochiq, setOchiq] = useState(false); const [sabab, setSabab] = useState(''); const [band, setBand] = useState(false);
  const faqatOqish = useFaqatOqish();
  const yubor = async () => {
    setBand(true);
    try { const r = await ijroBekor({ kompaniyaId, tur, yozuvId: id, sabab: sabab.trim() }); if (!r.ok) { toast(t(r.xato), 'danger'); return; } toast(t('Bekor qilindi.'), 'ok'); onBekor(); }
    finally { setBand(false); }
  };
  if (faqatOqish) return null;
  return <>
    <button type="button" className="fz-btn fz-btn--sm min-h-[36px]" disabled={!yoqilgan} onClick={() => setOchiq((x) => !x)}>{t('Bekor qilish')}</button>
    {ochiq && <span className="flex w-full gap-1"><input className={`${inp} mt-0 flex-1`} aria-label={t('Bekor qilish sababi')} placeholder={t('Bekor qilish sababi')} value={sabab} onChange={(e) => setSabab(e.target.value)} />
      <button type="button" className="fz-btn fz-btn--sm min-h-[40px]" disabled={band || sabab.trim().length < 3} onClick={() => void yubor()}>{t('Tasdiqlash')}</button></span>}
  </>;
}

/** Hujjat bog'langan ish nomi: qator bo'yicha yoki АОСР ishlari; topilmasa null (hujjatda «—»). */
export function ishNomlari(ijro: { qamrov: readonly { qator_id: number; nom: string | null }[]; aosrBog: ReadonlyMap<number, readonly number[]> } | null, grafik: readonly { id: number; nom: string }[] = []) {
  const nom = new Map<number, string>(grafik.map((x) => [x.id, x.nom] as const));
  for (const c of ijro?.qamrov ?? []) if (c.nom) nom.set(c.qator_id, c.nom);
  return (y: { qatorId: number | null; aosrId: number | null }): string | null => {
    const ids = y.qatorId ? [y.qatorId] : y.aosrId ? ijro?.aosrBog.get(y.aosrId) ?? [] : [];
    return ids.map((i) => nom.get(i)).filter(Boolean).join('; ') || null;
  };
}

/* ───── Geodezist ish ekrani ───── */
type GeodezistManba = { manba: Awaited<ReturnType<typeof geodezistManbaOl>>; sifat: SifatOqish<IjroRoyxat> };
export const NAVBAT_TUR: Record<NavbatQator['tur'], { nom: string; geodez: GeodezTur | null }> = {
  razbivka: { nom: 'Razbivka kerak', geodez: 'razbivka' }, syomka: { nom: 'Ijro s‘yomkasi kerak', geodez: 'syomka' }, sxema: { nom: 'Ijro sxemasi kerak', geodez: null },
};
export function GeodezistKorinish({ kompaniyaId, obyektId, obyektNom, bugun, tayyor }: { kompaniyaId: number; obyektId: number; obyektNom: string; bugun: string; tayyor?: GeodezistManba }) {
  const [data, setData] = useState<GeodezistManba | null>(tayyor ?? null);
  const [n, setN] = useState(0);
  const faqatOqish = useFaqatOqish();
  const [ochiq, setOchiq] = useState<{ kalit: string; tur: 'geodez' | 'sxema'; geodez: GeodezTur; aosrId: number | null; qatorId: number | null; nom: string | null } | null>(null);
  useEffect(() => {
    if (tayyor) return; let b = false; setData(null);
    void Promise.all([geodezistManbaOl({ kompaniyaId, obyektId }), ijroRoyxatOl(kompaniyaId, obyektId)]).then(([manba, sifat]) => { if (!b) setData({ manba, sifat }); });
    return () => { b = true; };
  }, [kompaniyaId, obyektId, n, tayyor]);
  const yangila = () => { setOchiq(null); setN((x) => x + 1); };
  const ijro: IjroRoyxat = data?.sifat.ok ? data.sifat.data : { sxemalar: [], geodez: [] };
  const navbat = useMemo(() => {
    if (!data || !data.manba.ijro.ok) return null;
    const i = data.manba.ijro;
    return geodezistNavbati({ bugun, grafik: data.manba.grafik.ok ? data.manba.grafik.qatorlar : null, aosrlar: i.aosrlar, aosrBog: i.aosrBog, qamrov: i.qamrov, ijro });
  }, [data, bugun, ijro]);
  if (!data) return <div className="text-[13px] text-text-mute" aria-busy="true">{t('Yuklanmoqda…')}</div>;
  const yoqilgan = data.sifat.ok;
  const ishNomi = ishNomlari(data.manba.ijro.ok ? data.manba.ijro : null, data.manba.grafik.ok ? data.manba.grafik.qatorlar : []);
  const yangiAkt = (tur: GeodezTur) => setOchiq({ kalit: 'yangi', tur: 'geodez', geodez: tur, aosrId: null, qatorId: null, nom: null });
  return (
    <div className="flex flex-col gap-3" data-testid="maydon-geodezist">
      {!data.sifat.ok && <SifatYoqOgoh sabab={data.sifat.yoq ? SIFAT_YOQ_SABAB : data.sifat.sabab} />}
      <section className="rounded-md border border-border p-3" aria-label={t('Kutilayotgan ishlar')}>
        <h3 className="mb-2 text-[14px] font-semibold">{t('Kutilayotgan ishlar')} {navbat && <span className="text-[12px] font-normal text-text-mute">({navbat.length})</span>}</h3>
        {!data.manba.ijro.ok && <div className="text-[13px] text-text-dim">{t('ma’lumot yo‘q')} ({t(data.manba.ijro.sabab)})</div>}
        {!data.manba.grafik.ok && <div className="mb-1 text-[12px] text-text-dim">{t('Kalendar reja')}: {t('ma’lumot yo‘q')} ({t(data.manba.grafik.sabab)})</div>}
        {navbat && navbat.length === 0 && <div className="text-[13px] text-text-mute">{t('Hozircha razbivka yoki s‘yomka kutayotgan ish yo‘q')}</div>}
        {navbat && navbat.length > 0 && <ul className="flex flex-col gap-1">{navbat.slice(0, 50).map((q) => (
          <li key={q.kalit} className="rounded border border-border px-2 py-1.5 text-[13px]" data-testid="navbat-qator">
            <button type="button" className="flex w-full min-h-[44px] flex-col items-start text-left" aria-expanded={ochiq?.kalit === q.kalit} disabled={faqatOqish}
              onClick={() => setOchiq(ochiq?.kalit === q.kalit ? null : { kalit: q.kalit, tur: NAVBAT_TUR[q.tur].geodez ? 'geodez' : 'sxema', geodez: NAVBAT_TUR[q.tur].geodez ?? 'syomka', aosrId: q.aosrId, qatorId: q.qatorId, nom: q.nom })}>
              <span className="flex flex-wrap items-center gap-1"><SChip rang={q.kechikish ? 'danger' : 'warn'}>{t(NAVBAT_TUR[q.tur].nom)}</SChip><span className="font-medium">{q.kod ? `${q.kod} · ` : ''}{q.nom}</span></span>
              <span className="text-[12px] text-text-mute">{t(q.sabab)}{q.muddat ? ` · ${q.muddat}` : ''}</span>
            </button>
            {ochiq?.kalit === q.kalit && (ochiq.tur === 'geodez'
              ? <GeodezForma kompaniyaId={kompaniyaId} obyektId={obyektId} tur={ochiq.geodez} aosrId={ochiq.aosrId} qatorId={ochiq.qatorId} ishNom={ochiq.nom} mavjud={ijro.geodez} yoqilgan={yoqilgan} onSaqlandi={yangila} onYop={() => setOchiq(null)} />
              : <SxemaForma kompaniyaId={kompaniyaId} obyektId={obyektId} aosrId={ochiq.aosrId} qatorId={ochiq.qatorId} ishNom={ochiq.nom ?? ''} yoqilgan={yoqilgan} onSaqlandi={yangila} onYop={() => setOchiq(null)} />)}
          </li>
        ))}</ul>}
        <div className="mt-2 text-[11px] text-text-mute">{t('Manba')}: {t('Kalendar reja (7 kun ichida boshlanadigan ishlar), imzolanmagan АОСР, fakt hajmi bor yashirin ishlar')}</div>
      </section>
      {!faqatOqish && <section className="rounded-md border border-border p-3" aria-label={t('Yangi geodezik akt')}>
        <h3 className="mb-2 text-[14px] font-semibold">{t('Yangi geodezik akt')}</h3>
        <div className="flex flex-wrap gap-1">{(['razbivka', 'reper', 'syomka'] as const).map((k) => <button key={k} type="button" className="fz-btn min-h-[44px]" onClick={() => yangiAkt(k)}>{t(GEODEZ_TUR_NOMI[k])}</button>)}</div>
        {ochiq?.kalit === 'yangi' && <GeodezForma kompaniyaId={kompaniyaId} obyektId={obyektId} tur={ochiq.geodez} aosrId={null} qatorId={null} ishNom={null} mavjud={ijro.geodez} yoqilgan={yoqilgan} onSaqlandi={yangila} onYop={() => setOchiq(null)} />}
      </section>}
      {data.sifat.ok && (
        <section className="rounded-md border border-border p-3" aria-label={t('Obyekt geodezik hujjatlari')}>
          <h3 className="mb-2 text-[14px] font-semibold">{t('Obyekt geodezik hujjatlari')} <span className="text-[12px] font-normal text-text-mute">({ijro.geodez.length + ijro.sxemalar.length})</span></h3>
          {ijro.geodez.length + ijro.sxemalar.length === 0 ? <div className="text-[13px] text-text-mute">{t('Hali hujjat yozilmagan')}</div> : (
            <ul className="flex flex-col gap-1">
              {ijro.geodez.map((g) => <GeodezKarta key={`g${g.id}`} g={g} ish={ishNomi(g)} obyektNom={obyektNom} kompaniyaId={kompaniyaId} yoqilgan={yoqilgan} onBekor={yangila} />)}
              {ijro.sxemalar.map((s) => <SxemaKarta key={`s${s.id}`} s={s} ish={ishNomi(s)} obyektNom={obyektNom} kompaniyaId={kompaniyaId} yoqilgan={yoqilgan} onBekor={yangila} />)}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
