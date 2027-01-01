/** Xodimga pul berish yoki qaytarib olish orderi: ortiqcha qaytim va takror order alohida so'raladi. null — odam rad etdi. «Kassa» va «Xodimdagi naqd pul» bir yo'ldan yozadi. */
import { t } from '../../i18n/til';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { hisobdorYoz } from '../../api/t2-bux-hisobdor';
import { pulSon } from '../../lib/buxgalteriya/pul';
import type { HisobdorJavob } from '../../lib/buxgalteriya/hisobdor';
import { yozTasdiqBilan, type Javob } from './yozTasdiqBilan';

export type HisobdorOrderForma = { tur: 'kirim' | 'chiqim'; sana: string; summa: number; kadrId: number; asos: string | null };
export async function hisobdorOrderYoz(kid: number, f: HisobdorOrderForma, op: string, ogohda?: (r: HisobdorJavob & Javob) => void): Promise<(HisobdorJavob & Javob) | null> {
  let qaytim = false;
  const yubor = (tasdiq: boolean) => hisobdorYoz(kid, { amal: 'order', tur: f.tur, sana: f.sana, summa: String(f.summa), kadr_id: f.kadrId, asos: f.asos, ...(tasdiq ? { tasdiq: true } : {}), ...(qaytim ? { qaytim_tasdiq: true } : {}) }, op) as Promise<HisobdorJavob & Javob>;
  const birinchi = await yubor(false);
  if (birinchi.code === 'QAYTIM_KOP') {
    if (!(await tasdiqSora({ sarlavha: t('Qaytim qo‘lidagidan ko‘p'), matn: t('Xodimda {q} bor, qaytarilayotgani esa {s}. To‘g‘ri bo‘lsagina saqlang.', { q: pulSon(birinchi.qoldiq ?? 0), s: pulSon(f.summa) }), tasdiqMatni: t('Baribir saqlash'), xavfli: true }))) return null;
    qaytim = true;
    return yozTasdiqBilan(yubor, ogohda);
  }
  let boshi: (HisobdorJavob & Javob) | null = birinchi;
  return yozTasdiqBilan((tasdiq) => { const r = boshi; boshi = null; return !tasdiq && r ? Promise.resolve(r) : yubor(tasdiq); }, ogohda);
}
