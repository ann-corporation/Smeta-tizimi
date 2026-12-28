/**
 * Saqlashdan OLDINGI tekshiruvlar va ochiq qarzdan taklif (toza TS, hech narsa yozmaydi, hisob-kod tanlamaydi).
 * Mos kelish aniq: kontragent, summa va shartnoma bo'yicha; bir nechta nomzod bo'lsa odam tanlaydi. Noma'lum — null (0 emas).
 */
import { yaxlit2 } from '../hisob-yadro';
import type { BuxDavr, BuxKontragent, BuxShartnoma, BuxTolov } from '../../api/t2-bux-hisob';

type DavrQisqa = readonly Pick<BuxDavr, 'oy' | 'holat'>[] | null | undefined;

/** Shu sana yopilgan oyga tushadimi (davr ro'yxati `bux_holat_v1` dan). */
export function davrYopiqMi(davrlar: DavrQisqa, sana: string | null | undefined): boolean {
  if (!sana || !/^\d{4}-\d{2}/.test(sana)) return false;
  const oy = sana.slice(0, 7);
  return (davrlar ?? []).some((d) => d.holat === 'yopiq' && d.oy.slice(0, 7) === oy);
}

export type Taraf = { id: number; nom: string; qarz: number | null };

/**
 * «Kimdan / Kimga» ro'yxati: shartnomalardagi va daftardagi kontragentlar. `qarz` — faqat tanlangan qarshi hisob (yoki kirimda 4010,
 * chiqimda 6010) bo'yicha ochiq qoldiq: kirimda «ular bizga qarz», chiqimda «biz ularga qarz». Aks holda null.
 */
export function kassaTaraflari(shartnomalar: readonly BuxShartnoma[], qoldiqlar: BuxKontragent['qatorlar'] | null | undefined, tur: 'kirim' | 'chiqim', qarshi: string): Taraf[] {
  const hisob = qarshi || (tur === 'kirim' ? '4010' : '6010');
  const nomlar = new Map<number, string>();
  for (const s of shartnomalar) if (s.kontragent_id != null) nomlar.set(s.kontragent_id, s.kontragent ?? `#${s.kontragent_id}`);
  const qarz = new Map<number, number>();
  for (const q of qoldiqlar ?? []) {
    if (q.kontragent_id == null) continue;
    if (!nomlar.has(q.kontragent_id)) nomlar.set(q.kontragent_id, q.kontragent ?? `#${q.kontragent_id}`);
    if (q.kod !== hisob) continue;
    const v = yaxlit2(tur === 'kirim' ? q.yopilish : -q.yopilish);
    if (v > 0) qarz.set(q.kontragent_id, v);
  }
  return [...nomlar].map(([id, nom]) => ({ id, nom, qarz: qarz.get(id) ?? null }))
    .sort((a, b) => Number(b.qarz != null) - Number(a.qarz != null) || a.nom.localeCompare(b.nom));
}

/** Kiritilgan summa ochiq qarzga tiyinigacha teng kontragentlar (bir nechta bo'lsa odam tanlaydi). */
export function summagaMos(taraflar: readonly Taraf[], summa: number | null): Taraf[] {
  if (summa == null || !(summa > 0)) return [];
  const s = yaxlit2(summa);
  return taraflar.filter((x) => x.qarz === s);
}

export type BankOgoh = 'davr_yopiq' | 'stir_mos_emas' | 'takror_mumkin';

/** Ko'chirma qatori yozilishidan oldingi ogohlantirishlar. */
export function bankQatorOgoh(
  q: { sana: string | null; summa: number | null; inn: string | null },
  shartnoma: BuxShartnoma | null, tolovlar: readonly BuxTolov[], davrlar: DavrQisqa,
): BankOgoh[] {
  const out: BankOgoh[] = [];
  if (davrYopiqMi(davrlar, q.sana)) out.push('davr_yopiq');
  if (!shartnoma) return out;
  const stir = shartnoma.inn?.replace(/\D/g, '') || null;
  if (q.inn && stir && q.inn !== stir) out.push('stir_mos_emas');
  if (q.sana && q.summa != null && tolovlar.some((t) => t.shartnoma_id === shartnoma.id && t.sana === q.sana && t.summa === q.summa)) out.push('takror_mumkin');
  return out;
}
