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

/** Logo qutisi (EMU): shablondagi chap yuqori rasm o'rni. */
const LOGO_EN = 1400175;
const LOGO_BOY = 1038225;

/** PNG/JPEG o'lchami (piksel); o'qib bo'lmasa null. */
function rasmOlchami(b: Uint8Array): { en: number; boy: number } | null {
  const u16 = (i: number) => (b[i] << 8) | b[i + 1];
  if (b[0] === 0x89 && b[1] === 0x50) return { en: u16(16) * 65536 + u16(18), boy: u16(20) * 65536 + u16(22) };
  for (let i = 2; b[0] === 0xff && i + 9 < b.length && b[i] === 0xff; i += 2 + u16(i + 2)) {
    if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc3) return { en: u16(i + 7), boy: u16(i + 5) };
  }
  return null;
}

/**
 * Shablonda logo YO'Q (shaffof 1x1 o'rinbosar) — faqat aktning o'z kompaniyasi logosi qo'yiladi, nisbati saqlanadi.
 * Logo berilmasa burchak bo'sh qoladi: boshqa tashkilot belgisi hech qachon chiqmaydi.
 */
function logoQoy(fayllar: Record<string, Uint8Array>, logo: NonNullable<AosrKirish['logo']>): void {
  const bayt = b64Bayt(logo.base64);
  const jpeg = logo.ext === 'jpeg';
  if (jpeg) {
    delete fayllar['xl/media/image1.png'];
    fayllar['[Content_Types].xml'] = strToU8(strFromU8(fayllar['[Content_Types].xml']).replace('<Default ', '<Default ContentType="image/jpeg" Extension="jpeg"/><Default '));
  }
  fayllar[jpeg ? 'xl/media/image1.jpeg' : 'xl/media/image1.png'] = bayt;
  const o = rasmOlchami(bayt);
  const k = o && o.en && o.boy ? Math.min(LOGO_EN / o.en, LOGO_BOY / o.boy) : 0;
  for (const yol of Object.keys(fayllar)) {
    if (jpeg && /^xl\/drawings\/_rels\//.test(yol)) fayllar[yol] = strToU8(strFromU8(fayllar[yol]).replace('media/image1.png', 'media/image1.jpeg'));
    if (k && o && /^xl\/drawings\/drawing\d+\.xml$/.test(yol)) {
      fayllar[yol] = strToU8(strFromU8(fayllar[yol]).replace(`<xdr:ext cx="${LOGO_EN}" cy="${LOGO_BOY}"/>`, `<xdr:ext cx="${Math.round(o.en * k)}" cy="${Math.round(o.boy * k)}"/>`));
    }
  }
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
  if (k.logo?.base64) logoQoy(fayllar, k.logo);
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
