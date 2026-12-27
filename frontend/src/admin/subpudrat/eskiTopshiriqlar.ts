/**
 * Doskada eski usulda («Qator bo'yicha topshirish») berilgan ishlar ham ko'rinadi — faqat o'qish.
 * Obyektlar aloqaning o'zimiz bergan `sub_ish` grantlaridan topiladi (topshirishda server yaratadi);
 * imzolangan kelishuvga kirgan qatorlar chiqarib tashlanadi (ular kelishuv satrida ko'rsatilgan).
 */
import { aloqalarOl, aloqaTafsilotOl } from '../../api/t2-tomon';
import { subBoshqaruvOl, type SubTopshiriq } from '../../api/t2-sub';
import { qamrovOl, type Qamrov } from './api';

export type EskiTopshiriq = SubTopshiriq & { obyekt_id: number; obyekt_nom: string };

/** null — o'qib bo'lmadi (bo'sh ro'yxat bilan adashtirilmaydi). */
export async function eskiTopshiriqlarOl(kid: number, qamrovlar: Qamrov[]): Promise<EskiTopshiriq[] | null> {
  const al = await aloqalarOl(kid);
  if (!al.ok) return null;
  const sublar = al.natija.filter((a) => a.qarshi_rol.toLowerCase() === 'subpudratchi' && a.berilgan_grant_soni > 0);
  if (!sublar.length) return [];
  const obyektlar = new Map<number, string>();
  for (const r of await Promise.all(sublar.map((a) => aloqaTafsilotOl(kid, a.id)))) {
    if (!r.ok) return null;
    for (const g of r.natija.berilgan ?? []) if (g.resurs === 'sub_ish' && g.obyekt_id != null) obyektlar.set(g.obyekt_id, g.doira_nom ?? String(g.obyekt_id));
  }
  const kelishuvda = new Set<string>();
  for (const q of qamrovlar.filter((x) => x.tomon === 'bp' && x.holat === 'imzolangan')) {
    const r = await qamrovOl(kid, q.id);
    if (!r.ok) return null;
    const v = r.natija.versiyalar.find((x) => x.raqam === r.natija.qamrov.versiya);
    for (const x of v?.qatorlar ?? []) kelishuvda.add(`${q.aloqa_id}:${x.qator_id}`);
  }
  const out: EskiTopshiriq[] = [];
  for (const [oid, nom] of obyektlar) {
    const r = await subBoshqaruvOl(kid, oid);
    if (!r.ok) return null;
    for (const x of r.natija.topshiriqlar) if (!kelishuvda.has(`${x.aloqa_id}:${x.qator_id}`)) out.push({ ...x, obyekt_id: oid, obyekt_nom: nom });
  }
  return out;
}
