/**
 * Qo'lda yozuv / kassa orderi ogohlantirishlari (server: DUBLIKAT_OGOH, OYLIK_HISOBLANMAGAN, BANK_MANFIY_OGOH, kassirga BUXGALTER_OGOH — tasdiq bilan o'tadi).
 * Server hali bu kodlarni bermasa yoki kod notanish bo'lsa — natija o'zgarmay qaytadi (oddiy xato ko'rinishi).
 */
import { t } from '../../i18n/til';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { MANBA_NOM } from '../../lib/buxgalteriya/hisob';
import { bankManfiyMatni, type PulJavob } from '../../lib/buxgalteriya/pul';

export type Javob = PulJavob & { ok: boolean; code?: string; hujjatlar?: unknown; hisoblangan_qoldiq?: unknown; bank_manfiy?: PulJavob; buxgalter_ogoh?: boolean };
export type Mavjud = { manba_tur?: string; manba_id?: number; hujjat?: string | null };

export const mavjudYozuvlar = (r: Javob): Mavjud[] => (r.code === 'DUBLIKAT_OGOH' && Array.isArray(r.hujjatlar) ? (r.hujjatlar as Mavjud[]) : []);

export function ogohMatni(r: Javob): { sarlavha: string; matn: string } | null {
  const o = asosiyMatn(r);
  // Kassirga buxgalterdagi ogohlantirishning o'zi aytilmaydi (summa va sabab yopiq), lekin so'roqsiz ham o'tmaydi.
  if (!r.ok && r.buxgalter_ogoh) {
    const matn = t('Bu order bo‘yicha buxgalterda ogohlantirish bor. Avval undan so‘rang, u rozi bo‘lsa saqlang.');
    return o ? { ...o, matn: `${o.matn} ${matn}` } : { sarlavha: t('Buxgalterdan so‘rang'), matn };
  }
  return o && r.bank_manfiy ? { ...o, matn: `${o.matn} ${bankManfiyMatni(r.bank_manfiy)}` } : o;
}

function asosiyMatn(r: Javob): { sarlavha: string; matn: string } | null {
  if (r.ok) return null;
  if (r.code === 'DUBLIKAT_OGOH') {
    const h = mavjudYozuvlar(r);
    if (h.length === 0) return { sarlavha: t('Bunday yozuv allaqachon bor'), matn: t('Shu sana va summada kassada boshqa yozuv bor. Avval buxgalterdan aniqlang; bu boshqa to‘lov bo‘lsagina yozing.') };
    const royxat = h.map((x) => `${MANBA_NOM[x.manba_tur ?? ''] ? t(MANBA_NOM[x.manba_tur ?? '']) : x.manba_tur ?? ''}: ${x.hujjat ?? `#${x.manba_id ?? '—'}`}`).join('; ') || '—';
    const qolda = h.length > 0 && h.every((x) => x.manba_tur === 'qolda' || x.manba_tur === 'kassa');
    return { sarlavha: t('Bunday yozuv allaqachon bor'), matn: qolda
      ? t('Aynan shunday yozuv (sana, hisoblar, summa, kontragent) bor: {royxat}. Ikkinchisi kerak bo‘lsagina saqlang.', { royxat })
      : t('Shu sana va summada avtomatik yozuv bor: {royxat}. Bu boshqa operatsiya bo‘lsagina yozing.', { royxat }) };
  }
  if (r.code === 'OYLIK_HISOBLANMAGAN') {
    const q = typeof r.hisoblangan_qoldiq === 'number' ? r.hisoblangan_qoldiq.toLocaleString('ru-RU', { maximumFractionDigits: 2 }) : t('noma’lum');
    return { sarlavha: t('Ish haqi hali hisoblanmagan'), matn: t('Hisoblangan ish haqi qoldig‘i to‘lovdan kam ({qoldiq}). Bu avans bo‘lsagina yozing.', { qoldiq: q }) };
  }
  if (r.code === 'BANK_MANFIY_OGOH') return { sarlavha: t('Bank qoldig‘i manfiyga tushadi'), matn: bankManfiyMatni(r) };
  return null;
}

/** null — odam «baribir saqlash»ni rad etdi (hech narsa yozilmagan). `ogohda` — so'rovdan oldin (mavjud yozuvlarga havola ko'rsatish uchun). */
export async function yozTasdiqBilan<R extends Javob>(yoz: (tasdiq: boolean) => Promise<R>, ogohda?: (r: R) => void): Promise<R | null> {
  const r = await yoz(false);
  const o = ogohMatni(r);
  if (!o) return r;
  ogohda?.(r);
  if (!(await tasdiqSora({ sarlavha: o.sarlavha, matn: o.matn, tasdiqMatni: t('Baribir saqlash'), xavfli: true }))) return null;
  return yoz(true);
}
