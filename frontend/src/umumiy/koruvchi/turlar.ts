/**
 * Ko'ruvchi: fayl turini aniqlash. Fayllar foydalanuvchi yuklagan, ishonchsiz: tur avval baytlar imzosidan, keyin nom/MIME dan olinadi.
 * Yangi format = shu yerda bitta qator + bitta renderer (Koruvchi.tsx RENDERERLAR).
 */
export type KoruvFayl = {
  /** MAVJUD yuklab olish endpointi (ruxsat serverda tekshiriladi). */
  url: string;
  nom: string;
  /** Fayl versiyasi kaliti: berilsa baytlar va tahlil natijasi sessiya xotirasida saqlanadi. */
  kalit?: string | null;
  mime?: string | null;
  bayt?: number | null;
  /** Sarlavha ostidagi belgi (masalan ishga ruxsat: kim, sana). */
  belgi?: string | null;
  /** Tizim yasagan jadval: «Qog'oz ko'rinishi» (bo'lim va jamilar) ham taklif qilinadi. */
  tizim?: boolean;
};

export type Format = 'pdf' | 'rasm' | 'jadval' | 'word' | 'yoq';
export type Aniqlangan = { format: Format; /** Brauzerga beriladigan MIME (faylning o'zidagi emas). */ mime: string; sabab?: 'eski_word' };

const MB = 1024 * 1024;
export const CHEGARA: Record<Exclude<Format, 'yoq'>, number> = { pdf: 150 * MB, rasm: 60 * MB, jadval: 30 * MB, word: 30 * MB };
export const ENG_KATTA = 150 * MB;

export const kengaytma = (nom: string): string => /\.([a-z0-9]{1,5})\s*$/i.exec(nom)?.[1].toLowerCase() ?? '';

const RASM_EXT: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp',
  svg: 'image/svg+xml', heic: 'image/heic', heif: 'image/heif', avif: 'image/avif',
};
const JADVAL_EXT = new Set(['xlsx', 'xlsm', 'xlsb', 'xls', 'csv', 'tsv']);
const WORD_EXT = new Set(['docx', 'docm']);

const boshi = (b: Uint8Array, ...x: number[]) => x.every((v, i) => b[i] === v);

function imzo(b: Uint8Array): Aniqlangan | null {
  // %PDF fayl boshidagi bir necha baytdan keyin ham kelishi mumkin.
  for (let i = 0; i < Math.min(b.length - 4, 1024); i++) {
    if (b[i] === 0x25 && b[i + 1] === 0x50 && b[i + 2] === 0x44 && b[i + 3] === 0x46) { if (i === 0 || b[0] <= 0x20 || b[0] === 0xef) return { format: 'pdf', mime: 'application/pdf' }; break; }
  }
  if (boshi(b, 0x89, 0x50, 0x4e, 0x47)) return { format: 'rasm', mime: 'image/png' };
  if (boshi(b, 0xff, 0xd8, 0xff)) return { format: 'rasm', mime: 'image/jpeg' };
  if (boshi(b, 0x47, 0x49, 0x46, 0x38)) return { format: 'rasm', mime: 'image/gif' };
  if (boshi(b, 0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return { format: 'rasm', mime: 'image/webp' };
  return null;
}

export function formatAniqla(nom: string, mime?: string | null, bayt?: Uint8Array): Aniqlangan {
  const k = kengaytma(nom);
  const m = (mime ?? '').split(';')[0].trim().toLowerCase();
  if (bayt) { const i = imzo(bayt); if (i) return i; }
  if (k === 'doc' || (!k && m === 'application/msword')) return { format: 'yoq', mime: 'application/octet-stream', sabab: 'eski_word' };
  if (WORD_EXT.has(k) || m.includes('wordprocessingml')) return { format: 'word', mime: m };
  if (JADVAL_EXT.has(k) || m.includes('spreadsheetml') || m === 'application/vnd.ms-excel' || m === 'text/csv') {
    return { format: 'jadval', mime: k === 'csv' || m === 'text/csv' ? 'text/csv' : k === 'tsv' ? 'text/tab-separated-values' : m };
  }
  if (RASM_EXT[k]) return { format: 'rasm', mime: RASM_EXT[k] };
  if (k === 'pdf' || m === 'application/pdf') return { format: 'pdf', mime: 'application/pdf' };
  if (!k && m.startsWith('image/')) return { format: 'rasm', mime: m };
  return { format: 'yoq', mime: 'application/octet-stream' };
}

/** Nomdan ko'rinib turibdi-ki ichida ochilmaydi (zip, dwg, video ...) — havola avvalgidek yuklab oladi. */
export const ichidaOchiladimi = (nom: string, mime?: string | null): boolean => {
  const k = kengaytma(nom);
  return !k || formatAniqla(nom, mime).format !== 'yoq' || k === 'doc';
};

export function hajmMatni(b: number | null | undefined): string {
  if (b == null) return '—';
  if (b < 1024) return `${b} B`;
  if (b < 1024 ** 2) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1024 ** 2).toFixed(1)} MB`;
}
