/**
 * Ikki revizyani solishtirish: sof mantiq (DB va UI dan mustaqil).
 *  - qaysi revizyalarni tanlash mumkin (bekor qilingani — server faylini bermaydi);
 *  - komplekt (obyekt + marka + bosqich) varaqlari ro'yxati shu ikki sanada qanday edi: yangi / o'zgargan / bekor / o'zgarishsiz.
 * Chizma ichidagi farq bu yerda aniqlanmaydi: uni odam ko'z bilan solishtiradi.
 */
import type { RevizyaKorinishi, ToplamKorinishi } from '../../api/t2-loyihachi';
import type { FarqTuri } from './reviziya-farq';
import { amaldami } from './chizma-ruxsat';

export const solishtiriladigan = (t: Pick<ToplamKorinishi, 'revizyalar'>): RevizyaKorinishi[] =>
  t.revizyalar.filter((r) => r.holat !== 'bekor').sort((a, b) => a.revizya - b.revizya);

/** Sukut juftlik: oxirgi ikkitasi; `yangiId` berilsa — o'sha va undan oldingisi. Ikkita bo'lmasa null. */
export function sukutJuftlik(t: Pick<ToplamKorinishi, 'revizyalar'>, yangiId?: number | null): { eski: number; yangi: number } | null {
  const r = solishtiriladigan(t);
  if (r.length < 2) return null;
  const i = Math.max(1, yangiId == null ? r.length - 1 : r.findIndex((x) => x.id === yangiId));
  return { eski: r[i - 1].id, yangi: r[i].id };
}

export type RoyxatQatori = { toplamId: number; varaq: string; nom: string | null; tur: FarqTuri; eskiRev: number | null; yangiRev: number | null };

/** Chiqarilgan vaqt. Buyurtmachi qaytargan yoki hali tasdiqlamagan revizya chiqarilgan EMAS (so'rov yuborilgan vaqt sana hisoblanmaydi) — null. */
export const chiqarilgan = (r: RevizyaKorinishi, egasi: boolean): string | null => (r.holat === 'ruxsat' && !amaldami(r, egasi) ? null : r.ruxsat_vaqti);
const vaqt = (r: RevizyaKorinishi, egasi: boolean) => { const v = chiqarilgan(r, egasi); return v ? Date.parse(v) : NaN; };

/** Varaqning `T` paytidagi eng yuqori revizyasi. `T` = Infinity (chiqarilmagani solishtirilmoqda) — chiqarilmaganlar ham hisobda. */
function payt(t: ToplamKorinishi, T: number): { rev: number | null; bekorBor: boolean } {
  let rev: number | null = null; let bekorBor = false;
  for (const r of t.revizyalar) {
    const v = vaqt(r, t.egasi);
    if (r.holat !== 'bekor' && !Number.isFinite(v)) { if (T !== Infinity) continue; } else if (v > T) continue;
    if (r.holat === 'bekor') { if (r.ruxsat_vaqti) bekorBor = true; continue; }
    if (rev == null || r.revizya > rev) rev = r.revizya;
  }
  return { rev, bekorBor };
}

/** Komplekt varaqlari farqi. Solishtirilayotgan varaqning o'zi tanlangan ikki revizya bilan olinadi. */
export function royxatFarqi(toplamlar: readonly ToplamKorinishi[], t: ToplamKorinishi, eski: RevizyaKorinishi, yangi: RevizyaKorinishi): RoyxatQatori[] {
  const chegara = (r: RevizyaKorinishi) => { const v = vaqt(r, t.egasi); return Number.isFinite(v) ? v : Infinity; };
  const T1 = chegara(eski), T2 = chegara(yangi);
  const komplekt = toplamlar.filter((x) => x.obyekt_id === t.obyekt_id && x.marka === t.marka && x.bosqich === t.bosqich && x.egasi === t.egasi && x.egasi_nom === t.egasi_nom);
  return komplekt.flatMap((x): RoyxatQatori[] => {
    const a = x.id === t.id ? { rev: eski.revizya, bekorBor: false } : payt(x, T1);
    const b = x.id === t.id ? { rev: yangi.revizya, bekorBor: false } : payt(x, T2);
    const tur: FarqTuri | null = b.rev == null ? (b.bekorBor && (a.rev != null || a.bekorBor) ? 'bekor' : null)
      : a.rev == null ? 'yangi' : a.rev === b.rev ? 'ozgarishsiz' : 'ozgargan';
    return tur ? [{ toplamId: x.id, varaq: x.varaq, nom: x.nom, tur, eskiRev: a.rev, yangiRev: b.rev }] : [];
  }).sort((p, q) => p.varaq.localeCompare(q.varaq, 'ru', { numeric: true }));
}
