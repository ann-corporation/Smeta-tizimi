/**
 * Native (Windows + Android) Excel hujjatlari bilan SAYT yasovchilari paritet jadvali.
 * Sayt funksiyalari (kunlikJurnalXlsx, zakazchikOylikHisobot, bayonnomaXlsx) qat'iy kirishlarda yurgiziladi, hosil bo'lgan .xlsx kataklari
 * (matn / son / formula + keshlangan qiymat) JSON resursga yoziladi: android-native/desktop/src/test/resources/excel-sayt/*.json.
 * Kotlin testi (ExcelParitetTest) o'sha kirishdan native hujjatni yasab, kataklarni AYNAN shu JSON bilan solishtiradi.
 *
 * Odatda test resursni TEKSHIRADI (sayt yasovchisi o'zgarsa va resurs yangilanmasa — qizil). Yangilash: NATIVE_EXCEL_YOZ=1 npx vitest run src/lib/native-excel-paritet.test.ts
 */
import { strFromU8, unzipSync } from 'fflate';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { TekshiruvQisqa } from '../api/t2-nazorat';
import type { BugunObyekt } from '../api/t2-tomon';
import type { Bayonnoma } from '../api/t2-tender-ochiq';
import { kunlikJurnalXlsx } from './nazorat/tekshiruv';
import { zakazchikOylikHisobot } from './zakazchik-hisobot';
import { bayonnomaXlsx } from './tender-ochiq/bayonnoma-export';

const RES = resolve(__dirname, '../../../android-native/desktop/src/test/resources/excel-sayt');
const YOZ = process.env.NATIVE_EXCEL_YOZ === '1';

const unesc = (s: string) => s.replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const canon = (v: string) => { const n = Number(v); return Number.isFinite(n) && v.trim() !== '' ? String(n) : v; };

/** .xlsx -> qatorlar (qator raqami + bo'sh bo'lmagan kataklar) (`s:matn` | `n:son` | `f:formula|keshlangan`). Kotlin testida AYNAN shu algoritm. */
export function katakQatorlari(bytes: Uint8Array): Array<{ r: number; k: string[] }> {
  const z = unzipSync(bytes);
  const sstXml = z['xl/sharedStrings.xml'] ? strFromU8(z['xl/sharedStrings.xml']) : '';
  const sst = [...sstXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => [...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => unesc(t[1])).join(''));
  const xml = strFromU8(z['xl/worksheets/sheet1.xml']);
  const out: Array<{ r: number; k: string[] }> = [];
  for (const row of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const rn = Number(/\br="(\d+)"/.exec(row[1])?.[1] ?? 0);
    const kataklar: string[] = [];
    for (const c of (row[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const t = /\bt="([^"]*)"/.exec(c[1])?.[1];
      const ich = c[2] ?? '';
      const f = /<f[^>]*>([\s\S]*?)<\/f>/.exec(ich)?.[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(ich)?.[1];
      const isT = /<is>[\s\S]*?<t[^>]*>([\s\S]*?)<\/t>/.exec(ich)?.[1];
      if (f != null) kataklar.push('f:' + unesc(f) + (v != null && v !== '' ? '|' + (t === 'str' ? unesc(v) : canon(v)) : ''));
      else if (t === 's' && v != null) { const s = sst[Number(v)]; if (s !== '') kataklar.push('s:' + s); }
      else if (t === 'inlineStr' && isT != null) { const s = unesc(isT); if (s !== '') kataklar.push('s:' + s); }
      else if (t === 'str' && v != null) { const s = unesc(v); if (s !== '') kataklar.push('s:' + s); }
      else if (v != null && v !== '') kataklar.push('n:' + canon(v));
    }
    if (kataklar.length) out.push({ r: rn, k: kataklar });
  }
  return out;
}

function tekshir(nom: string, hujjat: unknown) {
  const fayl = resolve(RES, nom + '.json');
  if (YOZ) { mkdirSync(dirname(fayl), { recursive: true }); writeFileSync(fayl, JSON.stringify(hujjat, null, 1) + '\n', 'utf8'); return; }
  expect(existsSync(fayl), `${fayl} yo'q: NATIVE_EXCEL_YOZ=1 bilan yarating`).toBe(true);
  expect(JSON.parse(readFileSync(fayl, 'utf8'))).toEqual(JSON.parse(JSON.stringify(hujjat)));
}

// ---------------------------------------------------------------- kirishlar (server javobi shaklida)
const band = (kod: string, nom: string, natija: 'mos' | 'mos_emas' | 'yoq', izoh = '') => ({ kod, nom, natija, izoh });
const tk = (o: Partial<TekshiruvQisqa> & { id: number; sana: string }): TekshiruvQisqa => ({
  obyekt_id: 1, obyekt_nom: 'Navoiy bog‘ — 1-blok', aloqa_id: 2, ish_turi: 'Beton ishlari', joy: 'A-B/1-2, 3-qavat', holat: 'yakunlandi', natija: 'mos', izoh: null,
  bandlar: [], predpisaniya_soni: 0, yaratildi: '2026-11-01T08:00:00Z', yakunlandi_vaqti: null, ...o,
});
export const JURNAL_KIRISH: TekshiruvQisqa[] = [
  tk({ id: 12, sana: '2026-11-12', natija: 'mos_emas', bandlar: [band('b1', 'Armatura qadami', 'mos_emas', 'Qadam 250 mm; "A" o‘q'), band('b2', 'Himoya qatlami', 'mos'), band('b3', 'Kub namunalar', 'yoq')], predpisaniya_soni: 2 }),
  tk({ id: 10, sana: '2026-11-12', natija: 'mos', bandlar: [band('b1', 'Armatura qadami', 'mos'), band('b2', 'Himoya qatlami', 'mos')] }),
  tk({ id: 11, sana: '2026-11-05', holat: 'qoralama', natija: null, bandlar: [band('b1', 'Armatura qadami', 'mos_emas', 'x')], predpisaniya_soni: 1 }),
  tk({ id: 13, sana: '2026-11-20', obyekt_nom: null, joy: null, natija: 'mos', bandlar: [], ish_turi: 'Suvoq va pardozlash' }),
  tk({ id: 14, sana: '2026-11-03', natija: null, bandlar: [band('b1', 'Band', 'yoq')], ish_turi: 'Qolip ishlari' }),
];

const paket = (a: number | null, b: number | null, c: number | null) => ({ qqs_bilan: a, ustamali: b, ustamasiz: c, narxsiz_soni: 0, qator_soni: 5 });
const ob = (o: Partial<BugunObyekt>): BugunObyekt => ({
  aloqa_id: 1, qarshi_kompaniya_id: 9, qarshi_nom: 'Pudratchi A', obyekt_id: 1, obyekt_nom: 'Obyekt 1', shartnoma_id: 5, shartnoma_raqam: '12', shartnoma_summa: null,
  smeta: null, fakt: null, f2: null, f3: null, tolangan: null, qarz: null, xabar_kutilmoqda: 0, kutayotgan_taqdim: 0, ochiq_murojaat: 0, ...o,
});
export const ZAKAZCHIK_KIRISH: BugunObyekt[] = [
  ob({
    obyekt_id: 1, shartnoma_summa: 2000, smeta: paket(1000, 800, 700), fakt: paket(900.5, 700.25, 650), f2: { soni: 2, oxirgi_oy: '2026-10', ...paket(400, 300, 250) },
    f3: { soni: 1, summa: 500, oxirgi_sana: null }, tolangan: { soni: 1, summa: 200, oxirgi_sana: null }, qarz: 300, xabar_kutilmoqda: 150.5, kutayotgan_taqdim: 2, ochiq_murojaat: 1,
  }),
  ob({ obyekt_id: 2, obyekt_nom: 'Obyekt 2 «Sharq»', qarshi_nom: 'Pudratchi B' }),
  ob({ obyekt_id: 3, obyekt_nom: 'Obyekt 3', qarshi_nom: 'Pudratchi B', smeta: paket(50, null, null), f3: { soni: 1, summa: 900, oxirgi_sana: null }, kutayotgan_taqdim: 1 }),
  ob({ obyekt_id: 4, obyekt_nom: 'Obyekt 4', f3: { soni: 1, summa: 100, oxirgi_sana: null }, tolangan: { soni: 0, summa: null, oxirgi_sana: null }, qarz: 100, ochiq_murojaat: 3 }),
];

const bq = (no: number, nom: string, birlik: string, miqdor: number) => ({ qator_no: no, nom, birlik, miqdor, golib_taklif_qator_id: null });
const tq = (no: number, narx: number | null, muddat: number | null) => ({ qator_no: no, nom: '', birlik: '', miqdor: 0, narx, muddat_kun: muddat });
export const BAYONNOMA_KIRISH: Bayonnoma[] = [
  {
    xesh: 'abc123def',
    tender: { id: 77, raqam: 'T-2026-077', nom: 'Beton va armatura yetkazish', tur: 'material', doira: 'ochiq', holat: 'ochilgan', muddat: '2026-11-30T23:59:00+05:00', ochilgan_vaqt: '2026-12-01T09:00:00+00:00',
      ochgan_actor_id: 5, valyuta: 'UZS', qqs_foiz: 12, baholash_usuli: 'narx', golib_asos: 'Eng past narx va qisqa muddat', golib_vaqt: null },
    qatorlar: [bq(1, 'Beton B25', 'm3', 120), bq(2, 'Armatura A500 d12', 'tonna', 8.5), bq(3, 'Qum', 'm3', 40)],
    takliflar: [
      { taklif_id: 1, kompaniya: 'Alfa Stroy MChJ', holat: 'berildi', qqs_foiz: 12, amal_kun: 30, kafolat_oy: 12, yetkazish_narx: null, yaratildi: '2026-11-20T10:00:00Z', qatorlar: [tq(1, 800000, 10), tq(2, 9500000, 14), tq(3, 60000, 7)] },
      { taklif_id: 2, kompaniya: 'Beta & Co', holat: 'faol', qqs_foiz: 12, amal_kun: null, kafolat_oy: null, yetkazish_narx: null, yaratildi: '2026-11-21T10:00:00Z', qatorlar: [tq(1, 790000.5, null), tq(2, null, null), tq(3, 55000, 3)] },
      { taklif_id: 3, kompaniya: 'Gamma (qaytarilgan)', holat: 'qaytarildi', qqs_foiz: 12, amal_kun: null, kafolat_oy: null, yetkazish_narx: null, yaratildi: '2026-11-21T10:00:00Z', qatorlar: [tq(1, 1, 1)] },
      { taklif_id: 4, kompaniya: 'Delta', holat: 'yutqazdi', qqs_foiz: 12, amal_kun: null, kafolat_oy: 6, yetkazish_narx: null, yaratildi: '2026-11-22T10:00:00Z', qatorlar: null },
    ],
    jurnal: [{ id: 1, hodisa: 'ochildi', vaqt: '2026-12-01T09:00:00Z', actor_id: 5, payload: {} }, { id: 2, hodisa: 'golib_tanlandi', vaqt: '2026-12-02T09:00:00Z', actor_id: null, payload: {} }],
    ogohlantirishlar: [{ tur: 'bir_xil_jami', taklif_idlar: [1, 2] }],
  },
  {
    xesh: 'bosh0001',
    tender: { id: 5, raqam: null, nom: 'Bo‘sh tender', tur: 'xizmat', doira: 'ochiq', holat: 'ochilgan', muddat: null, ochilgan_vaqt: null, ochgan_actor_id: null, valyuta: 'UZS', qqs_foiz: 12, baholash_usuli: 'narx', golib_asos: null, golib_vaqt: null },
    qatorlar: [],
    takliflar: [{ taklif_id: 9, kompaniya: 'Yolg‘iz MChJ', holat: 'berildi', qqs_foiz: 12, amal_kun: null, kafolat_oy: 24, yetkazish_narx: null, yaratildi: '2026-11-22T10:00:00Z', qatorlar: [] }],
    jurnal: [], ogohlantirishlar: [],
  },
];

describe('native Excel paritet jadvali (sayt yasovchilari -> JSON resurs)', () => {
  it('tekshiruvlar jurnali', () => {
    const davr = '01.11.2026 - 30.11.2026';
    const r = kunlikJurnalXlsx(JURNAL_KIRISH, { davr, inspektorNomi: 'Texnadzor «Nazorat» MChJ' });
    tekshir('jurnal', { kirish: JURNAL_KIRISH, davr, inspektor: 'Texnadzor «Nazorat» MChJ', faylNomi: r.faylNomi, qatorlar: katakQatorlari(r.bytes) });
  });
  it('buyurtmachi oylik hisoboti', async () => {
    const r = await zakazchikOylikHisobot(ZAKAZCHIK_KIRISH, { kompaniya: 'Buyurtmachi «Zamin» MChJ', sana: '2026-11-11' });
    tekshir('zakazchik', { kirish: ZAKAZCHIK_KIRISH, kompaniya: 'Buyurtmachi «Zamin» MChJ', sana: '2026-11-11', faylNomi: r.faylNomi, qatorlar: katakQatorlari(r.bytes) });
  });
  it('tender bayonnomasi', async () => {
    const holatlar = [];
    for (const b of BAYONNOMA_KIRISH) { const r = await bayonnomaXlsx(b); holatlar.push({ kirish: b, faylNomi: r.faylNomi, qatorlar: katakQatorlari(r.bytes) }); }
    tekshir('bayonnoma', { holatlar });
  });
});
