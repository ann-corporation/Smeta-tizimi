/**
 * Ishlar ro'yxatini (defekt akt, ishlar hajmi vedomosti) fayldan yoki matndan o'qish — AI'siz, deterministik.
 * Fayl formati shu yerda ajratiladi; ma'no (ustun, bo'lim, jami, resurs) — oqish-jadval.ts yadrosida.
 */
import { t } from '../../i18n/til';
import type { MatnBo } from '../loyiha-smeta/jadval';
import { shtampBelgisi } from '../loyiha-smeta/tahlil';
import { dxfdanMatn, dxfmi, ikkilikDxf } from '../loyiha-smeta/dxf';
import type { Chiziq } from '../loyiha-smeta/pdf-oqish';
import { chiziqKataklari } from './chiziq-katak';
import { chizmadan, shtampsiz, spesdanIshlar, spesTuri } from './loyihadan';
import { excelKataklari, ikkiManba, maxsusJadvallar, toliqJadvallar, type MaxsusBosh, type MaxsusJadval } from './loyiha-jadval';
import { royxatMatndan, varaqlardan, type IchkiVaraq } from './oqish-jadval';
import { soz, toza, type Xom } from './oqish-katak';
import { pdfVaraqlari, skanlar } from './oqish-pdf';
import { oxshashsiz, type OtkazilganSatr, type RoyxatManba, type RoyxatNatija, type RoyxatXatosi } from './turlar';

export { royxatMatndan, royxatQatorlardan } from './oqish-jadval';

export const MAX_FAYL = 20 * 1024 * 1024;
const xato = (x: RoyxatXatosi, skanSahifalar: number[] = []): RoyxatNatija => ({ ishlar: [], otkazilgan: [], skanSahifalar, xato: x });

/** Sahifada pardoz vedomosti yoki pol/xona eksplikatsiyasi bo'lishi mumkinmi: jadval chiziqlari faqat shunda o'qiladi (og'ir chizmada qimmat). */
export const maxsusBormi = (matnlar: readonly string[]): boolean => { const s = soz(matnlar.join(' ')); return /площад|maydon|майдон/u.test(s) && /помещен|отделк|(?<!\p{L})пол(?:а|ов|ы)?(?!\p{L})|потол|(?<!\p{L})xona|хона|shift|шифт/u.test(s); };
const spesBormi = (matnlar: readonly string[]): boolean => { const s = soz(matnlar.join(' ')); return /наименован/u.test(s) && /(?<!\p{L})кол/u.test(s) && /обозначен|завод|изготовит|масса|про[её]м/u.test(s); };

/** Sahifama-sahifa tanlov: maxsus jadvalli sahifa va uning sarlavhasiz davomi bo'lishi mumkin bo'lgan keyingi sahifalar (ko'pi bilan 6). */
export function maxsusSahifa(): (matnlar: readonly string[]) => boolean { let qoldi = 0; return m => { if (maxsusBormi(m)) qoldi = 7; return qoldi-- > 0 || spesBormi(m); }; }

const TOL = 1.5;
/** Chizmadagi maxsus jadvallar sahifa-sahifa; o'qilgan kataklarning matni qolgan o'quvchilarga berilmaydi (ikki marta sanalmaydi). */
function maxsuslar(items: readonly MatnBo[], fayl: string, chiziqlar: Record<number, Chiziq[]>): { maxsus: Map<number, MaxsusJadval[]>; qolgan: MatnBo[] } {
  const maxsus = new Map<number, MaxsusJadval[]>();
  let davom: MaxsusBosh | null = null;
  for (const sahifa of [...new Set(items.map(i => i.sahifa))].sort((a, b) => a - b)) {
    const l = chiziqlar[sahifa], bo = l?.length ? items.filter(i => i.sahifa === sahifa) : [];
    const k = bo.length ? chiziqKataklari(bo, l, TOL) : [], js = maxsusJadvallar(k, { fayl, tur: 'pdf', sahifa }, `x${sahifa}`, TOL, davom);
    davom = js.at(-1)?.bosh ?? null;
    // Chiziqli spetsifikatsiya: bir necha satrli nom va sarlavha katak chegarasi bo'yicha, taxminsiz yig'iladi.
    const belgi = shtampBelgisi(bo), sp = toliqJadvallar(k.filter(c => !js.some(j => c.y0 >= j.quti.y0 - TOL && c.y1 <= j.quti.y1 + TOL && c.x0 >= j.quti.x0 - TOL && c.x1 <= j.quti.x1 + TOL)), TOL, s => spesTuri(s) != null);
    const spes = sp.flatMap((j, i): MaxsusJadval[] => {
      const r = varaqlardan([{ sahifa, rows: j.rows, raqamlar: j.raqamlar }], { fayl, tur: 'pdf' });
      if (!r.ishlar.length) return [];
      const e = spesdanIshlar(r.ishlar.map(x => ({ ...x, id: `p${sahifa}:${i + 1}:${x.id}` })), belgi ?? (spesTuri(j.sarlavha) === 'uskuna' ? 'ТХ-' : ''));
      return [{ tur: 'spes', nom: '', ishlar: e.ishlar, otkazilgan: [...r.otkazilgan, ...e.resurs], quti: j.quti, bosh: null }];
    });
    js.push(...spes);
    if (!js.length) continue;
    // Chiziqlar to'ridagi raqam emas, jadvaldagi tartib raqami.
    const hamma = js.flatMap(j => [...j.ishlar, ...j.otkazilgan].map(x => x.manba.qator)), tartib = new Map([...new Set(hamma)].sort((a, b) => a - b).map((x, i) => [x, i + 1]));
    const qayta = <T extends { manba: RoyxatManba }>(x: T): T => ({ ...x, manba: { ...x.manba, qator: tartib.get(x.manba.qator)! } });
    maxsus.set(sahifa, js.map(j => ({ ...j, ishlar: j.ishlar.map(qayta), otkazilgan: j.otkazilgan.map(qayta) })));
  }
  const olingan = (i: MatnBo) => { const x = i.tik ? i.x - i.h / 2 : i.x + Math.min(i.w / 2, i.h * 1.5), y = i.tik ? i.y + i.h - i.w / 2 : i.y + i.h / 2; return maxsus.get(i.sahifa)?.some(j => x > j.quti.x0 && x < j.quti.x1 && y > j.quti.y0 && y < j.quti.y1); };
  return { maxsus, qolgan: maxsus.size ? items.filter(i => !olingan(i)) : [...items] };
}

/** PDF matn elementlari (pdfdanMatn chiqishi). `sahifalar` berilsa matnsiz sahifalar skan deb ko'rsatiladi; `chiziqlar` — sahifadagi jadval chiziqlari (bo'lsa). */
export function royxatPdfItemlardan(hammasi: MatnBo[], fayl: string, sahifalar = hammasi.reduce((a, i) => Math.max(a, i.sahifa), 0), chiziqlar: Record<number, Chiziq[]> = {}): RoyxatNatija {
  const skan = skanlar(hammasi, sahifalar);
  if (skan.length >= sahifalar) return xato('MATN_QATLAMI_YOQ', skan);
  const { maxsus, qolgan: items } = maxsuslar(hammasi, fayl, chiziqlar);
  const oqi = (bo: MatnBo[]) => varaqlardan(pdfVaraqlari(shtampsiz(bo)), { fayl, tur: 'pdf' });
  // Chizma albomi: shtampli varaqlarning jadvallari alohida o'qiladi va elementlari ishga aylantiriladi; ishlar vedomosti shtampli bo'lsa ham shu yerda qoladi.
  const c = chizmadan(items, fayl, oqi, false, maxsus);
  const oddiy = items.filter(i => !c.chizma.has(i.sahifa));
  const bosh: RoyxatNatija = { ishlar: [], otkazilgan: [], skanSahifalar: [], xato: null };
  const o = oddiy.length ? oqi(oddiy) : bosh, k = o.ishlar.length || c.ishlar.length ? null : chizmadan(items, fayl, oqi, true, maxsus);
  const r: RoyxatNatija = k?.ishlar.length ? { ...bosh, ishlar: k.ishlar, otkazilgan: k.otkazilgan }
    : { ...bosh, ishlar: [...o.ishlar, ...c.ishlar], otkazilgan: [...(c.ishlar.length && !o.ishlar.length ? o.otkazilgan.map(oxshashsiz) : o.otkazilgan), ...c.otkazilgan], xato: o.ishlar.length + c.ishlar.length || maxsus.size || c.otkazilgan.some(x => x.sabab === 'RESURS') ? null : o.xato ?? 'JADVAL_TOPILMADI' };
  return { ...r, ishlar: ikkiManba(r.ishlar, [...maxsus.values()].flat()), skanSahifalar: skan };
}

const ustunHarfi = (c: number): string => (c >= 26 ? ustunHarfi(Math.floor(c / 26) - 1) : '') + String.fromCharCode(65 + (c % 26));
type Tur = 'excel' | 'word' | 'pdf' | 'dxf' | 'matn';
const KENGAYTMA: Record<string, Tur> = { xlsx: 'excel', xlsm: 'excel', xls: 'excel', docx: 'word', pdf: 'pdf', dxf: 'dxf', txt: 'matn', csv: 'matn', tsv: 'matn' };
const boshi = (b: Uint8Array, ...s: number[]): boolean => s.every((x, i) => b[i] === x);

/** Kengaytma va imzo birga: tanilgan kengaytma lekin mos kelmagan mazmun — FAYL_BUZUQ. */
function turAniqla(nom: string, b: Uint8Array): Tur | RoyxatXatosi {
  const kt = /\.([a-z0-9]+)$/i.exec(nom.trim())?.[1].toLowerCase() ?? '';
  const t = KENGAYTMA[kt];
  const zip = boshi(b, 0x50, 0x4b, 0x03, 0x04); const ole = boshi(b, 0xd0, 0xcf, 0x11, 0xe0);
  const pdf = new TextDecoder('latin1').decode(b.subarray(0, 1024)).includes('%PDF-');
  if (kt && !t) return 'FAYL_TURI';
  if (t === 'dxf') return ikkilikDxf(b) ? 'DXF_IKKILIK' : dxfmi(b) ? 'dxf' : 'FAYL_BUZUQ';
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
  const maxsus: MaxsusJadval[] = [], spes = new Map<string, NonNullable<ReturnType<typeof spesTuri>>>();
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
    // Loyiha jadvallari (pardoz, pol, xona) o'z o'quvchisida: o'qilgan kataklar ro'yxat o'quvchisidan olib tashlanadi. Yashirin qatorli varaqda birlashma chegarasi ishonchsiz, u oddiy yo'lda qoladi.
    if (!yq.size && maxsusBormi(rows.slice(0, 400).flat().filter(v => typeof v === 'string') as string[])) {
      const js = maxsusJadvallar(excelKataklari(rows, s.merges), { fayl, tur: 'excel', varaq: s.name }, `e${maxsus.length}`, 0.01);
      for (const { quti } of js) for (let i = quti.y0; i < quti.y1; i++) rows[i] = rows[i].map((v, c) => (c >= quti.x0 && c < quti.x1 ? null : v));
      maxsus.push(...js);
    }
    const sp = rows.slice(0, 40).map((_, i) => spesTuri([...(rows[i] ?? []), ...(rows[i + 1] ?? [])].map(toza).join(' '))).find(Boolean);
    if (sp) spes.set(s.name, sp);
    if (!yq.size) return { nom: s.name, rows, birlashgan };
    rows.forEach((r, i) => { const matn = r.map(toza).filter(Boolean).join(' | '); if (yq.has(i) && matn) yashirin.push({ matn, sabab: 'YASHIRIN', manba: manba(i + 1) }); });
    const qolgan = rows.flatMap((_, i) => (yq.has(i) ? [] : [i]));
    return { nom: s.name, rows: qolgan.map(i => rows[i]), raqamlar: qolgan.map(i => i + 1), birlashgan: new Set(qolgan.flatMap((i, j) => [...birlashgan].filter(b => b.startsWith(`${i}:`)).map(b => `${j}:${b.split(':')[1]}`))) };
  });
  // Yashirin varaq (odatda eski qoralama) o'qilmaydi, lekin borligi ko'rsatiladi.
  yashirin.push(...wb.sheets.filter(s => !korinadigan.includes(s) && s.rows.some(r => r.some(v => toza(v))))
    .map((s): OtkazilganSatr => ({ matn: s.name, sabab: 'YASHIRIN', manba: { fayl, tur: 'excel', varaq: s.name, qator: 1 } })));
  const r = varaqlardan(varaqlar, { fayl, tur: 'excel' }, yashirin);
  if (!maxsus.length && !spes.size) return r;
  const ishlar = maxsus.flatMap(m => m.ishlar), otkazilgan = [...r.otkazilgan, ...maxsus.flatMap(m => m.otkazilgan)];
  for (const i of r.ishlar) { const s = spes.get(i.manba.varaq ?? ''); if (!s) { ishlar.push(i); continue; } const e = spesdanIshlar([i], s === 'uskuna' ? 'ТХ-' : ''); ishlar.push(...e.ishlar); otkazilgan.push(...e.resurs); }
  return { ...r, ishlar: ikkiManba(ishlar, maxsus), otkazilgan, xato: ishlar.length || maxsus.length ? null : r.xato };
}

/** DXF chizma: yozuv va chiziqlari PDF bilan bitta yo'ldan o'tadi; manba — layout (varaq) nomi. */
export function royxatDxfdan(b: Uint8Array, fayl: string): RoyxatNatija {
  const d = dxfdanMatn(b), tanla = maxsusSahifa(), kerak = (i: number) => tanla(d.items.filter(x => x.sahifa === i).map(x => x.s));
  const r = d.items.length ? royxatPdfItemlardan(d.items, fayl, d.sahifalar.length, Object.fromEntries(d.sahifalar.flatMap((s, i) => (kerak(i + 1) ? [[i + 1, s.chiziqlar]] : [])))) : xato('JADVAL_TOPILMADI');
  const joy = <T extends { manba: RoyxatManba }>(x: T): T => { const { sahifa, ...m } = x.manba; return { ...x, manba: { ...m, tur: 'dxf', varaq: d.sahifalar[(sahifa ?? 1) - 1]?.nom ?? '' } }; };
  return { ...r, skanSahifalar: [], ishlar: r.ishlar.map(joy), otkazilgan: [...r.otkazilgan.map(joy), // O'qib bo'lmagan qism ro'yxat to'liqligiga ta'sir qiladi: ochiq ko'rsatiladi. O'chirilgan qatlam esa ataylab yashirilgan bo'ladi.
    ...d.ogoh.map((o): OtkazilganSatr => ({ matn: o.matn, sabab: 'TANILMADI', manba: { fayl, tur: 'dxf', qator: 1 }, ...(o.yopiq ? { oxshash: true as const } : {}) }))] };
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
        const tanla = maxsusSahifa(), p = await pdfdanMatn(bytes, undefined, items => tanla(items.map(i => i.s)));
        return royxatPdfItemlardan(p.items, fayl.name, p.sahifalar, p.chiziqlar);
      }
      case 'dxf': return royxatDxfdan(b, fayl.name);
      case 'matn': return royxatMatndan(matnDekod(b), fayl.name);
      default: return xato(tur);
    }
  } catch { return xato('FAYL_BUZUQ'); }
}
