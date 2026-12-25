/** Shartnomaning qarshi tomoni: o'z kompaniyamiz hech qachon «kontragent» emas. Topilmasa null (taxmin yo'q). */
import type { BuxShartnoma } from '../../api/t2-bux-hisob';
import type { LiniyaShartnoma } from '../../api/t2-shartnoma-liniya';

const nomKalit = (s: string | null | undefined) => (s ?? '').toLowerCase().replace(/[«»"'“”‘’]/g, '').replace(/\s+/g, ' ').trim();
export const ozKompaniyami = (nom: string | null | undefined, oz: string | null | undefined) => !!nomKalit(oz) && nomKalit(nom) === nomKalit(oz);
const BUYURTMACHI = /(zakaz|buyurtma|заказ|mijoz|xaridor|покупат)/i;

export function shartnomaKontragenti(
  s: BuxShartnoma | undefined, liniya: LiniyaShartnoma | undefined, daftar: ReadonlyArray<{ id: number; nom: string }>, kid: number, oz: string | null,
): number | null {
  if (!s) return null;
  if (s.kontragent_id != null && !ozKompaniyami(s.kontragent, oz)) return s.kontragent_id;
  const tomonlar = (liniya?.tomonlar ?? []).filter((x) => x.tomon_kompaniya_id !== kid && !ozKompaniyami(x.nom, oz));
  const tartib = s.asosiy ? tomonlar.filter((x) => BUYURTMACHI.test(x.rol)) : tomonlar.filter((x) => !BUYURTMACHI.test(x.rol));
  if (tartib.length !== 1) return null;
  const x = tartib[0];
  return x.kontragent_id ?? daftar.find((k) => nomKalit(k.nom) === nomKalit(x.nom))?.id ?? null;
}
