/** Serverdagi tarjimon: sayt lug'ati (kalit = o'zbek lotin matn), global til holatiga tegmaydi. */
import type { Tarjima } from '../../src/lib/raqam-manba/tez-savol-yadro';
import { lugatniYukla, t as ozbekcha } from '../../src/i18n/til';
import { lugatHolat } from '../../src/i18n/lugat-holat';

/** So'rovchi tilidagi tarjimon (ru/en); boshqa til yoki lug'at yuklanmasa — o'zbekcha. */
export async function tarjimon(til: string | null | undefined): Promise<Tarjima> {
  if (til !== 'ru' && til !== 'en') return ozbekcha;
  try { await lugatniYukla(til); } catch { return ozbekcha; }
  const d = lugatHolat.lugat?.[til];
  return ((m, p) => {
    const s = d?.[m] ?? m;
    return p ? s.replace(/\{(\w+)\}/g, (x, k: string) => (k in p ? String(p[k]) : x)) : s;
  }) as Tarjima;
}
