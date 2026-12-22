/**
 * Hujjat imzosi uchun manbalar (kompaniya profili, kontragentlar) — bir marta o'qiladi, o'zgarmaguncha xotiradan (egasi: «bir marta hisobla»).
 * Kontragent yoki profil o'zgarsa darhol tozalanadi; boshqa odam o'zgartirishi uchun 5 daqiqalik chegara. Xato natija saqlanmaydi.
 * Faqat brauzerda: server (Worker) moduli so'rovlar orasida umumiy, u yerda foydalanuvchi ma'lumoti xotirada qoldirilmaydi.
 */
import { onEntityChanged } from './entity-consistency';
import { kompaniyaProfilOl, type KompaniyaProfil } from './kompaniya-profil-yuklovchi';
import { sbKontragentlarOl, type Kontragent } from './t2-kontragent';

const MUDDAT_MS = 5 * 60_000;
type Yozuv = { vaqt: number; qiymat: Promise<unknown> };
const kesh = new Map<string, Yozuv>();
let tinglanyapti = false;

export function hujjatImzoManbaTozala(): void { kesh.clear(); }

function birMarta<T>(kalit: string, ol: () => Promise<T>): Promise<T> {
  if (typeof window === 'undefined') return ol();
  if (!tinglanyapti) { tinglanyapti = true; onEntityChanged((e) => { if (e.detail.type === 'kontragent') hujjatImzoManbaTozala(); }); }
  const bor = kesh.get(kalit);
  if (bor && Date.now() - bor.vaqt < MUDDAT_MS) return bor.qiymat as Promise<T>;
  const p = ol();
  kesh.set(kalit, { vaqt: Date.now(), qiymat: p });
  p.catch(() => { if (kesh.get(kalit)?.qiymat === p) kesh.delete(kalit); });
  return p;
}

export function imzoProfilOl(kompaniyaId: number): Promise<KompaniyaProfil | null> {
  return birMarta(`profil:${kompaniyaId}`, () => kompaniyaProfilOl(kompaniyaId)).catch(() => null);
}

export function imzoKontragentlarOl(kompaniyaId: number): Promise<Kontragent[] | null> {
  return birMarta(`kontragent:${kompaniyaId}`, async () => {
    const r = await sbKontragentlarOl(kompaniyaId);
    if (!r.ok) throw new Error(r.error || 'KONTRAGENT_OQILMADI');
    return r.qatorlar ?? [];
  }).catch(() => null);
}
