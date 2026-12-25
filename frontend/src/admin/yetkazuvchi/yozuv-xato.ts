/**
 * Yetkazuvchi yozuvlari (taklif, so'rov, narx manbasi): server javobi -> odam tilidagi sabab.
 * Kodlar manbai — server tekshiruvi (`t2_qiymat_tekshiruvi_v1`); kod `code` maydonida yoki xato matni ichida keladi.
 */
import { t } from '../../i18n/til';

export type YozuvJavobi = { ok?: boolean; error?: string; sabab?: string; code?: string; maydon?: string; qator?: number } | null | undefined;
export type YozuvXato = { matn: string; maydon: 'narx' | 'miqdor' | null; /** server qator raqami (1 dan) */ qator: number | null };

const KODLAR: Record<string, { maydon: YozuvXato['maydon']; matn: () => string }> = {
  NARX_NOTOGRI: { maydon: 'narx', matn: () => t('Narx noto‘g‘ri: manfiy yoki juda katta narx qabul qilinmaydi.') },
  QATOR_NARX: { maydon: 'narx', matn: () => t('Qator narxi 0 dan katta bo‘lishi kerak.') },
  QATOR_MIQDOR: { maydon: 'miqdor', matn: () => t('Qator miqdori 0 dan katta bo‘lishi kerak.') },
  YETKAZISH_NARX: { maydon: null, matn: () => t('Yetkazish narxi noto‘g‘ri.') },
  MIQDOR_NOTOGRI: { maydon: 'miqdor', matn: () => t('Miqdor noto‘g‘ri: 0 dan katta son kiriting.') },
};

export function yozuvXatosi(r: YozuvJavobi): YozuvXato {
  const server = String(r?.error || r?.sabab || '').trim();
  const kod = Object.keys(KODLAR).find((k) => r?.code === k || new RegExp(`\\b${k}\\b`).test(server));
  const qator = typeof r?.qator === 'number' && r.qator > 0 ? r.qator : null;
  if (kod) return { matn: KODLAR[kod].matn(), maydon: KODLAR[kod].maydon, qator };
  const sabab = server || r?.code || '';
  return { matn: sabab ? t('Saqlanmadi: {sabab}', { sabab }) : t('Saqlanmadi. Server sababini aytmadi.'), maydon: null, qator };
}

/** Narx/miqdor: chekli va 0 dan katta son; aks holda null. */
export function musbatSon(matn: string): number | null {
  const n = Number(matn.trim().replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
}
