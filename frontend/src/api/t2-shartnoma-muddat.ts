/**
 * t2-shartnoma-muddat.ts — shartnoma bo'yicha ishning tugash sanasi (20270303182000). Shlyuz: /api/tomon (bo'lim shartnoma_muddat,
 * amal shartnoma_muddat_yoz). Sana avto-grafikdan taxmin qilinmaydi: null = kiritilmagan (noma'lum). Qolgan kunni server hisoblaydi.
 */
import { t } from '../i18n/til';
import { tomonOqi, tomonYoz, type TomonJavob } from './t2-tomon';

export type ShartnomaMuddati = { boshlanish: string | null; tugash: string | null; qolgan_kun: number | null; yoza_oladi: boolean };

const XATO: Record<string, string> = {
  ESKIRGAN: 'Muddatni shu orada boshqa odam o‘zgartirgan. Yangi sana yuklandi — tekshirib, qayta saqlang.',
  SANA_NOTOGRI: 'Tugash sanasi shartnoma sanasidan oldin bo‘lolmaydi.',
  ASOS_KERAK: 'Muddat nima asosida o‘zgarganini yozing (masalan, qo‘shimcha kelishuv raqami).',
  TOPILMADI: 'Shartnoma topilmadi.',
  FUNKSIYA_YOQ: 'Shartnoma muddati hali yoqilmagan.',
};
const matnli = (r: { ok: false; error: string; code?: string }) => ({ ...r, error: (r.code && XATO[r.code]) || r.error });

const sanami = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const sana = (v: unknown): string | null => (sanami(v) ? v : null);
const kun = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Chegara: `tugash` kaliti yo'q yoki sana emas bo'lsa null — «kiritilmagan» deb aytilmaydi. */
function oqi(n: Record<string, unknown> | null | undefined): Omit<ShartnomaMuddati, 'yoza_oladi'> | null {
  if (!n || typeof n !== 'object' || !('tugash' in n) || (n.tugash !== null && !sanami(n.tugash))) return null;
  return { boshlanish: sana(n.boshlanish), tugash: sana(n.tugash), qolgan_kun: kun(n.qolgan_kun) };
}

/** Ruxsat yo'q yoki funksiya hali yo'q — `code` bilan ok:false; ekran bu ikki holatda blokni chizmaydi. */
export async function shartnomaMuddatiOl(kompaniyaId: number, shartnomaId: number): Promise<TomonJavob<ShartnomaMuddati>> {
  const r = await tomonOqi<Record<string, unknown>>('shartnoma_muddat', kompaniyaId, { shartnoma_id: shartnomaId });
  if (!r.ok) return matnli(r);
  const m = oqi(r.natija);
  return m ? { ok: true, natija: { ...m, yoza_oladi: r.natija.yoza_oladi === true } } : { ok: false, error: 'Server javobi noto‘g‘ri' };
}

/** Natija null — saqlandi, lekin javobda sana yo'q (chaqiruvchi qayta o'qiydi). `eski` — ekranda ko'ringan sana (orada o'zgargan bo'lsa server ESKIRGAN beradi). `operationId` — bitta urinish uchun bitta. */
export async function shartnomaMuddatiYoz(kompaniyaId: number, p: { shartnomaId: number; eski: string | null; yangi: string | null; asos: string | null; operationId: string }): Promise<TomonJavob<Omit<ShartnomaMuddati, 'yoza_oladi'> | null>> {
  const r = await tomonYoz('shartnoma_muddat_yoz', kompaniyaId, { shartnoma_id: p.shartnomaId, eski: p.eski, yangi: p.yangi, asos: p.asos, operation_id: p.operationId });
  return r.ok ? { ok: true, natija: oqi(r.natija) } : matnli(r);
}

/** Server bergan qolgan kunning yagona matni (buyurtmachi va pudratchi ekranida bir xil). null — noma'lum. */
export function qolganKun(qolgan: number | null | undefined): { matn: string; holat: 'kechikkan' | 'bugun' | 'bor' } | null {
  if (qolgan == null) return null;
  if (qolgan < 0) return { matn: t('Muddatdan {n} kun o‘tgan', { n: -qolgan }), holat: 'kechikkan' };
  return qolgan === 0 ? { matn: t('Bugun tugaydi'), holat: 'bugun' } : { matn: t('{n} kun qoldi', { n: qolgan }), holat: 'bor' };
}
