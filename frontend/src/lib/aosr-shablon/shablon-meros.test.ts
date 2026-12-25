/**
 * Shablonda boshqa loyihaning ma'lumoti QOLMASLIGI: ma'lumot kataklari bo'sh, yashirin satr va logo yo'q,
 * chiqqan aktdagi har bir o'zgaruvchi matn faqat shu aktning (sun'iy) kirishidan keladi.
 */
import { describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import * as XLSX from 'xlsx';
import type { AosrKirish } from '../aosr-export';
import { hujjatKorinishi } from '../hujjat-yozuvchi/korinish';
import { CELLS_COMMON, CELLS_NO_SUB, CELLS_WITH_SUB, FIO_CHIZIQ, type Variant } from './katak-xarita';
import { aosrShablonXlsx, shablonBaytlari } from './yoz';
import { aosrShablonPdf } from './pdf';

const VARIANTLAR: Variant[] = ['subpudratchisiz', 'subpudratchili'];
const xarita = (v: Variant) => (v === 'subpudratchili' ? CELLS_WITH_SUB : CELLS_NO_SUB);
/** Sana kataklarida shablonning to'ldirish chizig'i qoladi. */
const SANA: string[] = [CELLS_COMMON.aktSana, CELLS_COMMON.boshlanishSana, CELLS_COMMON.tugashSana];
const malumotKataklari = (v: Variant) => [
  ...Object.values(CELLS_COMMON).filter((k) => !SANA.includes(k)),
  ...Object.values(xarita(v).komissiya), ...Object.values(xarita(v).imzo), xarita(v).tashkilot,
];
const BOSH_AKT: AosrKirish = { tur: 'aosr', raqam: '1', ishNomi: null, obyektNomi: null, komissiya: [] };

const kataklar = (bytes: Uint8Array) => {
  const wb = XLSX.read(bytes, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return new Map(Object.keys(ws).filter((a) => !a.startsWith('!')).map((a) => [a, String(ws[a].v ?? '')]));
};
const rasmlar = (bytes: Uint8Array) => Object.entries(unzipSync(bytes)).filter(([yol]) => yol.startsWith('xl/media/'));

describe('AOSR shablon: boshqa loyihadan meros yo\'q', () => {
  it.each(VARIANTLAR)('%s: shablonda ma\'lumot kataklari bo\'sh', (v) => {
    const q = kataklar(shablonBaytlari(v));
    for (const k of malumotKataklari(v)) expect(q.get(k) ?? '', k).toBe('');
  });

  it.each(VARIANTLAR)('%s: yashirin (ishlatilmagan) satr ham, tirnoqli nom ham yo\'q', (v) => {
    const z = unzipSync(shablonBaytlari(v));
    const satrlar = [...strFromU8(z['xl/sharedStrings.xml']).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => m[1]);
    const ishlatilgan = new Set([...strFromU8(z['xl/worksheets/sheet1.xml']).matchAll(/<c [^>]*t="s"[^>]*><v>(\d+)<\/v>/g)].map((m) => Number(m[1])));
    expect(ishlatilgan.size).toBe(satrlar.length);
    for (const s of satrlar) expect(s.replace(/<[^>]+>/g, '')).not.toMatch(/&quot;|["«»]/);
  });

  it.each(VARIANTLAR)('%s: bo\'sh aktda ma\'lumot kataklari bo\'sh yoki to\'ldirish chizig\'i', (v) => {
    const q = kataklar(aosrShablonXlsx({ ...BOSH_AKT, blankVarianti: v }));
    for (const k of [CELLS_COMMON.sarlavhaObyekt, CELLS_COMMON.ishNomi, CELLS_COMMON.obyekt, CELLS_COMMON.ishTavsifi,
      CELLS_COMMON.loyihaHujjati, CELLS_COMMON.materiallar, CELLS_COMMON.keyingiIshlar, xarita(v).tashkilot]) expect(q.get(k) ?? '', k).toBe('');
    for (const k of [...Object.values(xarita(v).komissiya), ...Object.values(xarita(v).imzo)]) expect(q.get(k), k).toBe(FIO_CHIZIQ);
  });

  it.each(VARIANTLAR)('%s: aktdan faqat shablon yorliqlari va shu aktning qiymatlari chiqadi', async (v) => {
    const akt: AosrKirish = {
      tur: 'aosr', raqam: '7', sana: '2026-01-02', ishNomi: 'Sun-ish', obyektNomi: 'Sun-obyekt', obyektManzil: 'Sun-manzil', blankVarianti: v,
      smoNomi: 'Sun-qurilish', loyihaTashkiloti: 'Sun-loyiha', ishTavsifi: 'Sun-tavsif',
      komissiya: [{ rol: 'texnadzor', fio: 'Sun-fio', lavozim: 'Sun-lavozim', tashkilot: 'Sun-nazorat' }],
    };
    const r = await aosrShablonPdf(akt);
    const yorliqlar = new Set(kataklar(shablonBaytlari(v)).values());
    const ozgaruvchi = new Set<string>([...malumotKataklari(v), ...SANA]);
    for (const [a, matn] of kataklar(r.xlsx)) if (!ozgaruvchi.has(a)) expect(yorliqlar.has(matn), a).toBe(true);
    // PDF shu xlsx ko'rinishidan yasaladi: undagi ma'lumot kataklari ham faqat kirishdan.
    const q = new Map(hujjatKorinishi(r.xlsx)[0].qatorlar.flatMap((x) => x.kataklar.map((c) => [`${String.fromCharCode(65 + c.c)}${x.r}`, c.matn] as const)));
    expect(q.get(CELLS_COMMON.obyekt)).toContain('Sun-obyekt');
    expect(q.get(CELLS_COMMON.sarlavhaObyekt) ?? '').toBe('');
    expect(q.get(CELLS_COMMON.materiallar) ?? '').toBe('');
    expect(q.get(CELLS_COMMON.keyingiIshlar) ?? '').toBe('');
  }, 30000);

  it.each(VARIANTLAR)('%s: logo faqat aktning kompaniyasidan; berilmasa bo\'sh', (v) => {
    const bosh = rasmlar(aosrShablonXlsx({ ...BOSH_AKT, blankVarianti: v }));
    expect(bosh).toHaveLength(1);
    expect(bosh[0][1].length).toBeLessThan(100);
    // 2x1 PNG sarlavhasi (sun'iy logo)
    const logo = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 2, 0, 0, 0, 1, 8, 6, 0, 0, 0]);
    for (const ext of ['png', 'jpeg'] as const) {
      const bytes = aosrShablonXlsx({ ...BOSH_AKT, blankVarianti: v, logo: { base64: logo.toString('base64'), ext } });
      const r = rasmlar(bytes);
      expect(r.map(([yol]) => yol)).toEqual([`xl/media/image1.${ext}`]);
      expect(Buffer.from(r[0][1]).equals(logo)).toBe(true);
      const z = unzipSync(bytes);
      const chizma = Object.keys(z).map((k) => (/^xl\/drawings\//.test(k) ? strFromU8(z[k]) : '')).join('');
      expect(chizma).toContain(`media/image1.${ext}`);
      expect(chizma).toContain('<xdr:ext cx="1400175" cy="700088"/>');
    }
  });
});
