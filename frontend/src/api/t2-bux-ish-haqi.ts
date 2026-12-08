/**
 * Buxgalteriya S11 — ish haqi hujjatlari (to'lov / avans / zachet / ushlanma) va oy holati.
 * O'qish: /api/sb `bux_ish_haqi_holat_v1`. Yozish: /api/sb-yoz `bux_ish_haqi_hujjat_yoz_v1` / `..._bekor_v1` (idempotent operation_id).
 * Summalar so'm, QQS ga aloqasi yo'q; sof/qoldiq null = noma'lum (0 emas); stavkalar kompaniya sozlamasida (null = kiritilmagan, T).
 */
import { vaqtliOqish } from './vaqtli-fetch';
import { yozAmali, type AktNatija } from './supabase';

export type IshHaqiTur = 'tolov' | 'avans' | 'zachet' | 'ushlanma';
export type IshHaqiTaqsim = { obyekt_id: number; ulush: number };
export type IshHaqiXodim = {
  kadr_id: number; ism: string | null; oylik_id: number | null; holat: 'qoralama' | 'tasdiqlangan' | null;
  hisoblangan: number | null; ndfl: number | null; inps: number | null; sof: number | null;
  bank: number | null; tolov: number | null; zachet: number | null; ushlanma: number | null; avans_oy: number | null; avans_qoldiq: number;
  qoldiq: number | null; taqsim: IshHaqiTaqsim[]; taqsimlanmagan: number;
};
export type IshHaqiHujjat = { id: number; kadr_id: number; tur: IshHaqiTur; sana: string; summa: number; dt: string; kt: string; izoh: string | null; holat: 'faol' | 'bekor' };
export type IshHaqiHolat = {
  ok: true; oy: string;
  sozlama: { ndfl_foiz: number | null; inps_foiz: number | null; ish_beruvchi_foiz: number | null; yetishmaydi: string[]; belgi: 'T' };
  qoidalar: Record<string, boolean>; xodimlar: IshHaqiXodim[]; hujjatlar: IshHaqiHujjat[];
  jami: { xodim: number; sof_nomalum: number; oylik_yoq: number; sof: number | null; qoldiq: number | null; ortiqcha: number };
};
type YozNatija = AktNatija & { code?: string; xabar?: string };

export async function buxIshHaqiHolatOl(kompaniyaId: number, oy: string): Promise<{ ok: true; natija: IshHaqiHolat } | { ok: false; error: string }> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'bux_ish_haqi_holat_v1', kompaniya_id: kompaniyaId, dan: oy }) });
    const j = await r.json() as { ok: boolean; natija?: IshHaqiHolat; error?: string };
    if (!j.ok || !j.natija) return { ok: false, error: j.error || 'Ish haqi holatini o‘qib bo‘lmadi.' };
    return { ok: true, natija: j.natija };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}

export const buxIshHaqiHujjatYoz = (p: { kompaniyaId: number; tur: IshHaqiTur; kadrId: number; oy: string; sana: string; summa: number; hisob?: string | null; izoh?: string | null; operationId: string }):
  Promise<YozNatija & { id?: number; qoldiq?: number | null; avans_qoldiq?: number }> =>
  yozAmali({ amal: 'bux_ish_haqi_hujjat_yoz_v1', kompaniya_id: p.kompaniyaId, tur: p.tur, kadr_id: p.kadrId, oy: p.oy, sana: p.sana, summa: p.summa, hisob: p.hisob ?? null, izoh: p.izoh ?? null, operation_id: p.operationId });
export const buxIshHaqiHujjatBekor = (kompaniyaId: number, hujjatId: number, operationId: string): Promise<YozNatija> =>
  yozAmali({ amal: 'bux_ish_haqi_hujjat_bekor_v1', kompaniya_id: kompaniyaId, hujjat_id: hujjatId, operation_id: operationId });
export const buxIshHaqiTaqsimSaqla = (p: { kompaniyaId: number; kadrId: number; qatorlar: IshHaqiTaqsim[]; operationId: string }): Promise<YozNatija> =>
  yozAmali({ amal: 'bux_taqsim_saqla_v1', kompaniya_id: p.kompaniyaId, kadr_id: p.kadrId, qatorlar: p.qatorlar, operation_id: p.operationId });

const KOD_XABAR: Array<[RegExp, string]> = [
  [/SOF_NOMALUM/, 'Sof ish haqi noma‘lum: NDFL/INPS stavkasi kiritilmagan. Avval «Kadrlar → sozlama»da stavkani kiriting.'],
  [/ORTIQCHA_SUMMA/, 'Summa to‘lanmagan qoldiqdan ko‘p.'],
  [/AVANS_YETMAYDI/, 'Zachet summasi xodimning avans qoldig‘idan ko‘p.'],
  [/AVANS_ZACHETDA/, 'Bu avans zachetda ishlatilgan: avval zachetni bekor qiling.'],
  [/OYLIK_TASDIQLANMAGAN/, 'Bu oy uchun oylik tasdiqlanmagan.'],
  [/QOIDA_OCHIRILGAN/, 'Bu amal uchun provodka qoidasida hisob kiritilmagan («Qoidalar» bo‘limida buxgalter kiritadi).'],
  [/DAVR_YOPIQ/, 'Bu oy yopilgan: avval davrni qayta oching.'],
  [/KADR_YOQ/, 'Xodim topilmadi.'],
  [/ALLAQACHON_BEKOR/, 'Hujjat allaqachon bekor qilingan.'],
  [/HISOB_NOTOGRI/, 'Hisob noto‘g‘ri: pul hisobi kassa (50xx) yoki bank (51xx) bo‘lishi kerak.'],
  [/HUJJAT_MAYDON/, 'Hujjat maydonlari noto‘g‘ri (oy, sana, summa).'],
];
export function ishHaqiXato(r: { error?: string; xabar?: string; code?: string } | null | undefined): string {
  const m = `${r?.code ?? ''} ${r?.error ?? ''} ${r?.xabar ?? ''}`;
  if (/PERMISSION_DENIED|insufficient_privilege/i.test(m)) return 'Bu amal uchun buxgalteriya ruxsati kerak.';
  for (const [re, x] of KOD_XABAR) if (re.test(m)) return x;
  return r?.xabar || r?.error || 'Amal bajarilmadi.';
}
