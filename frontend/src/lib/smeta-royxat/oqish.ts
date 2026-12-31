/**
 * Ishlar ro'yxatini (defekt akt, ishlar hajmi vedomosti) fayldan yoki matndan o'qish — AI'siz, deterministik.
 * Fayl formati shu yerda ajratiladi; ma'no (ustun, bo'lim, jami, resurs) — oqish-jadval.ts yadrosida.
 */
import { t } from '../../i18n/til';
import type { MatnBo } from '../loyiha-smeta/jadval';
import { chizmadan, shtampsiz } from './loyihadan';
import { royxatMatndan, varaqlardan, type IchkiVaraq } from './oqish-jadval';
import { toza, type Xom } from './oqish-katak';
import { pdfVaraqlari, skanlar } from './oqish-pdf';
import { oxshashsiz, type OtkazilganSatr, type RoyxatNatija, type RoyxatXatosi } from './turlar';

export { royxatMatndan, royxatQatorlardan } from './oqish-jadval';

export const MAX_FAYL = 20 * 1024 * 1024;
const xato = (x: RoyxatXatosi, skanSahifalar: number[] = []): RoyxatNatija => ({ ishlar: [], otkazilgan: [], skanSahifalar, xato: x });

/** PDF matn elementlari (pdfdanMatn chiqishi). `sahifalar` berilsa matnsiz sahifalar skan deb ko'rsatiladi. */
export function royxatPdfItemlardan(items: MatnBo[], fayl: string, sahifalar = items.reduce((a, i) => Math.max(a, i.sahifa), 0)): RoyxatNatija {
  const skan = skanlar(items, sahifalar);
  if (skan.length >= sahifalar) return xato('MATN_QATLAMI_YOQ', skan);
  const oqi = (bo: MatnBo[]) => varaqlardan(pdfVaraqlari(shtampsiz(bo)), { fayl, tur: 'pdf' });
  // Chizma albomi: shtampli varaqlarning jadvallari alohida o'qiladi va elementlari ishga aylantiriladi; ishlar vedomosti shtampli bo'lsa ham shu yerda qoladi.
  const c = chizmadan(items, fayl, oqi);
  const oddiy = items.filter(i => !c.chizma.has(i.sahifa));
  const bosh: RoyxatNatija = { ishlar: [], otkazilgan: [], skanSahifalar: [], xato: null };
  const o = oddiy.length ? oqi(oddiy) : bosh, k = o.ishlar.length || c.ishlar.length ? null : chizmadan(items, fayl, oqi, true);
  const r: RoyxatNatija = k?.ishlar.length ? { ...bosh, ishlar: k.ishlar, otkazilgan: k.otkazilgan }
    : { ...bosh, ishlar: [...o.ishlar, ...c.ishlar], otkazilgan: [...(c.ishlar.length && !o.ishlar.length ? o.otkazilgan.map(oxshashsiz) : o.otkazilgan), ...c.otkazilgan], xato: o.ishlar.length + c.ishlar.length || c.otkazilgan.some(x => x.sabab === 'RESURS') ? null : o.xato ?? 'JADVAL_TOPILMADI' };
  return { ...r, skanSahifalar: skan };
}

const ustunHarfi = (c: number): string => (c >= 26 ? ustunHarfi(Math.floor(c / 26) - 1) : '') + String.fromCharCode(65 + (c % 26));
type Tur = 'excel' | 'word' | 'pdf' | 'matn';
const KENGAYTMA: Record<string, Tur> = { xlsx: 'excel', xlsm: 'excel', xls: 'excel', docx: 'word', pdf: 'pdf', txt: 'matn', csv: 'matn', tsv: 'matn' };
const boshi = (b: Uint8Array, ...s: number[]): boolean => s.every((x, i) => b[i] === x);

/** Kengaytma va imzo birga: tanilgan kengaytma lekin mos kelmagan mazmun — FAYL_BUZUQ. */
function turAniqla(nom: string, b: Uint8Array): Tur | RoyxatXatosi {
  const kt = /\.([a-z0-9]+)$/i.exec(nom.trim())?.[1].toLowerCase() ?? '';
  const t = KENGAYTMA[kt];
  const zip = boshi(b, 0x50, 0x4b, 0x03, 0x04); const ole = boshi(b, 0xd0, 0xcf, 0x11, 0xe0);
  const pdf = new TextDecoder('latin1').decode(b.subarray(0, 1024)).includes('%PDF-');
  if (kt && !t) return 'FAYL_TURI';
  if (t === 'matn') return zip || ole || pdf ? 'FAYL_BUZUQ' : 'matn';
  if (pdf) return !t || t === 'pdf' ? 'pdf' : 'FAYL_BUZUQ';
  if (zip) {
    if (t === 'pdf') return 'FAYL_BUZUQ';
    // Zip ichidagi yo'l nomlari siqilmagan: Word va Excel shu bilan ajraladi (kengaytma yo'q yoki adashgan bo'lsa ham).
    const matn = new TextDecoder('latin1').decode(b);
    if (matn.includes('word/document.xml')) return 'word';
    if (matn.includes('xl/workbook.')) return 'excel';
    return t ? 'FAYL_BUZUQ' : 'FAYL_TURI';
  }
  if (ole && kt === 'xls') return 'excel';
  return t ? 'FAYL_BUZUQ' : 'FAYL_TURI';
}

/**
 * Excel sonni boshqacha ko'rsatayotgan bo'lsa (sana, foiz, «0.0" тыс. м2"», mingga bo'lib ko'rsatish), o'quvchi ham ko'rinishini oladi:
 * birlik o'qiladi, tushunilmagani esa miqdor bo'lib o'tib ketmaydi.
 */
export function formatliQiymat(n: number, format: string): Xom {
  const f = format.split(';')[0], yozuv = [...f.matchAll(/"([^"]*)"|\\(.)|\[\$([^\]-]*)[^\]]*\]/g)].map(m => m[1] ?? m[2] ?? m[3] ?? '').join('').trim();
  const kod = f.replace(/"[^"]*"|\\.|\[[^\]]*\]|_.|\*./g, '');
  if (/[dmyhsдмгч]/i.test(kod.replace(/general|основной/gi, ''))) {
    const d = new Date(Math.round((n - 25569) * 86400000));
    return Number.isNaN(d.getTime()) || n < 1 ? `${n} (${t('vaqt')})` : [d.getUTCDate(), d.getUTCMonth() + 1].map(x => String(x).padStart(2, '0')).join('.') + `.${d.getUTCFullYear()}`;
  }
  if (kod.includes('%')) return `${Number((n * 100).toPrecision(12))}%`;
  if (/[~≈±<>]/.test(yozuv)) return `~${n}`;
  if (/[*×/]|[xхXХ]\s*\d/.test(yozuv)) return `${n} (${yozuv})`;
  if (/[\p{L}\d²³$€₽%]/u.test(yozuv)) return `${n} ${yozuv}`;
  return /[0#],+(?![0#?])/.test(kod) ? `${n} (${t('mingga bo‘lib ko‘rsatilgan')})` : n;
}
const SOF_IFODA = /^[\d\s.,()+*/-]+$/;

async function excelOqi(bytes: ArrayBuffer, fayl: string): Promise<RoyxatNatija> {
  const { readXlsxFonda } = await import('../f2-import-parse/xlsxFonda');
  const wb = await readXlsxFonda(bytes);
  const korinadigan = wb.sheets.some(s => !s.hidden) ? wb.sheets.filter(s => !s.hidden) : wb.sheets;
  const yashirin: OtkazilganSatr[] = [];
  const varaqlar: IchkiVaraq[] = korinadigan.map(s => {
    // Filtr yoki «Скрыть» bilan yashirilgan qator va ustun hisobga kirmaydi, lekin ro'yxatda ko'rinib turadi: kerak bo'lsa qo'lda olinadi.
    const yq = new Set(s.yashirinQatorlar), yu = new Set(s.yashirinUstunlar), manba = (qator: number) => ({ fayl, tur: 'excel' as const, varaq: s.name, qator });
    const ustunda = [...yu].some(c => s.rows.some(r => toza(r[c] as Xom)));
    if (ustunda) yashirin.push({ matn: t('Yashirin ustunlar o‘qilmadi: {u}', { u: [...yu].filter(c => s.rows.some(r => toza(r[c] as Xom))).map(ustunHarfi).join(', ') }), sabab: 'YASHIRIN', manba: manba(1) });
    const birlashgan = new Set(s.merges.filter(m => m.r2 > m.r1 && s.rows.slice(m.r1 + 1, m.r2 + 1).some((r, i) => r.some((v, c) => toza(v as Xom) && !yq.has(m.r1 + 1 + i) && (c < m.c1 || c > m.c2)))).map(m => `${m.r1}:${m.c1}`));
    // Ustidan chizilgan son yoki izoh (comment) qo'yilgan miqdor ham o'z-o'zidan olinmaydi.
    for (const x of [...s.chizilgan ?? [], ...s.izohli ?? []]) birlashgan.add(x);
    const rows = s.rows.map((r, i): Xom[] => {
      if (s.sonFormati?.[i]) r = r.map((v, c) => { const fmt = s.sonFormati![i]?.[c]; return typeof v === 'number' && fmt ? formatliQiymat(v, fmt) as typeof v : v; });
      const f = s.formulalar?.[i];
      if (!f) return r as Xom[];
      // Keshlangan qiymati yo'q formula: sof arifmetika hisoblanadi, qolgani «=…» ko'rinishida — miqdor noaniq bo'ladi.
      return Array.from({ length: Math.max(r.length, f.length) }, (_, c): Xom => (toza(r[c]) || !f[c] ? r[c] ?? null : SOF_IFODA.test(f[c]!) ? f[c]! : `=${f[c]}`));
    }).map(r => (yu.size ? r.map((v, c) => (yu.has(c) ? null : v)) : r));
    if (!yq.size) return { nom: s.name, rows, birlashgan };
    rows.forEach((r, i) => { const matn = r.map(toza).filter(Boolean).join(' | '); if (yq.has(i) && matn) yashirin.push({ matn, sabab: 'YASHIRIN', manba: manba(i + 1) }); });
    const qolgan = rows.flatMap((_, i) => (yq.has(i) ? [] : [i]));
    return { nom: s.name, rows: qolgan.map(i => rows[i]), raqamlar: qolgan.map(i => i + 1), birlashgan: new Set(qolgan.flatMap((i, j) => [...birlashgan].filter(b => b.startsWith(`${i}:`)).map(b => `${j}:${b.split(':')[1]}`))) };
  });
  // Yashirin varaq (odatda eski qoralama) o'qilmaydi, lekin borligi ko'rsatiladi.
  yashirin.push(...wb.sheets.filter(s => !korinadigan.includes(s) && s.rows.some(r => r.some(v => toza(v))))
    .map((s): OtkazilganSatr => ({ matn: s.name, sabab: 'YASHIRIN', manba: { fayl, tur: 'excel', varaq: s.name, qator: 1 } })));
  return varaqlardan(varaqlar, { fayl, tur: 'excel' }, yashirin);
}

function matnDekod(b: Uint8Array): string {
  if (boshi(b, 0xff, 0xfe)) return new TextDecoder('utf-16le').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1251').decode(b); }
}

export async function royxatFayldan(fayl: File | { name: string; bytes: ArrayBuffer }): Promise<RoyxatNatija> {
  // `File` ning o'zida ham `bytes()` metodi bor (yangi brauzerlar) — tur bo'yicha emas, qiymat bo'yicha ajratiladi.
  const tayyor = 'bytes' in fayl && typeof fayl.bytes !== 'function' ? fayl.bytes as unknown as ArrayBuffer : null;
  const hajmi = tayyor ? tayyor.byteLength : (fayl as unknown as File).size;
  if (hajmi > MAX_FAYL) return xato('FAYL_KATTA');
  try {
    const bytes = tayyor ?? await (fayl as unknown as File).arrayBuffer();
    const b = new Uint8Array(bytes);
    const tur = turAniqla(fayl.name, b);
    switch (tur) {
      case 'excel': return await excelOqi(bytes, fayl.name);
      case 'word': {
        const { docxVaraqlari } = await import('./oqish-docx');
        return varaqlardan(docxVaraqlari(b), { fayl: fayl.name, tur: 'word' });
      }
      case 'pdf': {
        const { pdfdanMatn } = await import('../loyiha-smeta/pdf-oqish');
        const p = await pdfdanMatn(bytes);
        return royxatPdfItemlardan(p.items, fayl.name, p.sahifalar);
      }
      case 'matn': return royxatMatndan(matnDekod(b), fayl.name);
      default: return xato(tur);
    }
  } catch { return xato('FAYL_BUZUQ'); }
}
