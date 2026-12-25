/**
 * Eski `/admin/...` manzil -> yangi ko'rinish (`/q/...`). Sof funksiyalar: kirgan foydalanuvchi uchun yangi ko'rinish yagona,
 * lekin eski xatcho'p, bildirishnoma, QR, Telegram va ilova havolalari ishlashda davom etadi (qidiruv va #hash saqlanadi).
 * Taxalluslar App.tsx dagi eski yo'naltirishlar bilan bir xil; reestrdagi `eskiYollar` ham shu yerda.
 */
import { SAHIFALAR } from '../lib/reestr/sahifa';

type Taxallus = { yol: string; qosh?: Record<string, string> };

const qator = (yol: string, ...eskilar: string[]): [string, Taxallus][] => eskilar.map((e) => [e, { yol }]);

/** `/admin/<kalit>` -> `/admin/<yol>` (kalit va yol `/admin/` siz). */
export const TAXALLUSLAR: ReadonlyMap<string, Taxallus> = new Map<string, Taxallus>([
  ...SAHIFALAR.flatMap((s) => (s.eskiYollar ?? []).map((e): [string, Taxallus] => [e.replace(/^\/admin\//, ''), { yol: s.yol.replace(/^\/admin\//, '') }])),
  ['aloqalar', { yol: 'kontragentlar', qosh: { tab: 'aloqa' } }],
  ['participants', { yol: 'kontragentlar', qosh: { tab: 'ishtirokchi' } }],
  ['yuk-chaqirish', { yol: 'yuk-birjasi', qosh: { chaqirish: '1' } }],
  ...qator('kontragentlar', 'crm', 'test/crm', 'test/kontragent'),
  ...qator('documents', 'hujjat-maydoni', 'hujjatlar'),
  ...qator('sozlamalar', 'tizim-sozlama', 'fayl-boglash', 'test/sozlama'),
  ...qator('f2', 'f2-eski', 'test/f2native'),
  ...qator('shartnoma-liniya', 'shartnomalar', 'shartnoma', 'test/shartnomalar'),
  ...qator('moliya', 'fakturalar', 'test/moliya'),
  ...qator('logistika', 'sklad', 'taminot', 'test/sklad', 'test/logistika', 'test/zayavka'),
  ...qator('holat', 'ierarxiya'),
  ...qator('system-control', 'monitoring', 'supabase', 'tezlik'),
  ...qator('hr', 'texnika', 'sifat', 'kadrlar'),
  ...qator('smeta-studio', 'shaxsiy-smeta', 'kalkulyator'),
  ...qator('loyiha', 'test', 'test/portfel', 'test/loyiha'),
  ...qator('kompaniya', 'test/xodimlar'),
  ...qator('korzinka', 'test/korzinka'),
  ...qator('mindmap', 'test/xarita'),
  ...qator('obyektlar', 'test/obyektlar'),
  ...qator('erp', 'test/erp'),
  ...qator('aosr', 'test/aosr'),
]);

/** Taxallus bo'lsa asl `/admin/` ichki yo'li va qidiruvi; aks holda null. `rest` — `/admin/` (yoki `/q/a/`) dan keyingi qism. */
export function taxallusYoli(rest: string, search = ''): { rest: string; search: string } | null {
  const t = TAXALLUSLAR.get(rest.replace(/\/+$/, ''));
  if (!t) return null;
  if (!t.qosh) return { rest: t.yol, search };
  const q = new URLSearchParams(search);
  for (const [k, v] of Object.entries(t.qosh)) q.set(k, v);
  return { rest: t.yol, search: `?${q.toString()}` };
}

/** `/admin...` manzilining yangi ko'rinishdagi o'rni. */
export function yangiManzil(pathname: string, search = '', hash = ''): string {
  const rest = pathname.replace(/^\/admin\/?/, '').replace(/\/+$/, '');
  if (!rest) return `/q${search}${hash}`;
  if (rest === 'suhbatlar') return `/q/suhbat${search}${hash}`;
  const t = taxallusYoli(rest, search);
  return `/q/a/${t?.rest ?? rest}${t?.search ?? search}${hash}`;
}
