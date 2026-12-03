/**
 * 1C «оборотно-сальдовая ведомость» (ОСВ) PARSERI (S6): davr boshi saldo / davr oboroti / davr oxiri saldo (har biri Debet+Kredit = 6 ustun),
 * hisob qatorlari va ularning ostidagi analitika qatorlari (kontragent → shartnoma). Hech bir real fayl tuzilishi qattiq yozilmagan:
 * «Дебет/Кредит» sarlavha qatori taxmin qilinadi, hisob kodi — 4 raqam yoki NN.NN (guruh: 2 raqam).
 * Pul — TIYIN (butun son): float yig'indi xatosi yo'q. Hisob-kitob faqat solishtirish/ko'rik; daftarga yozish mavjud `t2_bux_saldo_import_v1` orqali.
 * ESLATMA (T, bosh buxgalter tasdiqlasin): 1C ОСВ da nol katak BO'SH bosiladi — hisob qatori ichida bo'sh katak = 0 (qator sonli bo'lsa).
 * Hisob/ustun topilmasa — natija `ok:false` (hech narsa taxmin bilan to'ldirilmaydi).
 */
import { sonOl, type Cell, type Grid } from '../qarzdorlik/parse';
import { qidiruvKaliti } from '../../i18n/lotin-kirill';
import { tiyin } from '../nakopitelniy-svod';
import { shartnomaKaliti } from '../sverka-1c/reja';
import { hisobKodi, type SaldoMoslik } from './saldo';
import type { SaldoQator } from '../../api/t2-bux-hisob';

export type OsvSon = { ochDt: number; ochKt: number; dt: number; kt: number; yopDt: number; yopKt: number };
export type OsvAnalitikaTur = 'kontragent' | 'shartnoma' | 'boshqa';
export type OsvAnalitika = OsvSon & { nom: string; tur: OsvAnalitikaTur; kontragentNom: string | null; guruh: boolean; qator: number };
export type OsvQator = OsvSon & { hisob: string; nom: string; daraja: 2 | 4; qator: number; analitika: OsvAnalitika[] };
export type OsvOgoh = { daraja: 'xato' | 'ogoh'; kod: string; hisob?: string; qator?: number; tafsilot?: string; farqTiyin?: number };
export type OsvParse = {
  ok: boolean; xato: string | null;
  /** Solishtiriladigan qatorlar: 4 raqamli hisoblar; bo'lmasa 2 raqamli (guruh). */
  qatorlar: OsvQator[]; guruhlar: OsvQator[]; daraja: 2 | 4 | null;
  /** «Итого/Jami» qatori (bo'lsa). */
  jami: OsvSon | null; davr: { dan: string; gacha: string } | null; otkazildi: number;
};

const matn = (c: Cell): string => (c == null || c instanceof Date ? '' : String(c).replace(/ /g, ' ').replace(/\s+/g, ' ').trim());
const DT_RE = /^(дебет|debet|debit)/i; const KT_RE = /^(кредит|kredit|credit)/i;
const JAMI_RE = /^(итого|всего|jami|total|итог)/i;
const SHARTNOMA_RE = /(^|\s)(дог\.?|договор|shartnoma|contract|контракт)(\s|№|$)|(^|\s)№\s*\S|\sот\s+\d{1,2}\.\d{1,2}\.\d{2,4}/i;
const SANA_RE = /(\d{1,2})\.(\d{1,2})\.(\d{4})/g;

const t = (c: Cell): number => tiyin(sonOl(c));
const nol = (): OsvSon => ({ ochDt: 0, ochKt: 0, dt: 0, kt: 0, yopDt: 0, yopKt: 0 });
export const OSV_MAYDON: ReadonlyArray<keyof OsvSon> = ['ochDt', 'ochKt', 'dt', 'kt', 'yopDt', 'yopKt'];

/** Hisob kodi: «60» (guruh, 2 raqam) yoki «6010»/«60.10» (4 raqam). */
export function osvHisobKodi(c: Cell): { kod: string; daraja: 2 | 4 } | null {
  const s = matn(c);
  const q = hisobKodi(s); if (q) return { kod: q, daraja: 4 };
  const m = /^(\d{2})$/.exec(s); return m ? { kod: m[1], daraja: 2 } : null;
}

const iso = (d: string, m: string, y: string) => `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
function davrTop(grid: Grid, chegara: number): { dan: string; gacha: string } | null {
  for (let r = 0; r < Math.min(grid.length, chegara); r++) {
    for (const c of grid[r] ?? []) {
      const s = matn(c); if (!s) continue;
      const all = [...s.matchAll(SANA_RE)];
      if (all.length >= 2) return { dan: iso(all[0][1], all[0][2], all[0][3]), gacha: iso(all[1][1], all[1][2], all[1][3]) };
    }
  }
  return null;
}

/** Sarlavha qatori: «Дебет/Кредит» katakchalari ≥ 6 (3 jufti). Qaytaradi: qator indeksi va 6 ustun (ochDt, ochKt, dt, kt, yopDt, yopKt). */
function ustunTop(grid: Grid): { boshQator: number; ust: number[] } | null {
  for (let r = 0; r < Math.min(grid.length, 25); r++) {
    const row = grid[r] ?? []; const ust: number[] = [];
    let dt = 0; let kt = 0;
    row.forEach((c, i) => { const s = matn(c); if (DT_RE.test(s)) { ust.push(i); dt++; } else if (KT_RE.test(s)) { ust.push(i); kt++; } });
    if (dt === 3 && kt === 3) {
      // tartib: Dt,Kt,Dt,Kt,Dt,Kt (1C standart). Aralash bo'lsa — taxmin qilinmaydi.
      const tartib = ust.map((i) => (DT_RE.test(matn(row[i])) ? 'd' : 'k')).join('');
      if (tartib === 'dkdkdk') return { boshQator: r + 1, ust };
    }
  }
  return null;
}

const bosh = (xato: string, davr: OsvParse['davr'] = null): OsvParse => ({ ok: false, xato, qatorlar: [], guruhlar: [], daraja: null, jami: null, davr, otkazildi: 0 });

/** ОСВ gridini o'qiydi. Tasniflash: hisob kodi qatori → hisob; kod bo'lmagan sonli qator → oxirgi hisobning analitikasi; «Итого» → jami. */
export function osvOqi(grid: Grid): OsvParse {
  const davr = davrTop(grid, 15);
  const u = ustunTop(grid);
  if (!u) return bosh('USTUN_TOPILMADI', davr);
  const birinchiSon = u.ust[0];
  const hisoblar: OsvQator[] = []; let jami: OsvSon | null = null; let otkazildi = 0;
  let joriy: OsvQator | null = null; let oxirgiKontragent: string | null = null;
  for (let r = u.boshQator; r < grid.length; r++) {
    const row = grid[r] ?? [];
    const matnlar = row.slice(0, birinchiSon).map(matn).filter(Boolean);
    const sonlar = u.ust.map((i) => t(row[i]));
    const sonliMi = u.ust.some((i) => sonOl(row[i]) != null);
    const son: OsvSon = { ochDt: sonlar[0], ochKt: sonlar[1], dt: sonlar[2], kt: sonlar[3], yopDt: sonlar[4], yopKt: sonlar[5] };
    if (matnlar.length === 0) { if (sonliMi) otkazildi++; continue; }
    if (JAMI_RE.test(matnlar[0])) { if (sonliMi) jami = son; continue; }
    const kod = osvHisobKodi(matnlar[0]);
    if (kod) {
      if (!sonliMi) { otkazildi++; continue; }
      joriy = { ...son, hisob: kod.kod, nom: matnlar[1] ?? '', daraja: kod.daraja, qator: r + 1, analitika: [] };
      hisoblar.push(joriy); oxirgiKontragent = null; continue;
    }
    if (!sonliMi || !joriy) { otkazildi++; continue; }
    const nom = matnlar[0];
    const tur: OsvAnalitikaTur = SHARTNOMA_RE.test(nom) ? 'shartnoma' : 'kontragent';
    if (tur === 'kontragent') oxirgiKontragent = nom;
    joriy.analitika.push({ ...son, nom, tur, kontragentNom: tur === 'shartnoma' ? oxirgiKontragent : null, guruh: false, qator: r + 1 });
  }
  // kontragent qatori ostida shartnoma qatorlari bo'lsa — kontragent yig'indi (guruh), ikki marta sanalmaydi
  for (const h of hisoblar) for (const a of h.analitika) if (a.tur === 'kontragent' && h.analitika.some((x) => x.tur === 'shartnoma' && x.kontragentNom === a.nom)) a.guruh = true;
  if (hisoblar.length === 0) return { ...bosh('HISOB_TOPILMADI', davr), jami, otkazildi };
  const to4 = hisoblar.filter((h) => h.daraja === 4);
  const daraja: 2 | 4 = to4.length > 0 ? 4 : 2;
  return { ok: true, xato: null, qatorlar: hisoblar.filter((h) => h.daraja === daraja), guruhlar: hisoblar.filter((h) => h.daraja !== daraja), daraja, jami, davr, otkazildi };
}

/* ───────────── ko'rik (tekshiruv) ───────────── */

const ochilish = (s: OsvSon) => s.ochDt - s.ochKt;
const yopilish = (s: OsvSon) => s.yopDt - s.yopKt;
export const osvOchilish = ochilish; export const osvYopilish = yopilish;

/** Yig'indi: tiyin butun son. */
export function osvYigindi(qatorlar: ReadonlyArray<OsvSon>): OsvSon {
  const j = nol(); for (const q of qatorlar) for (const k of OSV_MAYDON) j[k] += q[k]; return j;
}

/**
 * Ko'rik: (1) har hisobda ochilish + Dt − Kt = yopilish; (2) jami Dt = jami Kt har uch blokda (muvozanat);
 * (3) «Итого» qatori bilan yig'indi; (4) analitika yig'indisi = hisob qatori; (5) guruh (2 raqam) = ichki hisoblar; (6) hisob takrori.
 * `xato` — yozishni to'xtatadi; `ogoh` — foydalanuvchi ko'rib chiqadi.
 */
export function osvKoruv(p: OsvParse): OsvOgoh[] {
  const o: OsvOgoh[] = [];
  if (!p.ok) return [{ daraja: 'xato', kod: p.xato ?? 'OSV_XATO' }];
  const korilgan = new Set<string>();
  for (const q of p.qatorlar) {
    if (korilgan.has(q.hisob)) o.push({ daraja: 'xato', kod: 'HISOB_TAKROR', hisob: q.hisob, qator: q.qator }); korilgan.add(q.hisob);
    const f = ochilish(q) + q.dt - q.kt - yopilish(q);
    if (f !== 0) o.push({ daraja: 'xato', kod: 'QATOR_SALDO_FARQ', hisob: q.hisob, qator: q.qator, farqTiyin: f, tafsilot: 'ochilish + Dt − Kt ≠ yopilish' });
    if (q.analitika.length > 0) {
      const yaprok = q.analitika.filter((a) => !a.guruh);
      const j = osvYigindi(yaprok);
      for (const k of OSV_MAYDON) if (j[k] !== q[k]) { o.push({ daraja: 'ogoh', kod: 'ANALITIKA_FARQ', hisob: q.hisob, qator: q.qator, farqTiyin: j[k] - q[k], tafsilot: k }); break; }
    }
  }
  const J = osvYigindi(p.qatorlar);
  if (J.ochDt !== J.ochKt) o.push({ daraja: 'xato', kod: 'JAMI_OCHILISH_DT_KT', farqTiyin: J.ochDt - J.ochKt });
  if (J.dt !== J.kt) o.push({ daraja: 'xato', kod: 'JAMI_OBOROT_DT_KT', farqTiyin: J.dt - J.kt });
  if (J.yopDt !== J.yopKt) o.push({ daraja: 'xato', kod: 'JAMI_YOPILISH_DT_KT', farqTiyin: J.yopDt - J.yopKt });
  if (p.jami) for (const k of OSV_MAYDON) if (p.jami[k] !== J[k]) { o.push({ daraja: 'xato', kod: 'JAMI_QATOR_FARQ', farqTiyin: J[k] - p.jami[k], tafsilot: k }); break; }
  for (const g of p.guruhlar) {
    const ich = p.qatorlar.filter((q) => q.hisob.startsWith(g.hisob));
    if (ich.length === 0) continue;
    const j = osvYigindi(ich);
    for (const k of OSV_MAYDON) if (j[k] !== g[k]) { o.push({ daraja: 'ogoh', kod: 'GURUH_FARQ', hisob: g.hisob, qator: g.qator, farqTiyin: j[k] - g[k], tafsilot: k }); break; }
  }
  return o;
}

/* ───────────── boshlang'ich saldo qatorlari (mavjud t2_bux_saldo_import_v1) ───────────── */

/** tiyin (butun) → «1234.50» matn; server numeric(18,2) sifatida qabul qiladi. */
export function tiyinMatn(n: number): string {
  const a = Math.abs(n); const s = `${Math.floor(a / 100)}.${String(a % 100).padStart(2, '0')}`; return n < 0 ? `-${s}` : s;
}

export type OsvSaldoNatija = { mumkin: boolean; sabab: string | null; qatorlar: SaldoQator[]; otkazildi: number; moslanmadi: number };

/**
 * ОСВ ning DAVR BOSHI saldosini RPC qatorlariga aylantiradi. Faqat 4 raqamli hisoblar (2 raqamli ОСВ — import qilinmaydi: hisob kodi noaniq).
 * Analitika (kontragent/shartnoma) faqat yig'indisi hisob qatoriga TENG kelganda ishlatiladi; aks holda hisob jami (analitikasiz) yoziladi —
 * hech qachon taxmin bilan taqsimlanmaydi. Moslanmagan analitika — analitikasiz, hisoblanadi (`moslanmadi`).
 */
export function osvSaldoQatorlar(p: OsvParse, moslik: SaldoMoslik): OsvSaldoNatija {
  if (!p.ok) return { mumkin: false, sabab: p.xato, qatorlar: [], otkazildi: 0, moslanmadi: 0 };
  if (p.daraja !== 4) return { mumkin: false, sabab: 'HISOB_2_RAQAM', qatorlar: [], otkazildi: 0, moslanmadi: 0 };
  const kMap = new Map<string, number>();
  for (const k of moslik.kontragentlar) { kMap.set(qidiruvKaliti(k.nom), k.id); if (k.inn) kMap.set(qidiruvKaliti(k.inn), k.id); }
  const shMap = new Map<string, Array<{ id: number; kontragent_id: number | null }>>();
  for (const s of moslik.shartnomalar) { const kk = shartnomaKaliti(s.raqam); shMap.set(kk, [...(shMap.get(kk) ?? []), s]); }
  const qatorlar: SaldoQator[] = []; let otkazildi = 0; let moslanmadi = 0;
  const yoz = (hisob: string, dt: number, kt: number, ex?: Partial<SaldoQator>) => {
    qatorlar.push({ hisob, dt: dt ? tiyinMatn(dt) : null, kt: kt ? tiyinMatn(kt) : null, ...ex });
  };
  for (const q of p.qatorlar) {
    if (q.ochDt === 0 && q.ochKt === 0) { otkazildi++; continue; }
    const yaprok = q.analitika.filter((a) => !a.guruh);
    const j = osvYigindi(yaprok);
    if (yaprok.length === 0 || j.ochDt !== q.ochDt || j.ochKt !== q.ochKt) { yoz(q.hisob, q.ochDt, q.ochKt); continue; }
    for (const a of yaprok) {
      if (a.ochDt === 0 && a.ochKt === 0) continue;
      const ex: Partial<SaldoQator> = {};
      if (a.tur === 'shartnoma') {
        const mos = shMap.get(shartnomaKaliti(a.nom));
        if (mos && mos.length === 1) { ex.shartnoma_id = mos[0].id; if (mos[0].kontragent_id != null) ex.kontragent_id = mos[0].kontragent_id; }
        if (ex.kontragent_id == null && a.kontragentNom) { const k = kMap.get(qidiruvKaliti(a.kontragentNom)); if (k != null) ex.kontragent_id = k; }
        if (ex.shartnoma_id == null && ex.kontragent_id == null) moslanmadi++;
      } else {
        const k = kMap.get(qidiruvKaliti(a.nom));
        if (k != null) ex.kontragent_id = k; else moslanmadi++;
      }
      yoz(q.hisob, a.ochDt, a.ochKt, ex);
    }
  }
  return { mumkin: true, sabab: null, qatorlar, otkazildi, moslanmadi };
}
