/**
 * Dependency-free .xlsx reader using only Web-standard APIs (ArrayBuffer,
 * DecompressionStream, TextDecoder, Blob/Response) — runs in a Cloudflare
 * Worker, a browser, or Node ≥18, with NO Node `fs`/`child_process` and no
 * npm package. This is the missing half of T2-GAS-EXIT-001 §4 ("F2 file
 * parsing must exit GAS"): `_f2lab/xlsx.js` (the GAS-side reference) does
 * the same job by shelling out to `powershell Expand-Archive`, which cannot
 * run in a Worker — this reads the ZIP's central directory and inflates
 * DEFLATE entries directly instead.
 *
 * The XML/sharedStrings parsing below (regex-based cell/row extraction) is
 * a direct, intentional port of `_f2lab/xlsx.js`'s own approach — that part
 * was already platform-agnostic (pure string regex), only the unzip
 * mechanism needed replacing.
 *
 * Verified 2026-09-04 against a real production F2 act (Amfiteatr, Февраль,
 * 526KB / 2998 rows, found via Google Drive) — see
 * `ops/handoff/T2_GAS_EXIT_001.md` §Remaining item 1 for how, and why the
 * real file itself is not committed to this (public) repo. The self-
 * contained test in `xlsxReader.test.ts` builds a minimal valid .xlsx byte-
 * for-byte in memory instead, so this module's own test suite needs no
 * external fixture.
 */
import type { SheetGrid, CellValue } from './types';

export interface XlsxSheet {
  name: string;
  rows: SheetGrid;
  merges: Array<{ r1: number; c1: number; r2: number; c2: number }>;
  /** Excelda yashirin varaq (state=hidden/veryHidden) — odatda eski qoralama. */
  hidden?: boolean;
  /** Sonli katakning Excel formati («General» dan boshqa bo'lsa): sana, foiz, «0.0" тыс. м2"». */
  sonFormati?: Array<Array<string | undefined>>;
  /** Ustidan chizilgan (bekor qilingan) va izoh (comment) yozilgan kataklar, «qator:ustun» 0 dan. */
  chizilgan?: string[];
  izohli?: string[];
  /** Yashirilgan (filtr yoki «Скрыть») qator va ustunlar, 0 dan; yo'q bo'lsa maydon ham yo'q. */
  yashirinQatorlar?: number[];
  yashirinUstunlar?: number[];
  /** Source formula/outline evidence for the universal document reader. */
  formulalar?: Array<Array<string | null | undefined>>;
  outline?: Array<number | undefined>;
  /** OOXML numeric lexical values, before conversion to JS Number. */
  numericText?: Array<Array<string | null | undefined>>;
}
export interface XlsxWorkbook {
  sheets: XlsxSheet[];
  sheet(name: string): XlsxSheet | null;
}

/** Optional cell evidence for non-estimate source adapters. Default readXlsx is unchanged. */
export type XlsxCellEvidence = {
  value: CellValue; displayed: string; type: string; dateFormatted: boolean;
  excelDate: { y: number; m: number; d: number } | null; formula: string | null;
};

/** Worksheet names only (no cells are parsed) — lets a source adapter show which sheets it will skip. */
export async function readXlsxSheetNames(bytes: Uint8Array): Promise<string[]> {
  const XLSX = await import('xlsx');
  return XLSX.read(Uint8Array.from(bytes), { type: 'array', bookSheets: true }).SheetNames;
}

/** Read one explicitly selected worksheet with its original number/date-format evidence. */
export async function readXlsxCellEvidence(bytes: Uint8Array, wantedSheet: string): Promise<{
  sheetNames: string[]; sheet: { name: string; cells: Array<Array<XlsxCellEvidence | undefined>> } | null;
}> {
  const XLSX = await import('xlsx');
  const source = Uint8Array.from(bytes);
  const metadata = XLSX.read(source, { type: 'array', bookSheets: true });
  const names = metadata.SheetNames.filter(n => n.normalize('NFKC').trim().toLowerCase() === wantedSheet.normalize('NFKC').trim().toLowerCase());
  if (names.length !== 1) return { sheetNames: metadata.SheetNames, sheet: null };
  const name = names[0];
  const book = XLSX.read(source, { type: 'array', sheets: [name], cellNF: true, cellDates: false, cellFormula: true });
  const cells: Array<Array<XlsxCellEvidence | undefined>> = [];
  const date1904 = !!book.Workbook?.WBProps?.date1904;
  for (const [address, raw] of Object.entries(book.Sheets[name] ?? {})) {
    if (address.startsWith('!')) continue;
    const cell = raw as import('xlsx').CellObject;
    const { r, c } = XLSX.utils.decode_cell(address);
    const date = typeof cell.v === 'number' ? XLSX.SSF.parse_date_code(cell.v, { date1904 }) : null;
    (cells[r] ??= [])[c] = {
      value: cell.v == null ? null : typeof cell.v === 'string' || typeof cell.v === 'number' ? cell.v : String(cell.v),
      displayed: String(cell.w ?? cell.v ?? ''), type: cell.t,
      dateFormatted: cell.t === 'd' || (typeof cell.z === 'string' && XLSX.SSF.is_date(cell.z)),
      excelDate: date ? { y: date.y, m: date.m, d: date.d } : null, formula: cell.f ?? null,
    };
  }
  return { sheetNames: metadata.SheetNames, sheet: { name, cells } };
}

/** Faylni faqat KO'RSATISH uchun (hujjat ko'ruvchi): matn ko'rinishi, ustun eni, birlashma — hisob-kitobga ishlatilmaydi. */
export type XlsxViewSheet = {
  name: string; hidden: boolean;
  /** Faqat to'ldirilgan kataklar (0 dan). */
  cells: Array<{ r: number; c: number; text: string; numeric: boolean }>;
  merges: Array<{ r1: number; c1: number; r2: number; c2: number }>;
  cols: Array<{ hidden: boolean; px?: number } | undefined>;
  rows: Array<{ hidden: boolean; px?: number } | undefined>;
  /** Avtofiltr sarlavhasi turgan qator (1 dan); yo'q bo'lsa 0. */
  filterRow: number;
  /** Chegaradan tashqarida kataklar qoldi. */
  truncated: boolean;
};
export async function readXlsxView(input: Uint8Array | string, o: { maxRows: number; maxCols: number; delimiter?: string }): Promise<XlsxViewSheet[]> {
  const XLSX = await import('xlsx');
  const common = { cellStyles: true, cellNF: true, cellText: true, sheetRows: o.maxRows + 1 } as const;
  const wb = typeof input === 'string'
    ? XLSX.read(input, { ...common, type: 'string', raw: true, ...(o.delimiter ? { FS: o.delimiter } : {}) })
    : XLSX.read(input, { ...common, type: 'array' });
  return wb.SheetNames.map((name, i) => {
    const ws = wb.Sheets[name];
    const cells: XlsxViewSheet['cells'] = [];
    let truncated = false;
    // Faqat haqiqatda to'ldirilgan kataklar ko'riladi: ba'zi fayllarning «diapazoni» million qatorgacha cho'zilgan.
    for (const address of Object.keys(ws)) {
      if (address[0] === '!') continue;
      const { r, c } = XLSX.utils.decode_cell(address);
      const k = ws[address] as import('xlsx').CellObject;
      if (k.t === 'z' || k.v === undefined || k.v === '') continue;
      if (r >= o.maxRows || c >= o.maxCols) { truncated = true; continue; }
      cells.push({ r, c, text: k.w ?? (k.v instanceof Date ? k.v.toLocaleDateString('ru-RU') : String(k.v)), numeric: k.t === 'n' });
    }
    const filter = (ws['!autofilter'] as { ref?: string } | undefined)?.ref;
    return {
      name, hidden: !!wb.Workbook?.Sheets?.[i]?.Hidden, cells, truncated,
      merges: (ws['!merges'] ?? []).map((m) => ({ r1: m.s.r, c1: m.s.c, r2: m.e.r, c2: m.e.c })),
      // Fayldagi en (belgi) Excel'dagi 7px shrift bo'yicha: kutubxona wpx'i 6px bilan hisoblab, raqamlarni qirqib qo'yadi.
      cols: Array.from((ws['!cols'] ?? []) as Array<import('xlsx').ColInfo | undefined>, (u) => u && { hidden: !!u.hidden, px: u.width ? u.width * 7 : u.wpx ?? (u.wch ? u.wch * 7 + 5 : undefined) }),
      rows: Array.from((ws['!rows'] ?? []) as Array<import('xlsx').RowInfo | undefined>, (u) => u && { hidden: !!u.hidden, px: u.hpx ?? (u.hpt ? u.hpt * 4 / 3 : undefined) }),
      filterRow: filter ? XLSX.utils.decode_range(filter).s.r + 1 : 0,
    };
  });
}

/** OLE2/CFBF magic bytes -- every legacy binary `.xls` (Excel 97-2003, BIFF8)
 *  file starts with exactly this signature, regardless of extension. Real
 *  `.xlsx` is a ZIP and never starts with this. */
const OLE2_SIG = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

function isLegacyOle2(buf: Uint8Array): boolean {
  if (buf.length < OLE2_SIG.length) return false;
  for (let i = 0; i < OLE2_SIG.length; i++) if (buf[i] !== OLE2_SIG[i]) return false;
  return true;
}

/**
 * Owner (2026-09-07): "eski shakldagi exellni ocholmas ekan tizim ... hamma
 * joyda ham bunaqa versiyaga bog'liq holda masala qilmasin, universal
 * bo'lsin" -- old-format (.xls, Excel 97-2003 BIFF8) files must open
 * everywhere this reads a spreadsheet, not per-page. Fixed ONCE here (the
 * one function every upload path calls) rather than in each caller.
 *
 * BIFF8 is a completely different binary format from OOXML (an OLE2
 * compound-file container, not a ZIP) -- there is no reasonable
 * dependency-free way to parse it (unlike the ZIP+XML `.xlsx` path above,
 * which is simple enough to hand-roll). SheetJS is the standard, battle-
 * tested reader for it; loaded via dynamic import so the ~800KB parser
 * only ever downloads for someone who actually uploads a legacy file --
 * every current real upload path is a real `.xlsx`, so this changes
 * nothing for the common case.
 */
async function readWithSheetJs(buf: Uint8Array): Promise<XlsxWorkbook> {
  let XLSX: typeof import('xlsx');
  try {
    XLSX = await import('xlsx');
  } catch {
    throw new Error('XLS_SPREADSHEET_READER_UNAVAILABLE: jadval formatini o‘qish kutubxonasi yuklanmadi.');
  }
  const wb = XLSX.read(buf, { type: 'array', cellDates: false, cellFormula: true, cellStyles: true, cellNF: true });
  const sheets: XlsxSheet[] = wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name];
    const sourceRange = ws['!ref'] ? { s: { r: 0, c: 0 }, e: XLSX.utils.decode_range(ws['!ref']).e } : 0;
    const rows = (XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, range: sourceRange, blankrows: true }) as unknown[][])
      .map((row) => row.map((cell): CellValue => {
        if (cell == null) return null;
        if (typeof cell === 'string' || typeof cell === 'number') return cell;
        return String(cell);
      }));
    const merges: XlsxSheet['merges'] = (ws['!merges'] || []).map((m) => ({
      r1: m.s.r, c1: m.s.c, r2: m.e.r, c2: m.e.c,
    }));
    const hidden = !!wb.Workbook?.Sheets?.find((s) => s.name === name)?.Hidden;
    const formulalar: XlsxSheet['formulalar'] = [];
    const sonFormati: NonNullable<XlsxSheet['sonFormati']> = [], izohli: string[] = [], chizilgan: string[] = [];
    for (const [address, cell] of Object.entries(ws)) {
      if (!address.startsWith('!')) {
        const c = cell as import('xlsx').CellObject & { c?: unknown[]; s?: { font?: { strike?: boolean } } }, a = XLSX.utils.decode_cell(address);
        if (c.c?.length) izohli.push(`${a.r}:${a.c}`);
        if (c.s?.font?.strike) chizilgan.push(`${a.r}:${a.c}`);
      }
      const z = address.startsWith('!') || (cell as import('xlsx').CellObject).t !== 'n' ? undefined : (cell as import('xlsx').CellObject).z;
      if (typeof z === 'string' && z !== 'General') { const a = XLSX.utils.decode_cell(address); (sonFormati[a.r] ??= [])[a.c] = z; }
      if (address.startsWith('!') || !(cell as import('xlsx').CellObject).f) continue;
      const { r, c } = XLSX.utils.decode_cell(address);
      (formulalar[r] ??= [])[c] = (cell as import('xlsx').CellObject).f;
    }
    const outline = (ws['!rows'] ?? []).map((row) => row?.level);
    const yq = (ws['!rows'] ?? []).flatMap((x, i) => (x?.hidden ? [i] : [])), yu = (ws['!cols'] ?? []).flatMap((x, i) => (x?.hidden ? [i] : []));
    return { name, rows, merges, formulalar, outline, ...(sonFormati.length ? { sonFormati } : {}), ...(izohli.length ? { izohli } : {}), ...(chizilgan.length ? { chizilgan } : {}), ...(hidden ? { hidden } : {}), ...(yq.length ? { yashirinQatorlar: yq } : {}), ...(yu.length ? { yashirinUstunlar: yu } : {}) };
  });
  return { sheets, sheet: (name: string) => sheets.find((s) => s.name === name) ?? null };
}

async function readLegacyXls(buf: Uint8Array): Promise<XlsxWorkbook> {
  try {
    return await readWithSheetJs(buf);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('XLS_SPREADSHEET_READER_UNAVAILABLE')) {
      throw new Error('XLS_LEGACY_READER_UNAVAILABLE: eski (.xls) formatni o‘qish kutubxonasi yuklanmadi.');
    }
    throw error;
  }
}

const EOCD_SIG = 0x06054b50;
const CENTRAL_DIR_SIG = 0x02014b50;
const LOCAL_HEADER_SIG = 0x04034b50;

function u16(v: DataView, off: number): number { return v.getUint16(off, true); }
function u32(v: DataView, off: number): number { return v.getUint32(off, true); }

async function inflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  /* `Blob.stream()` Chrome va Workersda bor, lekin Vitest/jsdom kabi haqiqiy
     browser bo'lmagan muhitlarda Blob yarim-implementatsiya bo'lishi mumkin.
     `Response(Uint8Array).body` esa browser, Worker va Node 18+da bir xil
     Web Streams kontraktini beradi. Shu yo'l siqilgan Excel faylini hamma
     import yo'llarida bir xil o'qiydi; faqat testni emas, parserning o'zini
     portativ qiladi. */
  // `bytes` TypedArray'i SharedArrayBuffer ko'rinishida ham kelishi mumkin;
  // Response uchun esa mutlaqo oddiy, mustaqil ArrayBuffer beramiz.
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const source = new Response(copy.buffer).body;
  if (!source) throw new Error('XLSX_STREAM_UNAVAILABLE: compressed XLSX oqimi ochilmadi');
  const stream = source.pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

interface ZipEntry { method: number; compSize: number; localHeaderOffset: number }

/** Reads a ZIP's central directory and inflates each requested/available entry. Throws on a non-ZIP or malformed file — never silently returns partial/wrong data. */
async function unzip(buf: Uint8Array): Promise<Record<string, Uint8Array>> {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  // EOCD sits at the end, optionally after a variable-length comment (max 65535 bytes) — scan backward.
  const scanFrom = Math.max(0, buf.length - 22 - 65557);
  for (let i = buf.length - 22; i >= scanFrom; i--) {
    if (u32(dv, i) === EOCD_SIG) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('XLSX_NOT_A_ZIP: End-of-central-directory record not found');

  const cdOffset = u32(dv, eocd + 16);
  const cdCount = u16(dv, eocd + 10);
  const entries: Record<string, ZipEntry> = {};
  let p = cdOffset;
  for (let i = 0; i < cdCount; i++) {
    if (u32(dv, p) !== CENTRAL_DIR_SIG) throw new Error('XLSX_BAD_CENTRAL_DIRECTORY at offset ' + p);
    const method = u16(dv, p + 10);
    const compSize = u32(dv, p + 20);
    const nameLen = u16(dv, p + 28);
    const extraLen = u16(dv, p + 30);
    const commentLen = u16(dv, p + 32);
    const localHeaderOffset = u32(dv, p + 42);
    const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nameLen));
    entries[name] = { method, compSize, localHeaderOffset };
    p += 46 + nameLen + extraLen + commentLen;
  }

  const files: Record<string, Uint8Array> = {};
  for (const name in entries) {
    const e = entries[name];
    const lp = e.localHeaderOffset;
    if (u32(dv, lp) !== LOCAL_HEADER_SIG) throw new Error('XLSX_BAD_LOCAL_HEADER for ' + name);
    const lNameLen = u16(dv, lp + 26);
    const lExtraLen = u16(dv, lp + 28);
    const dataStart = lp + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(dataStart, dataStart + e.compSize);
    if (e.method === 0) files[name] = raw;
    else if (e.method === 8) files[name] = await inflateRaw(raw);
    else throw new Error('XLSX_UNSUPPORTED_COMPRESSION method=' + e.method + ' for ' + name);
  }
  return files;
}

/** Ported verbatim (behavior) from `_f2lab/xlsx.js`'s `dec()`. */
function decodeXmlEntities(s: string): string {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, d) => String.fromCharCode(+d))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, d) => String.fromCharCode(parseInt(d, 16)))
    .replace(/&amp;/g, '&');
}

/** OOXML prefixes are aliases, not part of the element name (ClosedXML uses x:).
 * Normalize only element QNames bound to the known spreadsheet/package namespaces;
 * text, formulas and attribute values remain unchanged. */
function spreadsheetXml(xml: string): string {
  const prefixes = new Set<string>();
  const namespaces = new Set([
    'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
    'http://purl.oclc.org/ooxml/spreadsheetml/main',
    'http://schemas.openxmlformats.org/package/2006/relationships',
  ]);
  for (const m of xml.matchAll(/\bxmlns:([\w.-]+)\s*=\s*(["'])(.*?)\2/g))
    if (namespaces.has(m[3])) prefixes.add(m[1]);
  return xml.replace(/<(\/?)([\w.-]+):([\w.-]+)(?=[\s/>])/g,
    (tag, close: string, prefix: string, local: string) => prefixes.has(prefix) ? `<${close}${local}` : tag);
}

function xmlAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const m of tag.matchAll(/([\w:.-]+)\s*=\s*(["'])(.*?)\2/g)) attrs[m[1]] = decodeXmlEntities(m[3]);
  return attrs;
}

const USTKI: Record<string, string> = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
/**
 * Bir katak ichida turli shrift bilan yozilgan bo'laklar. Ko'r-ko'rona ulansa son buziladi: «120» + izoh raqami ¹ → 1201, o'chirib chizilgan
 * «100» yonidagi «120» → 100120. Shuning uchun sondan keyingi ustki raqam ustki belgi bo'lib qoladi («м²» dagi 2 esa harfdan keyin — o'zgarmaydi),
 * qisman o'chirilgan matnning o'chirilgan bo'lagi olinmaydi (`chizilgan` bilan belgilanadi).
 */
function boyitilganMatn(xml: string): { matn: string; chizilgan: boolean } {
  // Fonetik izoh (<rPh>) ko'rinadigan matn emas, lekin oldingi xulq saqlanadi: u ham oddiy bo'lak.
  const bolak = [...xml.matchAll(/<r>([\s\S]*?)<\/r>|<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => {
    const uslub = m[1] == null ? '' : /<rPr>([\s\S]*?)<\/rPr>/.exec(m[1])?.[1] ?? '';
    return { matn: decodeXmlEntities(m[1] == null ? m[2] : [...m[1].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(x => x[1]).join('')), ustki: /<vertAlign\b[^>]*val="superscript"/.test(uslub), chiziq: /<strike(?:\s*\/>|\s+val="(?:1|true)")/.test(uslub) };
  });
  const chizilgan = bolak.some(b => b.chiziq && b.matn.trim()), qolgan = bolak.filter(b => !b.chiziq);
  return { chizilgan, matn: (chizilgan && qolgan.some(b => b.matn.trim()) ? qolgan : bolak).reduce((a, b) => a + (b.ustki && /\d\s*$/.test(a) ? b.matn.replace(/\d/g, d => USTKI[d]) : b.matn), '') };
}

function parseSharedStrings(xml: string | undefined): Array<{ matn: string; chizilgan: boolean }> {
  return xml ? [...xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map(m => boyitilganMatn(m[1])) : [];
}

function colIdx(ref: string): number {
  let c = 0;
  for (const ch of ref) { if (ch >= 'A' && ch <= 'Z') c = c * 26 + (ch.charCodeAt(0) - 64); else break; }
  return c - 1;
}

/** ECMA-376 §18.8.30: yozilmaydigan ichki formatlardan ma'nosi sonni o'zgartiradiganlari (foiz, sana, vaqt). */
const ICHKI_FORMAT: Record<number, string> = { 9: '0%', 10: '0.00%', 14: 'dd.mm.yyyy', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm', 19: 'h:mm:ss', 20: 'h:mm', 21: 'h:mm:ss', 22: 'dd.mm.yyyy h:mm', 45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mm:ss' };
type Uslub = { format?: string; chizilgan?: boolean };
/** `<c s="N">` → son formati va ustidan chizilganmi. */
function parseFormats(xml: string | undefined): Uslub[] {
  if (!xml) return [];
  const shrift = [...(/<fonts\b[^>]*>([\s\S]*?)<\/fonts>/.exec(xml)?.[1] ?? '').matchAll(/<font\b[^>]*?(?:\/>|>([\s\S]*?)<\/font>)/g)].map(m => /<strike(?:\s*\/>|\s+val="(?:1|true)")/.test(m[1] ?? ''));
  const maxsus = new Map([...xml.matchAll(/<numFmt\b[^>]*>/g)].map(m => { const a = xmlAttributes(m[0]); return [Number(a.numFmtId), a.formatCode ?? ''] as const; }));
  const xfs = /<cellXfs\b[^>]*>[\s\S]*?<\/cellXfs>/.exec(xml)?.[0] ?? '';
  return [...xfs.matchAll(/<xf\b[^>]*>/g)].map(m => { const a = xmlAttributes(m[0]), n = Number(a.numFmtId ?? 0), f = maxsus.get(n) ?? ICHKI_FORMAT[n]; return { ...(f && f !== 'General' ? { format: f } : {}), ...(shrift[Number(a.fontId ?? 0)] ? { chizilgan: true } : {}) }; });
}

function parseSheetXml(xml: string, sharedStrings: ReadonlyArray<{ matn: string; chizilgan: boolean }>, formats: Uslub[] = []): Pick<XlsxSheet, 'sonFormati' | 'chizilgan' | 'rows' | 'merges' | 'formulalar' | 'outline' | 'numericText' | 'yashirinQatorlar' | 'yashirinUstunlar'> {
  const rows: SheetGrid = [];
  const formulalar: NonNullable<XlsxSheet['formulalar']> = [];
  const outline: NonNullable<XlsxSheet['outline']> = [];
  const numericText: NonNullable<XlsxSheet['numericText']> = [];
  const sonFormati: NonNullable<XlsxSheet['sonFormati']> = [];
  const chizilgan: string[] = [];
  const yq: number[] = [], yu: number[] = [];
  for (const m of (/<cols>[\s\S]*?<\/cols>/.exec(xml)?.[0] ?? '').matchAll(/<col\b[^>]*>/g)) {
    const a = xmlAttributes(m[0]);
    // Varaq oxirigacha cho'zilgan yashirin oraliq (bo'sh ustunlar) cheklanadi.
    if (/^(?:1|true)$/.test(a.hidden ?? '')) for (let c = Number(a.min); c <= Math.min(Number(a.max), Number(a.min) + 255); c++) yu.push(c - 1);
  }
  for (const rm of xml.matchAll(/<row[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
    const rIdx = +rm[1] - 1;
    const level = rm[0].slice(0, rm[0].indexOf('>')).match(/outlineLevel="(\d+)"/);
    if (level) outline[rIdx] = Number(level[1]);
    if (/\shidden="(?:1|true)"/.test(rm[0].slice(0, rm[0].indexOf('>')))) yq.push(rIdx);
    const arr: CellValue[] = [];
    for (const cm of rm[2].matchAll(/<c\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cm[1];
      const body = cm[2] || '';
      const refM = attrs.match(/r="([A-Z]+)\d+"/);
      if (!refM) continue;
      const t = (attrs.match(/t="(\w+)"/) || [])[1] || '';
      const cIdx = colIdx(refM[1]);
      const fm = body.match(/<f(?:\s[^>]*)?>([\s\S]*?)<\/f>/);
      if (fm) (formulalar[rIdx] ??= [])[cIdx] = decodeXmlEntities(fm[1]);
      else if (/<f(?:\s[^>]*)?\s*\/>/.test(body)) (formulalar[rIdx] ??= [])[cIdx] = '#SHARED_FORMULA_UNRESOLVED!';
      let v: CellValue = '';
      // <v> atributli bo'lishi mumkin: formula katagining keshlangan matni <v xml:space="preserve">…</v> (t="str").
      const vm = body.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/);
      if (vm) v = decodeXmlEntities(vm[1]);
      else { const im = /<is>([\s\S]*?)<\/is>/.exec(body), b = im && boyitilganMatn(im[1]); if (b) { v = b.matn; if (b.chizilgan) chizilgan.push(`${rIdx}:${cIdx}`); } }
      if (vm && (t === '' || t === 'n')) (numericText[rIdx] ??= [])[cIdx] = decodeXmlEntities(vm[1]);
      const uslub = formats[Number(/\ss="(\d+)"/.exec(` ${attrs}`)?.[1] ?? 0)], fmt = vm && (t === '' || t === 'n') ? uslub?.format : undefined;
      if (uslub?.chizilgan && vm) chizilgan.push(`${rIdx}:${cIdx}`);
      if (fmt) (sonFormati[rIdx] ??= [])[cIdx] = fmt;
      if (t === 's') { const b = sharedStrings[Number(v)]; v = b?.matn ?? ''; if (b?.chizilgan && !uslub?.chizilgan) chizilgan.push(`${rIdx}:${cIdx}`); }
      // Mantiqiy katak (TRUE/FALSE) son emas: 1 yoki 0 bo'lib hajm yoki pulga aylanmaydi.
      else if (t === 'b') v = v === '' ? '' : v === '1' ? 'TRUE' : 'FALSE';
      else if (t !== 'str' && t !== 'inlineStr' && v !== '' && !isNaN(Number(v))) v = Number(v);
      arr[colIdx(refM[1])] = v;
    }
    /* XMLda faqat A va F katagi yozilgan bo'lsa, JavaScript massivi A…F
       oralig'ida "teshik"lar bilan chiqadi. Bu tashqi hujjat formati
       xususiyati, biznes ma'lumoti emas. Ularni bir marta shu parser
       chegarasida aniq `null`ga aylantiramiz: keyingi LRV/RES/F2 detektori,
       renderer va eksportchi hech qachon `undefined` katak bilan ishlamaydi. */
    rows[rIdx] = Array.from({ length: arr.length }, (_, col) => arr[col] ?? null);
  }
  for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];

  const merges: XlsxSheet['merges'] = [];
  for (const m of xml.matchAll(/<mergeCell ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g)) {
    merges.push({ r1: +m[2] - 1, c1: colIdx(m[1]), r2: +m[4] - 1, c2: colIdx(m[3]) });
  }
  return { rows, merges, formulalar, outline, numericText, ...(sonFormati.length ? { sonFormati } : {}), ...(chizilgan.length ? { chizilgan } : {}), ...(yq.length ? { yashirinQatorlar: yq } : {}), ...(yu.length ? { yashirinUstunlar: yu } : {}) };
}

function parseWorkbookSheetList(xml: string, relsXml: string | undefined): Array<{ name: string; target: string; hidden: boolean }> {
  const relMap: Record<string, string> = {};
  if (relsXml) {
    for (const m of relsXml.matchAll(/<Relationship\b(?:[^>"']|"[^"]*"|'[^']*')*>/g)) {
      const a = xmlAttributes(m[0]);
      if (a.Id && a.Target && a.TargetMode !== 'External') relMap[a.Id] = a.Target;
    }
  }
  const relationPrefixes = new Set(['r']);
  for (const m of xml.matchAll(/\bxmlns:([\w.-]+)\s*=\s*(["'])(.*?)\2/g))
    if (m[3] === 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
      || m[3] === 'http://purl.oclc.org/ooxml/officeDocument/relationships') relationPrefixes.add(m[1]);
  const out: Array<{ name: string; target: string; hidden: boolean }> = [];
  for (const m of xml.matchAll(/<sheet\b(?:[^>"']|"[^"]*"|'[^']*')*>/g)) {
    const a = xmlAttributes(m[0]);
    const id = [...relationPrefixes].map(p => a[`${p}:id`]).find(Boolean);
    const target = (id && relMap[id] || '').replace(/^\/?xl\//, '');
    if (!a.name || !target) throw new Error('XLSX_SHEET_TARGET_MISSING: worksheet relationship is absent or external');
    out.push({ name: a.name, target, hidden: a.state === 'hidden' || a.state === 'veryHidden' });
  }
  return out;
}

function hasMeaningfulCells(rows: SheetGrid): boolean {
  return rows.some((row) => row.some((cell) => cell != null && String(cell).trim() !== ''));
}

/** Reads an .xlsx (or .xlsm) file's every non-hidden-by-name sheet into `{name, rows, merges}`. Hidden-sheet filtering (as GAS's `apiF2Varaqlar` does) is the CALLER's job — this returns everything found in the workbook. */
export async function readXlsx(bytes: ArrayBuffer | Uint8Array): Promise<XlsxWorkbook> {
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (isLegacyOle2(buf)) return readLegacyXls(buf);
  let files: Record<string, Uint8Array>;
  try {
    files = await unzip(buf);
  } catch (error) {
    const looksLikeZip = buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
    if (!looksLikeZip) throw error;
    // Web unzipper browser/Worker uchun asosiy yo‘l. Lekin Node test muhiti,
    // eski Chromium yoki ayrim Excel eksportlari Blob.stream/DEFLATE
    // imkoniyatini bermasligi mumkin. Bunday holatda importni “Cannot read …”
    // bilan sindirmay, mavjud SheetJS fallback orqali ayni jadvalni o‘qiymiz.
    // Noto‘g‘ri fayl bo‘lsa fallback ham yiqiladi va asl parser xatosi qaytadi.
    try {
      return await readWithSheetJs(buf);
    } catch {
      throw error;
    }
  }
  const dec = new TextDecoder('utf-8');

  const xmlPart = (path: string) => files[path] ? spreadsheetXml(dec.decode(files[path])) : undefined;
  const workbookXml = xmlPart('xl/workbook.xml');
  if (!workbookXml) throw new Error('XLSX_NO_WORKBOOK: xl/workbook.xml missing — not a valid .xlsx');
  const relsXml = xmlPart('xl/_rels/workbook.xml.rels');
  const sharedStrings = parseSharedStrings(xmlPart('xl/sharedStrings.xml'));

  const formats = parseFormats(xmlPart('xl/styles.xml'));
  const sheetList = parseWorkbookSheetList(workbookXml, relsXml);
  if (!sheetList.length) throw new Error('XLSX_NO_SHEETS: workbook contains no readable worksheets');
  const sheets: XlsxSheet[] = sheetList.map(({ name, target, hidden }) => {
    const path = 'xl/' + target;
    const xml = xmlPart(path);
    if (!xml) throw new Error('XLSX_SHEET_XML_MISSING: ' + path);
    const parsed = parseSheetXml(xml, sharedStrings, formats);
    const rels = xmlPart(path.replace(/([^/]+)$/, '_rels/$1.rels'));
    const izohYoli = rels ? [...rels.matchAll(/<Relationship\b[^>]*>/g)].map(m => xmlAttributes(m[0])).find(a => /\/comments$/.test(a.Type ?? ''))?.Target : undefined;
    const izohXml = izohYoli ? xmlPart(izohYoli.startsWith('/') ? izohYoli.slice(1) : `xl/${izohYoli.replace(/^(?:\.\.\/)+/, '')}`) : undefined;
    const izohli = izohXml ? [...izohXml.matchAll(/<comment\b[^>]*\bref="([A-Z]+)(\d+)"/g)].map(m => `${Number(m[2]) - 1}:${colIdx(m[1])}`) : [];
    return { name, ...parsed, ...(izohli.length ? { izohli } : {}), ...(hidden ? { hidden } : {}) };
  });

  // Ayrim Excel/ABC/TN fayllarida varaq XML'i to'g'ri ochiladi, lekin
  // dependency-free regex o'quvchi ayrim hujayra shakllarini o'tkazib yuborib,
  // butun bir varaqni bo'sh deb qaytarishi mumkin. Bunday holatda foydalanuvchi
  // ko'rgan RES varag'i “topilmadi” bo'lib qolmasin: SheetJS bilan bir marta
  // to'liq fallback qilamiz. Haqiqatan bo'sh, faqat format saqlaydigan varaqlar
  // fallbackni majburlamaydi.
  const incompleteSheet = sheetList.some(({ target }, index) => {
    const xml = xmlPart('xl/' + target) ?? '';
    const hasCellMarkup = /<row\b[\s\S]*?<c\b/.test(xml);
    return hasCellMarkup && !hasMeaningfulCells(sheets[index]?.rows ?? []);
  });
  if (incompleteSheet) {
    try {
      return await readWithSheetJs(buf);
    } catch {
      // SheetJS optional bo'lib qoladi; dependency mavjud bo'lmagan Worker
      // buildlarida custom natijani yo'qotmaymiz.
    }
  }

  return { sheets, sheet: (name: string) => sheets.find((s) => s.name === name) ?? null };
}
