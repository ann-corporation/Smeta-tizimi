/**
 * Kompaniya daraxti (loyiha › shartnoma › obyekt › razdel) — bitta o'qish: POST /api/kesh { rpc: t2_kesh_iyerarxiya_v1 }.
 * Server javobi shu yerda tekshiriladi: ro'yxatlar massiv bo'lmasa — xato (bo'sh daraxt deb ko'rsatilmaydi).
 */
import { keshOl } from './t2-pul-va-zarar';
import { OgirXato } from '../lib/og-ir-rpc-navbat';

export type IyerarxiyaRazdel = { id: number; nom: string | null; ota_id: number | null };
export type IyerarxiyaXom = {
  loyihalar: { id: number; nom: string | null }[];
  shartnomalar: { id: number; nom: string | null; raqam: string | null; loyiha_id: number | null; asosiy?: boolean; turi?: string | null }[];
  obyektlar: { id: number; nom: string | null; loyiha_id: number | null; shartnoma_id: number | null }[];
  qoshimcha: { obyekt_id: number; shartnoma_id: number }[];
  razdellar: Record<string, IyerarxiyaRazdel[]>;
  /** false — qavat ruxsat bo'yicha berilmagan («bog'lanmagan» degani EMAS). */
  korinadi: { loyiha: boolean; shartnoma: boolean; razdel: boolean };
};

const obyektmi = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const idliRoyxat = (x: unknown, kalit: string): boolean => Array.isArray(x) && x.every((q) => obyektmi(q) && Number.isSafeInteger(q[kalit]));

export function iyerarxiyaTekshir(x: unknown): IyerarxiyaXom {
  const togri = obyektmi(x) && x.ok === true && idliRoyxat(x.loyihalar, 'id') && idliRoyxat(x.shartnomalar, 'id') && idliRoyxat(x.obyektlar, 'id')
    && idliRoyxat(x.qoshimcha, 'obyekt_id') && obyektmi(x.razdellar) && Object.values(x.razdellar).every((r) => idliRoyxat(r, 'id'))
    && obyektmi(x.korinadi) && ['loyiha', 'shartnoma', 'razdel'].every((k) => typeof (x.korinadi as Record<string, unknown>)[k] === 'boolean');
  if (!togri) throw new OgirXato('Server javobi kutilgan shaklda emas.', 'SHAKL');
  return x as unknown as IyerarxiyaXom;
}

export const iyerarxiyaXomOl = async (kompaniyaId: number): Promise<IyerarxiyaXom> => iyerarxiyaTekshir(await keshOl('t2_kesh_iyerarxiya_v1', kompaniyaId));
