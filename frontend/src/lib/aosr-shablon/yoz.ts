/**
 * yoz.ts — АОСР ni egasining АКТ shabloniga (xlsx) yozish. Shablon (logo, birlashgan kataklar, uslublar) o'zgarmaydi:
 * faqat katak xaritasidagi kataklar matni almashtiriladi (varaq XML i to'g'ridan-to'g'ri tuzatiladi) va uzun matnga
 * qator balandligi moslanadi. Og'ir kutubxona (exceljs) yo'q, baza so'rovi yo'q: bitta aktning o'z qatorlari yetadi.
 */
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { aosrFaylNomi, type AosrKirish } from '../aosr-export';
import { CELLS_COMMON, aktKataklari, type Variant } from './katak-xarita';
import { AKT_SUBLI_B64, AKT_SUBSIZ_B64 } from './shablon-baytlar';

const SHEET = 'xl/worksheets/sheet1.xml';

const b64Bayt = (b64: string): Uint8Array => {
  const s = atob(b64);
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
};

export const shablonBaytlari = (v: Variant): Uint8Array => b64Bayt(v === 'subpudratchili' ? AKT_SUBLI_B64 : AKT_SUBSIZ_B64);

const xmlEsc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** XML 1.0 da ruxsat etilmagan boshqaruv belgilari olib tashlanadi (\t \n \r qoladi). */
const xmlTozala = (s: string) => Array.from(s).filter((c) => { const n = c.charCodeAt(0); return n >= 32 || n === 9 || n === 10 || n === 13; }).join('');

/** Har katakdagi taxminiy qator uzunligi (birlashgan diapazon kengligi) — qator balandligini hisoblash uchun. */
const BELGI_QATORGA: Record<string, number> = {
  [CELLS_COMMON.ishNomi]: 85, [CELLS_COMMON.obyekt]: 62, [CELLS_COMMON.ishTavsifi]: 80, [CELLS_COMMON.loyihaHujjati]: 95,
  [CELLS_COMMON.materiallar]: 95, [CELLS_COMMON.chetlanishlar]: 95, [CELLS_COMMON.keyingiIshlar]: 95, [CELLS_COMMON.sarlavhaObyekt]: 34,
};
const KOMISSIYA_BELGI = 95;
const QATOR_PT = 15;

const qatorRaqami = (katak: string) => Number(/\d+/.exec(katak)![0]);

function qatorBalandligi(katak: string, matn: string): number | null {
  const sig = BELGI_QATORGA[katak] ?? (/^A(13|16|17|19|21|22|24)$/.test(katak) ? KOMISSIYA_BELGI : 0);
  if (!sig) return null;
  const qatorlar = matn.split(/\r?\n/).reduce((s, p) => s + Math.max(1, Math.ceil(p.length / sig)), 0);
  return qatorlar <= 1 ? null : qatorlar * QATOR_PT + 4;
}

function katakYoz(xml: string, katak: string, matn: string): string {
  const re = new RegExp(`<c r="${katak}"([^>]*?)(?:/>|>[\\s\\S]*?</c>)`);
  const m = re.exec(xml);
  if (!m) throw new Error(`Shablonda ${katak} katagi yo'q (katak xaritasi shablonga mos emas).`);
  const atr = m[1].replace(/\s+t="[^"]*"/, '');
  const yangi = `<c r="${katak}"${atr} t="inlineStr"><is><t xml:space="preserve">${xmlEsc(xmlTozala(matn))}</t></is></c>`;
  return xml.slice(0, m.index) + yangi + xml.slice(m.index + m[0].length);
}

function qatorBalandligiQoy(xml: string, qator: number, pt: number): string {
  const re = new RegExp(`<row r="${qator}"([^>]*)>`);
  const m = re.exec(xml);
  if (!m) return xml;
  const eski = Number(/\bht="([\d.]+)"/.exec(m[1])?.[1] ?? 0);
  if (eski >= pt) return xml;
  const atr = m[1].replace(/\s+ht="[^"]*"/, '').replace(/\s+customHeight="[^"]*"/, '');
  return xml.slice(0, m.index) + `<row r="${qator}"${atr} ht="${pt}" customHeight="1">` + xml.slice(m.index + m[0].length);
}

/** Bitta АОСР -> egasining АКТ shabloni (xlsx baytlari). */
export function aosrShablonXlsx(k: AosrKirish): Uint8Array {
  const { variant, kataklar } = aktKataklari(k);
  const fayllar = unzipSync(shablonBaytlari(variant));
  let xml = strFromU8(fayllar[SHEET]);
  const balandlik = new Map<number, number>();
  for (const [katak, matn] of kataklar) {
    xml = katakYoz(xml, katak, matn);
    const pt = qatorBalandligi(katak, matn);
    if (pt) balandlik.set(qatorRaqami(katak), Math.max(pt, balandlik.get(qatorRaqami(katak)) ?? 0));
  }
  for (const [qator, pt] of balandlik) xml = qatorBalandligiQoy(xml, qator, pt);
  fayllar[SHEET] = strToU8(xml);
  return zipSync(fayllar, { level: 6 });
}

/** Ommaviy: har akt alohida xlsx (shablon bir varaqli), hammasi bitta zip da. Fayl nomlari takrorlanmaydi. */
export function aosrShablonZip(aktlar: readonly AosrKirish[], o: { sanasiz?: boolean } = {}): { zip: Uint8Array; fayllar: string[] } {
  const chiqish: Record<string, Uint8Array> = {};
  const ishlatilgan = new Set<string>();
  for (const asl of aktlar) {
    const k = o.sanasiz ? { ...asl, sana: null, boshlanishSana: null, tugashSana: null } : asl;
    let nom = aosrFaylNomi(k.obyektNomi, k.raqam, k.sana);
    for (let i = 2; ishlatilgan.has(nom.toLowerCase()); i++) nom = nom.replace(/(\.xlsx)$/i, `_${i}$1`);
    ishlatilgan.add(nom.toLowerCase());
    chiqish[nom] = aosrShablonXlsx(k);
  }
  return { zip: zipSync(chiqish, { level: 1 }), fayllar: Object.keys(chiqish) };
}
