/**
 * Shlyuz «shunday to'lov bor» desa (DUBLIKAT_OGOH) — qo'lda kiritishdagi AYNAN o'sha tasdiq; rozilik bo'lsa
 * o'sha operation_id bilan `takror_tasdiq` qo'shib qayta yuboriladi. Akt-sverka va AI yordamchi shu yerdan o'tadi.
 */
import { t } from '../i18n/til';
import { tasdiqSora } from '../umumiy/ui/tasdiq-yadro';

export async function takrorTasdiqBilan<R>(yubor: (tasdiq: boolean) => Promise<R>): Promise<R> {
  const r = await yubor(false);
  const x = r as { ok?: boolean; code?: string; dublikatlar?: unknown } | null;
  if (!x || x.ok || x.code !== 'DUBLIKAT_OGOH' || !Array.isArray(x.dublikatlar)) return r;
  const b = (x.dublikatlar[0] ?? {}) as { sana?: string | null; summa?: number | string | null; hujjat_raqam?: string | null };
  const hujjat = [b.sana ? b.sana.split('-').reverse().join('.') : '—', b.summa == null ? '—' : Number(b.summa).toLocaleString('ru-RU', { maximumFractionDigits: 2 }), b.hujjat_raqam].filter(Boolean).join(' · ');
  const ha = await tasdiqSora({ sarlavha: t('Bunday yozuv allaqachon bor'), matn: t('Shu shartnomada shunday to‘lov bor: {hujjat}. Ikkinchisi kerak bo‘lsagina saqlang.', { hujjat }), tasdiqMatni: t('Baribir saqlash'), xavfli: true });
  return ha ? yubor(true) : r;
}
