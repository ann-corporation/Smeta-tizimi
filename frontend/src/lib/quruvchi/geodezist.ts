/**
 * quruvchi/geodezist.ts — geodezist ekrani modeli (20270303202000). Sof: javobni o'qish va asbob qiyoslash ogohi. Navbat qoidasi SHU YERDA EMAS —
 * `geodezistNavbati` (sifat.ts), «Geodezist» tabi bilan bitta; material qatorlarini ajratish — `ishQamrovi`, qoralama — `haqiqiyAkt`. Pul yo'q.
 */
import { haqiqiyAkt } from '../aosr-hayot';
import { ishQamrovi } from '../aosr-resurs';
import { YAQIN_KUN } from '../hse/hisob';
import { kun10, kunFarqi } from './umumiy';
import { ijroRoyxatOqi, type IjroRoyxat, type NavbatAosr, type NavbatQamrov } from './sifat';

export type GeodezistAsbob = { nom: string; raqam: string; tekshiruv: string; amal: string };
export type GeodezistMalumot = {
  obyektlar: Array<{ id: number; nom: string }>;
  /** null — bir nechta (yoki hech bir) obyekt: tanlash kerak. */
  obyekt: null | {
    id: number; men: string | null; ijro: IjroRoyxat; qamrov: NavbatQamrov[]; aosrlar: NavbatAosr[]; aosrBog: Map<number, number[]>; aosrNom: Map<number, string>;
    imzochilar: Array<{ rol: string; fio: string | null }>; asboblar: GeodezistAsbob[]; bekorlar: Array<{ id: number; tur: string; nom: string; sana: string | null; sabab: string | null }>;
  };
};
const rec = (x: unknown): Record<string, unknown> | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const royxat = (x: unknown): Record<string, unknown>[] | null => (Array.isArray(x) ? x.map(rec).filter((v): v is Record<string, unknown> => !!v) : null);
const id = (x: unknown): number | null => (typeof x === 'number' && Number.isSafeInteger(x) && x > 0 ? x : null);
const sm = (x: unknown): string | null => (typeof x === 'string' && x.trim() !== '' ? x.trim() : null);

/** `t2_aosr_ijro_geodezist_v1` javobi. Kutilmagan shakl — null (ekran «o'qilmadi» deydi, bo'sh navbat ko'rsatmaydi). */
export function geodezistOqi(j: unknown): GeodezistMalumot | null {
  const r = rec(j); const ob = royxat(r?.obyektlar);
  if (!r || r.ok !== true || !ob) return null;
  const obyektlar = ob.map((o) => ({ id: id(o.id), nom: sm(o.nom) })).filter((o): o is { id: number; nom: string } => o.id != null && o.nom != null);
  const oid = id(r.obyekt_id);
  if (oid == null) return { obyektlar, obyekt: null };
  const ijro = ijroRoyxatOqi(r.ijro); const ishlar = royxat(r.ishlar); const aosr = royxat(r.aosrlar); const bog = royxat(r.bog);
  if (!ijro || !ishlar || !aosr || !bog) return null;
  const xom = ishlar.map((x) => ({ qator_id: id(x.qator_id) ?? 0, kod: sm(x.kod), nom: sm(x.nom), kat: sm(x.kat), tur: sm(x.tur), yashirin: x.yashirin === true, fakt_hajm: Number(x.fakt_hajm) })).filter((x) => x.qator_id > 0);
  const aosrBog = new Map<number, number[]>();
  for (const b of bog) { const a = id(b.aosr_id), q = id(b.qator_id); if (a && q) aosrBog.set(a, [...(aosrBog.get(a) ?? []), q]); }
  const aosrlar: NavbatAosr[] = []; const aosrNom = new Map<number, string>();
  for (const a of aosr) {
    const aid = id(a.id); const holat = sm(a.holat); if (!aid || !holat) continue;
    aosrlar.push({ id: aid, raqam: sm(a.raqam), holat, sana: kun10(sm(a.sana)), qoralama: !haqiqiyAkt(a as unknown as Parameters<typeof haqiqiyAkt>[0]) });
    const n = sm(a.ish_nomi); if (n) aosrNom.set(aid, n);
  }
  return {
    obyektlar,
    obyekt: {
      id: oid, men: sm(r.men), ijro: { sxemalar: ijro.sxemalar, geodez: ijro.geodez }, qamrov: ishQamrovi(xom, xom.map((x) => ({ id: x.qator_id, tur: x.tur }))), aosrlar, aosrBog, aosrNom,
      imzochilar: (royxat(r.imzochilar) ?? []).map((i) => ({ rol: String(i.rol ?? ''), fio: sm(i.fio) })),
      asboblar: (royxat(r.asboblar) ?? []).map((a) => ({ nom: sm(a.nom) ?? '', raqam: sm(a.raqam) ?? '', tekshiruv: kun10(sm(a.tekshiruv_sana)) ?? '', amal: kun10(sm(a.amal_gacha)) ?? '' })).filter((a) => a.nom),
      bekorlar: (royxat(r.bekorlar) ?? []).map((b) => ({ id: id(b.id) ?? 0, tur: String(b.tur ?? ''), nom: sm(b.nom) ?? '—', sana: kun10(sm(b.sana)), sabab: sm(b.sabab) })).filter((b) => b.id > 0),
    },
  };
}

/** Qiyoslash (поверка) muddati: o'tgan yoki YAQIN_KUN ichida tugaydigan asboblar, eng shoshilinchi birinchi. Sanasi noma'lum — ogoh ham yo'q. */
export function asbobOgohlari(asboblar: readonly GeodezistAsbob[], bugun: string): Array<{ asbob: GeodezistAsbob; kun: number }> {
  return asboblar.filter((a) => a.amal).map((a) => ({ asbob: a, kun: kunFarqi(bugun, a.amal) })).filter((x) => x.kun <= YAQIN_KUN).sort((a, b) => a.kun - b.kun);
}
