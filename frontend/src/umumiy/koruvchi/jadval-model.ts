/**
 * Excel/CSV -> ko'rish modeli (faqat o'qish). Formulalar qayta hisoblanmaydi: faylda saqlangan qiymat ko'rsatiladi.
 * Son formati, birlashgan kataklar, ustun eni va qator balandligi mavjud `xlsx` kutubxonasi bergan darajada.
 * Yashirin qator/ustunlar (texnik ustunlar) ko'rsatilmaydi.
 */
import { readXlsxView, type XlsxViewSheet } from '../../lib/f2-import-parse/xlsxReader';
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

function varaqModel(v: XlsxViewSheet, qotgan: number): JadvalVaraq {
  const kataklar = new Map<number, XlsxViewSheet['cells']>();
  let oxirgiQ = -1, oxirgiU = -1;
  for (const k of v.cells) {
    let q = kataklar.get(k.r); if (!q) kataklar.set(k.r, q = []);
    q.push(k);
    if (k.r > oxirgiQ) oxirgiQ = k.r;
    if (k.c > oxirgiU) oxirgiU = k.c;
  }
  for (const m of v.merges) {
    if (!kataklar.has(m.r1)) continue;
    oxirgiQ = Math.max(oxirgiQ, Math.min(m.r2, m.r1 + 200)); oxirgiU = Math.max(oxirgiU, Math.min(m.c2, MAX_USTUN - 1));
  }

  const ustunJoy: number[] = []; const ustunlar: number[] = [];
  for (let c = 0; c <= oxirgiU; c++) {
    const u = v.cols[c];
    if (u?.hidden) { ustunJoy.push(-1); continue; }
    ustunJoy.push(ustunlar.length);
    ustunlar.push(Math.round(Math.min(600, Math.max(24, u?.px ?? 75))));
  }
  const qatorJoy: number[] = []; const qatorlar: JadvalQator[] = []; const balandlik: number[] = [];
  for (let r = 0; r <= oxirgiQ; r++) {
    const meta = v.rows[r];
    if (meta?.hidden) { qatorJoy.push(-1); continue; }
    qatorJoy.push(qatorlar.length);
    const q: JadvalQator = { n: r + 1, m: {} };
    for (const k of kataklar.get(r) ?? []) {
      const j = ustunJoy[k.c]; if (j < 0) continue;
      q.m[j] = k.text;
      if (k.numeric) (q.s ??= []).push(j);
    }
    qatorlar.push(q);
    balandlik.push(Math.round(Math.min(400, Math.max(18, meta?.px ?? QATOR_BALAND))));
  }

  // Faylda eni berilmagan ustun (CSV va h.k.) — matniga qarab kengayadi, aks holda uzun matn qirqilib qoladi.
  // Faqat bosh qismdagi qatorlar o'lchanadi; birlashgan katak matni ustunni kengaytirmaydi.
  const birlashgan = new Set(v.merges.map((m) => `${m.r1}:${m.c1}`));
  ustunJoy.forEach((j, c) => {
    if (j < 0 || v.cols[c]?.px != null) return;
    let uzun = 0;
    for (let r = 0; r <= Math.min(oxirgiQ, 200); r++) {
      const i = qatorJoy[r];
      if (i >= 0 && !birlashgan.has(`${r}:${c}`)) uzun = Math.max(uzun, qatorlar[i].m[j]?.length ?? 0);
    }
    ustunlar[j] = Math.min(360, Math.max(ustunlar[j], uzun * 7 + 14));
  });

  const birlashmalar: Birlashma[] = [];
  for (const m of v.merges) {
    const rs: number[] = [], cs: number[] = [];
    for (let r = m.r1; r <= Math.min(m.r2, oxirgiQ); r++) if (qatorJoy[r] >= 0) rs.push(qatorJoy[r]);
    for (let c = m.c1; c <= Math.min(m.c2, oxirgiU); c++) if (ustunJoy[c] >= 0) cs.push(ustunJoy[c]);
    if (!rs.length || !cs.length || (rs.length === 1 && cs.length === 1)) continue;
    birlashmalar.push({ r: rs[0], c: cs[0], rs: rs.length, cs: cs.length });
  }

  // Qotirilgan qator faylda belgilanmagan bo'lsa — avtofiltr sarlavhasi.
  const ustki = qotgan || v.filterRow;
  let muzlatilgan = 0;
  for (let r = 0; r < ustki && r < qatorJoy.length; r++) if (qatorJoy[r] >= 0) muzlatilgan = qatorJoy[r] + 1;
  return { nom: v.name, ustunlar, qatorlar, balandlik, birlashmalar, muzlatilgan, kesilgan: v.truncated };
}

export async function jadvalModel(bayt: Uint8Array, mime = ''): Promise<JadvalVaraq[]> {
  const matnli = mime === 'text/csv' || mime === 'text/tab-separated-values';
  // Kengaytmasi «jadval», ichi esa boshqa ikkilik fayl bo'lsa, kutubxona uni buzuq matn qilib ko'rsatadi — xato deyiladi.
  const konteyner = (bayt[0] === 0x50 && bayt[1] === 0x4b) || (bayt[0] === 0xd0 && bayt[1] === 0xcf);
  const utf16 = (bayt[0] === 0xff && bayt[1] === 0xfe) || (bayt[0] === 0xfe && bayt[1] === 0xff);
  // Eski BIFF2-BIFF4 .xls konteynersiz: 0x09 bilan boshlanadi.
  if (!konteyner && !utf16 && bayt[0] !== 0x09 && bayt.subarray(0, 4096).includes(0)) throw new Error('JADVAL_EMAS');
  const varaqlar = await readXlsxView(
    matnli ? matnDekod(bayt).replace(/^\uFEFF/, '') : bayt,
    { maxRows: MAX_QATOR, maxCols: MAX_USTUN, ...(mime === 'text/tab-separated-values' ? { delimiter: '\t' } : {}) },
  );
  const q = matnli ? [] : qotirilganlar(bayt);
  return varaqlar.map((v, i) => (v.hidden ? null : varaqModel(v, q[i] ?? 0))).filter((x): x is JadvalVaraq => !!x);
}
