/**
 * Excel/CSV -> ko'rish modeli (faqat o'qish). Formulalar qayta hisoblanmaydi: faylda saqlangan qiymat ko'rsatiladi.
 * Son formati, birlashgan kataklar, ustun eni va qator balandligi mavjud `xlsx` kutubxonasi bergan darajada.
 * Yashirin qator/ustunlar (texnik ustunlar) ko'rsatilmaydi.
 */
import * as XLSX from 'xlsx';
import { strFromU8, unzipSync } from 'fflate';

export const MAX_QATOR = 100_000;
export const MAX_USTUN = 256;
export const QATOR_BALAND = 24;

export type JadvalQator = { /** Fayldagi qator raqami (1 dan). */ n: number; /** Ustun indeksi -> matn. */ m: Record<number, string>; /** O'ngga tekislanadigan (son) ustunlar. */ s?: number[] };
export type Birlashma = { r: number; c: number; rs: number; cs: number };
export type JadvalVaraq = {
  nom: string; ustunlar: number[]; qatorlar: JadvalQator[]; balandlik: number[]; birlashmalar: Birlashma[];
  /** Yuqorida qotib turadigan qatorlar soni. */
  muzlatilgan: number;
  kesilgan: boolean;
};

function matnDekod(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1251').decode(b); }
}

/** XLSX ichidagi «qotirilgan qator» (freeze panes) — kutubxona o'qimaydi, shuning uchun varaq XML boshidan olinadi. */
function qotirilganlar(bayt: Uint8Array): number[] {
  if (bayt[0] !== 0x50 || bayt[1] !== 0x4b) return [];
  try {
    const z = unzipSync(bayt, { filter: (f) => f.originalSize <= 40 * 1024 * 1024 && /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml)$/.test(f.name) });
    const wb = z['xl/workbook.xml'], rel = z['xl/_rels/workbook.xml.rels'];
    if (!wb || !rel) return [];
    const nishon = new Map<string, string>();
    for (const m of strFromU8(rel).matchAll(/<Relationship\b[^>]*>/g)) {
      const id = /\bId="([^"]+)"/.exec(m[0])?.[1], t = /\bTarget="([^"]+)"/.exec(m[0])?.[1];
      if (id && t) nishon.set(id, t.startsWith('/') ? t.slice(1) : 'xl/' + t);
    }
    return [...strFromU8(wb).matchAll(/<sheet\b[^>]*\br:id="([^"]+)"[^>]*>/g)].map((m) => {
      const x = z[nishon.get(m[1]) ?? ''];
      const pane = x ? /<pane\b[^>]*>/.exec(strFromU8(x.subarray(0, 6000)))?.[0] : undefined;
      return pane && /state="frozen(Split)?"/.test(pane) ? Number(/\bySplit="(\d+)"/.exec(pane)?.[1] ?? 0) : 0;
    });
  } catch { return []; }
}

function varaqModel(nom: string, ws: XLSX.WorkSheet, qotgan: number): JadvalVaraq {
  const ustunMeta = (ws['!cols'] ?? []) as Array<XLSX.ColInfo | undefined>;
  const qatorMeta = (ws['!rows'] ?? []) as Array<XLSX.RowInfo | undefined>;
  const merges = ws['!merges'] ?? [];
  // Faqat haqiqatda to'ldirilgan kataklar ko'riladi: ba'zi fayllarning «diapazoni» million qatorgacha cho'zilgan.
  const kataklar = new Map<number, Array<[number, XLSX.CellObject]>>();
  let oxirgiQ = -1, oxirgiU = -1, kesilgan = false;
  for (const manzil of Object.keys(ws)) {
    if (manzil[0] === '!') continue;
    const { r, c } = XLSX.utils.decode_cell(manzil);
    const k = ws[manzil] as XLSX.CellObject;
    if (k.t === 'z' || k.v === undefined || k.v === '') continue;
    if (r >= MAX_QATOR || c >= MAX_USTUN) { kesilgan = true; continue; }
    let q = kataklar.get(r); if (!q) kataklar.set(r, q = []);
    q.push([c, k]);
    if (r > oxirgiQ) oxirgiQ = r;
    if (c > oxirgiU) oxirgiU = c;
  }
  for (const m of merges) {
    if (!kataklar.has(m.s.r)) continue;
    oxirgiQ = Math.max(oxirgiQ, Math.min(m.e.r, m.s.r + 200)); oxirgiU = Math.max(oxirgiU, Math.min(m.e.c, MAX_USTUN - 1));
  }

  const ustunJoy: number[] = []; const ustunlar: number[] = [];
  for (let c = 0; c <= oxirgiU; c++) {
    const u = ustunMeta[c];
    if (u?.hidden) { ustunJoy.push(-1); continue; }
    ustunJoy.push(ustunlar.length);
    // Fayldagi en (belgi) Excel'dagi 7px shrift bo'yicha: kutubxona wpx'i 6px bilan hisoblab, raqamlarni qirqib qo'yadi.
    ustunlar.push(Math.round(Math.min(600, Math.max(24, u?.width ? u.width * 7 : u?.wpx ?? (u?.wch ?? 10) * 7 + 5))));
  }
  const qatorJoy: number[] = []; const qatorlar: JadvalQator[] = []; const balandlik: number[] = [];
  for (let r = 0; r <= oxirgiQ; r++) {
    const meta = qatorMeta[r];
    if (meta?.hidden) { qatorJoy.push(-1); continue; }
    qatorJoy.push(qatorlar.length);
    const q: JadvalQator = { n: r + 1, m: {} };
    for (const [c, k] of kataklar.get(r) ?? []) {
      const j = ustunJoy[c]; if (j < 0) continue;
      q.m[j] = k.w ?? (k.v instanceof Date ? k.v.toLocaleDateString('ru-RU') : String(k.v));
      if (k.t === 'n') (q.s ??= []).push(j);
    }
    qatorlar.push(q);
    balandlik.push(Math.round(Math.min(400, Math.max(18, meta?.hpx ?? (meta?.hpt ? meta.hpt * 4 / 3 : QATOR_BALAND)))));
  }

  const birlashmalar: Birlashma[] = [];
  for (const m of merges) {
    const rs: number[] = [], cs: number[] = [];
    for (let r = m.s.r; r <= Math.min(m.e.r, oxirgiQ); r++) if (qatorJoy[r] >= 0) rs.push(qatorJoy[r]);
    for (let c = m.s.c; c <= Math.min(m.e.c, oxirgiU); c++) if (ustunJoy[c] >= 0) cs.push(ustunJoy[c]);
    if (!rs.length || !cs.length || (rs.length === 1 && cs.length === 1)) continue;
    birlashmalar.push({ r: rs[0], c: cs[0], rs: rs.length, cs: cs.length });
  }

  // Qotirilgan qator faylda belgilanmagan bo'lsa — avtofiltr sarlavhasi.
  let ustki = qotgan;
  const af = (ws['!autofilter'] as { ref?: string } | undefined)?.ref;
  if (!ustki && af) ustki = XLSX.utils.decode_range(af).s.r + 1;
  let muzlatilgan = 0;
  for (let r = 0; r < ustki && r < qatorJoy.length; r++) if (qatorJoy[r] >= 0) muzlatilgan = qatorJoy[r] + 1;
  return { nom, ustunlar, qatorlar, balandlik, birlashmalar, muzlatilgan, kesilgan };
}

export function jadvalModel(bayt: Uint8Array, mime = ''): JadvalVaraq[] {
  const matnli = mime === 'text/csv' || mime === 'text/tab-separated-values';
  const umumiy = { cellStyles: true, cellNF: true, cellText: true, sheetRows: MAX_QATOR + 1 } as const;
  const wb = matnli
    ? XLSX.read(matnDekod(bayt).replace(/^\uFEFF/, ''), { ...umumiy, type: 'string', raw: true, ...(mime === 'text/tab-separated-values' ? { FS: '\t' } : {}) })
    : XLSX.read(bayt, { ...umumiy, type: 'array' });
  const q = matnli ? [] : qotirilganlar(bayt);
  const yashirin = wb.Workbook?.Sheets ?? [];
  return wb.SheetNames
    .map((nom, i) => (yashirin[i]?.Hidden ? null : varaqModel(nom, wb.Sheets[nom], q[i] ?? 0)))
    .filter((x): x is JadvalVaraq => !!x);
}
