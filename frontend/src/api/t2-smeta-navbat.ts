/**
 * SMETACHINING NAVBATI (/admin/bugun). Uch mavjud manba, takror hisob yo'q:
 *  - `t2_smeta_navbat_v1` (20270303210300) — narxsiz/asossiz qo'shimcha ish va zamena, chala versiya va yuklash, o'ziga berilgan topshiriq (pulsiz);
 *  - `/api/smeta-studio` royxat — studiyadagi qoralamalar;
 *  - obyektdagi narxsiz resurs soni va jami — `useT2ObyektlarRoyxati` (t2_obyekt_jami keshi), shu faylda emas.
 * Noma'lum qiymat `null` bo'lib qoladi, 0 emas.
 */
import { vaqtliOqish } from './vaqtli-fetch';

export type NavbatObyekt = { obyekt_id: number; obyekt_nom: string | null; narxsiz: number; asossiz: number };
export type NavbatVersiya = { id: number; obyekt_id: number; obyekt_nom: string | null; nom: string; holat: 'yuklanmoqda' | 'tayyor'; kutilmoqda: number; yangilandi: string };
export type NavbatYuklash = { tur: 'oddiy' | 'paket'; id: number; obyekt_id: number; obyekt_nom: string | null; qator_soni: number | null; yangilandi: string };
export type NavbatTopshiriq = { id: number; sarlavha: string; holat: string; muddat: string | null; kechikdi: boolean; obyekt_id: number | null; obyekt_nom: string | null };
export type SmetaNavbat = {
  sana: string;
  ozgarish: { narxsiz: number; asossiz: number; obyekt_soni: number; obyektlar: NavbatObyekt[] };
  versiya: { soni: number; royxat: NavbatVersiya[] };
  yuklash: { soni: number; royxat: NavbatYuklash[] };
  topshiriq: { soni: number; royxat: NavbatTopshiriq[] };
};
export type StudioQoralama = { draft_uid: string; nom: string; obyekt: string | null; ish_soni: number | null; yangilandi: string };
export type NavbatJavob<T> = { ok: true; natija: T } | { ok: false; yoqilmagan: boolean; error: string };

const xato = (error: string, yoqilmagan = false) => ({ ok: false as const, yoqilmagan, error });
const bolim = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object';
const soniBor = (x: unknown, kalit: string, royxat: string) => bolim(x) && typeof x[kalit] === 'number' && Array.isArray(x[royxat]);

/** Javob shakli chegarada tekshiriladi: chala javob «hech narsa kutmayapti» bo'lib ko'rinmasin. */
export function navbatJavobi(x: unknown): SmetaNavbat | null {
  if (!bolim(x) || x.ok !== true) return null;
  const toliq = soniBor(x.ozgarish, 'narxsiz', 'obyektlar') && soniBor(x.versiya, 'soni', 'royxat') && soniBor(x.yuklash, 'soni', 'royxat') && soniBor(x.topshiriq, 'soni', 'royxat');
  return toliq ? (x as unknown as SmetaNavbat) : null;
}

async function yubor(yol: string, tana: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  try {
    const r = await vaqtliOqish(yol, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tana) });
    const j: unknown = await r.json(); return bolim(j) ? j : null;
  } catch { return null; }
}

export async function smetaNavbatOl(kompaniyaId: number): Promise<NavbatJavob<SmetaNavbat>> {
  const j = await yubor('/api/sb', { soro: 'smeta_navbat_v1', kompaniya_id: kompaniyaId });
  if (!j) return xato('Aloqa yo‘q yoki server javob bermadi.');
  if (j.ok !== true) return xato('Navbat o‘qilmadi.', j.code === 'FUNKSIYA_YOQ');
  const n = navbatJavobi(j.natija);
  return n ? { ok: true, natija: n } : xato('Navbat o‘qilmadi.');
}

export async function studioQoralamalarOl(kompaniyaId: number): Promise<NavbatJavob<StudioQoralama[]>> {
  const j = await yubor('/api/smeta-studio', { amal: 'royxat', kompaniya_id: kompaniyaId });
  if (!j) return xato('Aloqa yo‘q yoki server javob bermadi.');
  return j.ok === true && Array.isArray(j.qoralamalar) ? { ok: true, natija: j.qoralamalar as StudioQoralama[] } : xato('Studiya qoralamalari o‘qilmadi.');
}
