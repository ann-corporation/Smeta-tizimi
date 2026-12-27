/**
 * Bazadagi bor ma'lumotdan bepul, aniq takliflar (model chaqirilmaydi, foiz o'ylab topilmaydi):
 * oxirgi kelishuv shartlari, to'lov muddati «oldingidek», smeta o'zgargani va smeta narxidan qimmat narx.
 */
import { kopN } from '../../lib/hisob-yadro';
import { qamrovOl, qamrovlarOl, type HkAkt, type Param, type Qator, type Usul } from './api';
import { bpTomoni } from './hisob';
import type { Daraxt } from './daraxt';

export type Oldingi = { usul: Usul; param: Param; qqs: number; obyektNom: string | null; kodlar: Set<string> };

/** Shu aloqa (kompaniya) bilan oxirgi imzolangan kelishuv shartlari va unga odatda beriladigan ish shifrlari. Yo'q bo'lsa null. */
export async function oldingiKelishuv(kid: number, aloqaId: number): Promise<Oldingi | null> {
  const r = await qamrovlarOl(kid);
  if (!r.ok) return null;
  const imzolangan = r.natija.filter((q) => q.tomon === 'bp' && q.aloqa_id === aloqaId && q.holat === 'imzolangan').sort((a, b) => b.id - a.id).slice(0, 5);
  const tafsilotlar = (await Promise.all(imzolangan.map(async (q) => ({ q, t: await qamrovOl(kid, q.id) })))).flatMap(({ q, t }) => {
    if (!t.ok) return [];
    const v = t.natija.versiyalar.find((x) => x.raqam === t.natija.qamrov.versiya);
    return v ? [{ q, v, usul: t.natija.qamrov.usul, qqs: t.natija.qamrov.qqs_foiz }] : [];
  });
  const oxirgi = tafsilotlar[0];
  if (!oxirgi) return null;
  const kodlar = new Set(tafsilotlar.flatMap((x) => x.v.qatorlar.flatMap((q) => (q.kod ? [q.kod] : []))));
  return { usul: oxirgi.usul, param: oxirgi.v.param, qqs: oxirgi.qqs, obyektNom: oxirgi.q.obyekt_nom, kodlar };
}

const KUN = 86_400_000;
const ms = (s: string | null): number => (s ? Date.parse(s.slice(0, 10) + 'T00:00:00Z') : NaN);

/** Muddati yo'q akt uchun: oldingi aktda oydan necha kun keyin qo'yilgan bo'lsa, shuncha. Tarix yo'q — null (o'ylab topilmaydi). */
export function muddatTaklifi(aktlar: ReadonlyArray<Pick<HkAkt, 'id' | 'oy' | 'muddat' | 'holat'>>, akt: Pick<HkAkt, 'id' | 'oy'>): string | null {
  const asos = [...aktlar].reverse().find((a) => a.id !== akt.id && a.holat === 'qabul' && Number.isFinite(ms(a.muddat)) && Number.isFinite(ms(a.oy)));
  if (!asos || !Number.isFinite(ms(akt.oy))) return null;
  return new Date(ms(akt.oy) + Math.round((ms(asos.muddat) - ms(asos.oy)) / KUN) * KUN).toISOString().slice(0, 10);
}

export type SmetaFarq = { qator_id: number; nom: string | null; kelishilgan: number; smeta: number | null };
/** Smeta kelishuvdan keyin o'zgargan qatorlar: hajm kamaygan (smeta = yangi hajm) yoki qator olib tashlangan (smeta = null). */
export function smetaFarqi(d: Daraxt, qatorlar: ReadonlyArray<Pick<Qator, 'qator_id' | 'nom' | 'hajm'>>): SmetaFarq[] {
  return qatorlar.flatMap((q): SmetaFarq[] => {
    if (q.hajm == null) return [];
    const s = d.id.get(q.qator_id);
    if (!s) return [{ qator_id: q.qator_id, nom: q.nom, kelishilgan: q.hajm, smeta: null }];
    return s.hajm != null && q.hajm > s.hajm + 0.000001 ? [{ qator_id: q.qator_id, nom: q.nom, kelishilgan: q.hajm, smeta: s.hajm }] : [];
  });
}

/** Smetadagi birlik puli (to'g'ri xarajat, ustamasiz). Noma'lum — null. */
export function smetaBirlikNarxi(d: Daraxt, qatorId: number): number | null {
  const q = d.id.get(qatorId);
  if (!q || !q.hajm) return null;
  const s = bpTomoni(d, { q, hajm: q.hajm, narx: null }).summa;
  return s == null ? null : kopN(s, 1 / q.hajm, 2);
}
