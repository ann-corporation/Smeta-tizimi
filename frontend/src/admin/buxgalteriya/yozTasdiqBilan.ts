/**
 * Qo'lda yozuv / kassa orderi ogohlantirishlari (server: DUBLIKAT_OGOH, OYLIK_HISOBLANMAGAN — tasdiq bilan o'tadi).
 * Server hali bu kodlarni bermasa yoki kod notanish bo'lsa — natija o'zgarmay qaytadi (oddiy xato ko'rinishi).
 */
import { t } from '../../i18n/til';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { MANBA_NOM } from '../../lib/buxgalteriya/hisob';

type Javob = { ok: boolean; code?: string; hujjatlar?: unknown; hisoblangan_qoldiq?: unknown };

export function ogohMatni(r: Javob): { sarlavha: string; matn: string } | null {
  if (r.ok) return null;
  if (r.code === 'DUBLIKAT_OGOH') {
    const h = (Array.isArray(r.hujjatlar) ? r.hujjatlar : []) as Array<{ manba_tur?: string; manba_id?: number; hujjat?: string | null }>;
    const royxat = h.map((x) => `${MANBA_NOM[x.manba_tur ?? ''] ? t(MANBA_NOM[x.manba_tur ?? '']) : x.manba_tur ?? ''}: ${x.hujjat ?? `#${x.manba_id ?? '—'}`}`).join('; ');
    return { sarlavha: t('Bunday yozuv allaqachon bor'), matn: t('Shu sana va summada avtomatik yozuv bor: {royxat}. Bu boshqa operatsiya bo‘lsagina yozing.', { royxat: royxat || '—' }) };
  }
  if (r.code === 'OYLIK_HISOBLANMAGAN') {
    const q = typeof r.hisoblangan_qoldiq === 'number' ? r.hisoblangan_qoldiq.toLocaleString('ru-RU', { maximumFractionDigits: 2 }) : t('noma’lum');
    return { sarlavha: t('Ish haqi hali hisoblanmagan'), matn: t('Hisoblangan ish haqi qoldig‘i to‘lovdan kam ({qoldiq}). Bu avans bo‘lsagina yozing.', { qoldiq: q }) };
  }
  return null;
}

/** null — odam «baribir yozish»ni rad etdi (hech narsa yozilmagan). */
export async function yozTasdiqBilan<R extends Javob>(yoz: (tasdiq: boolean) => Promise<R>): Promise<R | null> {
  const r = await yoz(false);
  const o = ogohMatni(r);
  if (!o) return r;
  if (!(await tasdiqSora({ sarlavha: o.sarlavha, matn: o.matn, tasdiqMatni: t('Baribir yozish'), xavfli: true }))) return null;
  return yoz(true);
}
