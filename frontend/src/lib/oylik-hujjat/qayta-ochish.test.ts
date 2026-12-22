/**
 * H-07 (WP-24): beshta hujjat shabloni (Forma-3, Nakopitelniy, M-29, Ostatka, Slichitelniy) yasagan .xlsx faylni
 * QAYTA OCHISH sinovi: exceljs va xlsx (SheetJS) bilan o'qiladi, OOXML bo'laklari tekshiriladi
 * (zip, XML to'g'riligi, Content_Types, aloqalar, xato qiymatlar, keshsiz formulalar).
 * Excelning o'zi bu muhitda yo'q: bu «tiklash» oynasi chiqmasligining strukturaviy isboti, Excel sinovi o'rnini bosmaydi.
 * Sun'iy ma'lumot (paket.test.ts bilan bir xil soxta API qatlami); real summa yoki nom yo'q.
 */
import ExcelJS from 'exceljs';
import * as XLSX from 'xlsx';
import { strFromU8, unzipSync } from 'fflate';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { T2Qator, T2QatorHolat } from '../../api/supabase';
import type { NakopitelniyQator } from '../../api/t2-nakopitelniy';
import type { M29F2Qator, M29SkladQator, M29SmetaQator } from '../m29';

const D = vi.hoisted(() => ({ rows: [] as unknown[], states: [] as unknown[], nak: [] as unknown[], f2: [] as unknown[], sklad: [] as unknown[], smeta: [] as unknown[] }));

vi.mock('../../api/supabase', async (orig) => ({
  ...(await orig<typeof import('../../api/supabase')>()),
  sbT2DaraxtOl: vi.fn(async () => ({ ok: true, qatorlar: D.smeta.length ? D.smeta : D.rows })),
  sbT2QatorHolatOl: vi.fn(async () => ({ ok: true, qatorlar: D.states })),
  sbOqi: vi.fn(async () => ({ ok: true, qatorlar: D.sklad })),
  sbT2KompaniyalarOl: vi.fn(async () => ({ ok: true, qatorlar: [{ id: 1, nom: 'Firma', toliq_nom: 'Firma MChJ' }] })),
}));
vi.mock('../../api/t2-ozgarish', () => ({ ozgarishMalumotOl: vi.fn(async () => new Map()) }));
vi.mock('../../api/t2-document-control', () => ({ ozgarishRoyxatOl: vi.fn(async () => ({ ozgarishlar: [] })) }));
vi.mock('../../api/t2-nakrutka', () => ({ t2ObyektNakrutka: vi.fn(async () => ({ ok: true, koeffitsientlar: null, nakrutka: null, shartnoma_id: null, nakrutka_podval_id: null, svod_yaxlit: null, nk_manba: null })) }));
vi.mock('../../api/t2-nakrutka-podval', () => ({
  obyektPodvaliOqi: vi.fn(async () => ({ ok: true, podval: null })),
  ustamaKontekstXatosi: () => null,
}));
vi.mock('../../api/t2-narx', () => ({ sbT2F2TafsilotOl: vi.fn(async () => ({ ok: true, toliq: true, qatorlar: D.f2 })) }));
vi.mock('../smeta-model', async (orig) => ({ ...(await orig<typeof import('../smeta-model')>()), smetaModeliniYukla: vi.fn(async () => (await orig<typeof import('../smeta-model')>()).smetaModeliQur([])) }));
vi.mock('../../api/t2-nakopitelniy', async (orig) => ({
  ...(await orig<typeof import('../../api/t2-nakopitelniy')>()),
  t2NakopitelniyToliq: vi.fn(async () => ({
    ok: true, generated_at: '2026-09-30T00:00:00Z', obyekt: { id: 7, nom: 'Obyekt-A', kompaniya_id: 1, loyiha_id: null }, davr: '2026-09-01', joriy_revision_id: null,
    qatorlar: D.nak, qatorlar_jami: D.nak.length, qatorlar_korsatildi: D.nak.length, truncated: false,
    davrlar: [{ oy: '2026-09-01', akt_id: 1, raqam: '1', holat: 'tasdiqlangan', hujjat_jami: null, davr_muhr: null, revision_id: null, joriy: true, oldingi: false, certified: true }],
    jami: { smeta_summa: 1000 },
  })),
}));

import { ostatkaPaketFayli } from './ostatka-slichitelniy';
import { m29PaketFayli } from './m29';
import { nakopitelniyPaketFayli } from './nakopitelniy';
import { forma3Hujjat, type Forma3Manba } from '../forma3-export';
import { hujjatTekshir } from '../hujjat-yozuvchi';
import { xlsxQoidaTekshir } from '../hujjat-yozuvchi/xlsx-qoida';

function q(id: number, ota_id: number | null, tur: string, hajm: number | null, extra: Partial<T2Qator> = {}): T2Qator {
  return {
    id, obyekt_id: 7, obyekt: 'X', kompaniya_id: 1, ota_id, daraja: 0, tartib: id, tur, kod: 'K' + id, nom: 'POZITSIYA ' + id,
    birlik: 'm3', hajm, narx: 100, summa: null, kat: tur === 'rs' ? 'MAT' : null, narx_usul: null, qoshimcha: false, zamena: false,
    d1: null, d2: null, d3: null, xom_qator: id, yangilandi: null, manba_id: null, versiya: 1, raqam: null, norma: null, ...extra,
  } as T2Qator;
}
function h(qator_id: number, fakt_hajm: number): T2QatorHolat {
  return { id: qator_id, qator_id, obyekt_id: 7, tur: null, kod: null, nom: null, birlik: null, kat: null, smeta_hajm: null, smeta_summa: null, fakt_hajm, fakt_summa: 0, f2_hajm: 0, f2_summa: 0, qoldiq_hajm: null, qoldiq_summa: null } as T2QatorHolat;
}
const nq = (qator_id: number, ota_id: number | null, tur: NakopitelniyQator['tur'], smeta_hajm: number): NakopitelniyQator => ({
  qator_id, tartib: qator_id, kod: 'K' + qator_id, nom: 'POZITSIYA ' + qator_id, birlik: 'm3', tur, kat: tur === 'rs' ? 'MAT' : null, qoshimcha: false, zamena: false, ota_id, daraja: ota_id ? 1 : 0,
  smeta_hajm, smeta_narx: 10, smeta_summa: smeta_hajm * 10, fakt_hajm: 1, fakt_summa: 10, oldingi_hajm: 0, oldingi_summa: 0, joriy_hajm: 1, joriy_summa: 10, joriy_qoralama_summa: 0,
  jami_hajm: 1, jami_summa: 10, jami_baseline_summa: 10, jami_actual_summa: 10, narx_variance_summa: 0, bajarilish_foiz: null, f2_mumkin_hajm: 0, qoldiq_hajm: smeta_hajm - 1, qoldiq_summa: (smeta_hajm - 1) * 10,
});

const SMETA_M29: M29SmetaQator[] = [
  { id: 1, ota_id: null, tur: 'rz', kod: null, nom: 'RAZDEL 1', birlik: null, hajm: null, narx: null, kat: null },
  { id: 2, ota_id: 1, tur: 'bl', kod: 'E1', nom: 'ISH BIR', birlik: '100 M3', hajm: 2, narx: null, kat: null },
  { id: 3, ota_id: 2, tur: 'mat', kod: '12-1', nom: 'MATERIAL BIR', birlik: 'M3', hajm: 203, narx: 800, norma: 101.5, kat: 'MAT' },
];
const F2_M29: M29F2Qator[] = [{ qator_id: 2, oy: '2026-08-01', hajm: 0.5, akt_holat: 'tasdiqlangan' }, { qator_id: 2, oy: '2026-09-01', hajm: 0.3, akt_holat: 'tasdiqlangan' }];
const SK: M29SkladQator[] = [{ operatsiya: 'rasxod', sana: '2026-09-15', nomi: 'MATERIAL BIR', birligi: 'M3', obyomi: 31 }];
const imzo = { zakazchik: 'Z-tomon', pudratchi: 'P-tomon' };

// Forma-3 sun'iy manba (forma3-bir-qatorli.test.ts bilan bir xil shakl).
let seq = 0;
function fq(p: Partial<NakopitelniyQator> & { tur: NakopitelniyQator['tur'] }): NakopitelniyQator {
  seq++;
  return {
    qator_id: 5000 + seq, tartib: seq, kod: null, nom: null, birlik: null, kat: null, qoshimcha: false, zamena: false,
    smeta_hajm: null, smeta_narx: null, smeta_summa: null, fakt_hajm: 0, fakt_summa: 0,
    oldingi_hajm: 0, oldingi_summa: 0, joriy_hajm: 0, joriy_summa: 0, joriy_qoralama_summa: 0,
    jami_hajm: 0, jami_summa: 0, f2_mumkin_hajm: 0, qoldiq_hajm: 0, qoldiq_summa: 0,
    jami_baseline_summa: 0, jami_actual_summa: null, narx_variance_summa: 0, bajarilish_foiz: null, ...p,
  };
}
const F3_ROWS = [
  fq({ tur: 'rz', nom: 'RAZDEL 1' }),
  fq({ tur: 'bl', kod: 'E01-01', nom: 'ISH BIR', birlik: 'm3', smeta_hajm: 100, smeta_narx: 16_000, smeta_summa: 1_600_000 }),
  fq({ tur: 'mat', kat: 'MAT', kod: 'S101', nom: 'MATERIAL BIR', birlik: 'm3', smeta_hajm: 50, smeta_narx: 12_000, smeta_summa: 600_000 }),
];
const F3_MANBA: Forma3Manba = {
  nakopitelniy: [{ obyekt_id: 1, obyektNom: 'Sinov obyekti', qatorlar: F3_ROWS }],
  f2Oylik: [{ obyekt_id: 1, qator_id: F3_ROWS[2].qator_id, oy: '2026-09', summa: 300_000.77 }],
};
const NK = { 'ТРАНСПОРТ_МАТЕРИАЛ': 5, 'СКЛАДСКИЕ_МАТЕРИАЛ': 2, 'СКЛАДСКИЕ_МК': 2, 'ТРАНСПОРТ_КАБЕЛЬ': 3, 'ПРОЧИЕ_ПОДРЯДЧИК': 10, 'ТРАНСПОРТ_ОБОРУД': 4, 'ЗАГОТ_СКЛАД_ОБОРУД': 1.5, 'СТРАХОВАНИЕ': 1, 'РИСК': 0, 'НДС': 12 };
const F3_OPT = {
  obyektNom: 'Sinov obyekti', davr: '2026-09', asosiyObyektId: 1, nakrutka: NK,
  imzo: { zakazchik: 'Sinov Buyurtmachi', pudratchi: 'Sinov Pudratchi' },
  pudratchi: { toliqNom: 'Sinov Pudratchi MChJ', manzil: 'Sinov manzil 1', inn: '000000001' },
  zakazchik: { toliqNom: 'Sinov Buyurtmachi MChJ', manzil: 'Sinov manzil 2', inn: '000000002' },
  raqam: '7', hujjatSana: '2026-10-03', shartnomaRaqam: 'S-1', shartnomaSana: '2026-01-10',
};

beforeEach(() => {
  D.rows = [q(1, null, 'rz', null), q(2, 1, 'bl', 10), q(3, 2, 'rs', 20, { kat: 'MAT' }), q(4, 2, 'mat', 5), q(5, 2, 'ob', 3)];
  D.states = [h(2, 4), h(3, 8), h(4, 5), h(5, 1)];
  D.nak = [nq(1, null, 'rz', 0), nq(2, 1, 'bl', 10), nq(3, 2, 'rs', 20), nq(4, 2, 'mat', 5)];
  D.f2 = []; D.sklad = SK; D.smeta = [];
});

/** Hujjatni to'liq qayta ochadi va topilgan muammolar ro'yxatini qaytaradi (bo'sh = toza). */
async function qaytaOch(bytes: Uint8Array): Promise<{ muammolar: string[]; varaqlar: string[] }> {
  const m: string[] = [];
  const files = unzipSync(bytes);
  const nomlar = Object.keys(files);
  // 1. Zip tarkibi
  for (const must of ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels']) if (!files[must]) m.push(`yo'q: ${must}`);
  if (new Set(nomlar).size !== nomlar.length) m.push('zipda takror nom');
  // 2. Har XML bo'lak to'g'ri (parsererror yo'q)
  const dp = new DOMParser();
  for (const n of nomlar) {
    if (!/\.(xml|rels|vml)$/.test(n)) continue;
    const doc = dp.parseFromString(strFromU8(files[n]), 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) m.push(`XML buzuq: ${n}`);
  }
  // 3. Content_Types: har bo'lak Default yoki Override bilan qoplangan
  const ct = strFromU8(files['[Content_Types].xml']);
  const defaults = new Set([...ct.matchAll(/<Default\b[^>]*Extension="([^"]+)"/gi)].map((x) => x[1].toLowerCase()));
  const overrides = new Set([...ct.matchAll(/<Override\b[^>]*PartName="([^"]+)"/gi)].map((x) => x[1]));
  for (const n of nomlar) {
    if (n === '[Content_Types].xml' || n.endsWith('/')) continue;
    const ext = n.split('.').pop()!.toLowerCase();
    if (!overrides.has('/' + n) && !defaults.has(ext)) m.push(`Content_Types qoplamagan: ${n}`);
  }
  for (const o of overrides) if (!files[o.slice(1)]) m.push(`Override bo'lagi yo'q: ${o}`);
  // 4. workbook.xml.rels nishonlari mavjud
  const rels = strFromU8(files['xl/_rels/workbook.xml.rels']);
  for (const r of rels.matchAll(/<Relationship\b[^>]*Target="([^"]+)"/g)) {
    const t = r[1].startsWith('/') ? r[1].slice(1) : 'xl/' + r[1];
    if (!/^https?:/.test(r[1]) && !files[t]) m.push(`aloqa nishoni yo'q: ${t}`);
  }
  // 5. exceljs bilan o'qish
  const ew = new ExcelJS.Workbook();
  await ew.xlsx.load(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  const ejNomlar = ew.worksheets.map((w) => w.name);
  // 6. SheetJS bilan o'qish, nomlar bir xil
  const sw = XLSX.read(bytes, { type: 'array' });
  if (JSON.stringify(sw.SheetNames) !== JSON.stringify(ejNomlar)) m.push(`varaq nomlari farqli: exceljs=${ejNomlar} xlsx=${sw.SheetNames}`);
  for (const n of ejNomlar) if (!n || n.length > 31 || /[[\]:*?/\\]/.test(n)) m.push(`varaq nomi yaroqsiz: ${n}`);
  // 7. Xato qiymat va keshsiz formula
  for (const ws of ew.worksheets) ws.eachRow((row) => row.eachCell((c) => {
    const v = c.value as unknown;
    const res = v && typeof v === 'object' && 'result' in (v as object) ? (v as { result: unknown }).result : v;
    if (res && typeof res === 'object' && 'error' in (res as object)) m.push(`xato katak ${ws.name}!${c.address}`);
    if (typeof res === 'string' && /^#(REF|VALUE|DIV\/0|NAME|N\/A|NUM|NULL)[!?]?/.test(res)) m.push(`xato katak ${ws.name}!${c.address}: ${res}`);
  }));
  const hisobot = hujjatTekshir(bytes, {});
  for (const k of hisobot.keshsizFormulalar) m.push(`keshsiz formula ${k.varaq}!${k.ref}`);
  // 8. Umumiy hujjat qoidalari (shrinkToFit, qator balandligi, chop)
  for (const x of await xlsxQoidaTekshir(bytes)) m.push(`qoida: ${x}`);
  return { muammolar: m, varaqlar: ejNomlar };
}

describe('H-07: 5 hujjat shabloni yasagan .xlsx qayta ochiladi', () => {
  it('Forma-3 (to\'liq va bir qatorli)', async () => {
    for (const shakl of ['toliq', 'bir_qatorli'] as const) {
      const n = forma3Hujjat(F3_MANBA, { ...F3_OPT, shakl });
      const r = await qaytaOch(n.bytes);
      expect(r.muammolar, `F-3 ${shakl}`).toEqual([]);
      expect(r.varaqlar[0], 'F-3 ' + shakl).toBe('СЧЁТ-ФАКТ.');
    }
  });
  it('Nakopitelniy', async () => {
    const p = await nakopitelniyPaketFayli({ kompaniyaId: 1, obyektId: 7, obyektNom: 'Obyekt-A', oy: '2026-09', imzo, ndsFoiz: 12 });
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    const r = await qaytaOch(p.bytes);
    expect(r.muammolar).toEqual([]);
    expect(r.varaqlar).toEqual(['Накопительная ведомость', 'Замечания (служебный)']);
  });
  it('M-29', async () => {
    D.smeta = SMETA_M29; D.f2 = F2_M29.map((x) => ({ ...x }));
    const p = await m29PaketFayli({ kompaniyaId: 1, obyektId: 7, obyektNom: 'Obyekt-A', oy: '2026-09', imzo });
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    const r = await qaytaOch(p.bytes);
    expect(r.muammolar).toEqual([]);
    expect(r.varaqlar).toEqual(['М-29']);
  });
  for (const tur of ['ostatka', 'slichitelniy'] as const) {
    it(`${tur}`, async () => {
      const p = await ostatkaPaketFayli({ kompaniyaId: 1, obyektId: 7, obyektNom: 'Obyekt-A', imzo, tur });
      expect(p.ok).toBe(true);
      if (!p.ok) return;
      const r = await qaytaOch(p.bytes);
      expect(r.muammolar).toEqual([]);
      expect(r.varaqlar).toEqual(tur === 'ostatka' ? ['Остаток работ'] : ['Сличительная ведомость', 'Свод изменений', 'Плюсы и минусы']);
    });
  }
});
