/**
 * Smeta daraxti: ajratiladigan ishlar, razdel, avlodlar va «ajratilgan / qolgan» hisobi (sof funksiyalar).
 * Server qoidasi (20270301110000): faqat bl/mat/ob qator (ustida bl/mat/ob yo'q), hajmi > 0; qolgan = smeta − faol
 * topshiriqlar − javob kutayotgan takliflar.
 */
import { jami, kopN } from '../../lib/hisob-yadro';

export type Qd = { id: number; ota_id: number | null; tur: string | null; kod: string | null; nom: string | null; birlik: string | null; hajm: number | null; narx: number | null; summa: number | null; norma: number | null; kat: string | null; transport_usul: string | null; tartib: number | null };
/** `t2_daraxt` VIEW ustunlari (transport_usul unda yo'q — u `t2_qator`dan alohida qo'shiladi, daraxtOl.ts). Ro'yxat ustunlar.test.ts da SQL bilan solishtiriladi. */
export const DARAXT_USTUNLAR = 'id,ota_id,tur,kod,nom,birlik,hajm,narx,summa,norma,kat,tartib';
export const ISH_TURLARI = new Set(['bl', 'mat', 'ob']);

export type Daraxt = { qatorlar: Qd[]; id: Map<number, Qd>; bolalar: Map<number | null, Qd[]> };

export function daraxtQur(qatorlar: Qd[]): Daraxt {
  const id = new Map(qatorlar.map((q) => [q.id, q]));
  const bolalar = new Map<number | null, Qd[]>();
  for (const q of qatorlar) {
    const k = q.ota_id != null && id.has(q.ota_id) ? q.ota_id : null;
    const a = bolalar.get(k);
    if (a) a.push(q); else bolalar.set(k, [q]);
  }
  for (const a of bolalar.values()) a.sort((x, y) => (x.tartib ?? 0) - (y.tartib ?? 0) || x.id - y.id);
  return { qatorlar, id, bolalar };
}

export function avlodlar(d: Daraxt, id: number): Qd[] {
  const out: Qd[] = [];
  const stek = [...(d.bolalar.get(id) ?? [])].reverse();
  while (stek.length) { const q = stek.pop() as Qd; out.push(q); stek.push(...[...(d.bolalar.get(q.id) ?? [])].reverse()); }
  return out;
}

export const ajratiladimi = (d: Daraxt, q: Qd): boolean => {
  if (!ISH_TURLARI.has(q.tur ?? '') || !((q.hajm ?? 0) > 0)) return false;
  for (let o = q.ota_id != null ? d.id.get(q.ota_id) : undefined; o; o = o.ota_id != null ? d.id.get(o.ota_id) : undefined) if (ISH_TURLARI.has(o.tur ?? '')) return false;
  return true;
};

/** Razdel yoki qator ostidagi ajratiladigan ishlar (o'zi ham bo'lishi mumkin). */
export function ishlar(d: Daraxt, id: number): Qd[] {
  const q = d.id.get(id);
  return q ? [q, ...avlodlar(d, id)].filter((x) => ajratiladimi(d, x)) : [];
}

export function razdelNomi(d: Daraxt, q: Qd): string | null {
  for (let o = q.ota_id != null ? d.id.get(q.ota_id) : undefined; o; o = o.ota_id != null ? d.id.get(o.ota_id) : undefined) if (o.tur === 'rz') return o.nom;
  return null;
}

/** Ishning smeta puli barglari (resurslar); barg yo'q bo'lsa qatorning o'zi. */
export function barglar(d: Daraxt, q: Qd): Qd[] {
  const a = avlodlar(d, q.id);
  return a.length ? a.filter((x) => !d.bolalar.get(x.id)?.length) : [q];
}

/** Qator smeta summasi (to'g'ri xarajat). Narxsiz barg bo'lsa null (0 emas). */
export function smetaSummasi(d: Daraxt, q: Qd): number | null {
  const b = barglar(d, q);
  if (b.some((x) => x.summa == null && (x.hajm ?? 0) !== 0)) return null;
  return jami(b.map((x) => x.summa ?? 0));
}

export type Band = Map<number, number>;
/** qator_id → band hajm (faol topshiriqlar + javob kutayotgan takliflar). */
export function bandHajm(manbalar: ReadonlyArray<{ qator_id: number; hajm: number | null }>): Band {
  const m: Band = new Map();
  for (const x of manbalar) if (x.hajm != null) m.set(x.qator_id, jami([m.get(x.qator_id) ?? 0, x.hajm]));
  return m;
}
export const qolganHajm = (q: Qd, band: Band): number => Math.max(0, Number(((q.hajm ?? 0) - (band.get(q.id) ?? 0)).toFixed(6)));
/** Ajratilgan ulush 0..1 (hajm bo'yicha). */
export const bandUlush = (q: Qd, band: Band): number => ((q.hajm ?? 0) > 0 ? Math.min(1, (band.get(q.id) ?? 0) / (q.hajm as number)) : 0);
/** Razdel bo'yicha ajratilgan ulush: smeta puli bo'yicha o'rtacha (narxsiz ishlar hisobga kirmaydi). */
export function razdelUlushi(d: Daraxt, id: number, band: Band): number {
  let butun = 0, ajr = 0;
  for (const q of ishlar(d, id)) {
    const s = smetaSummasi(d, q);
    if (s == null || s <= 0) continue;
    butun = jami([butun, s]); ajr = jami([ajr, kopN(s, bandUlush(q, band), 2)]);
  }
  return butun > 0 ? Math.min(1, ajr / butun) : 0;
}

/** Tanlov: qator_id → beriladigan hajm matni ('' = qolgan hammasi). */
export type Tanlov = Map<number, string>;
export function tanlovHajmi(q: Qd, band: Band, matni: string): number | null {
  if (matni.trim() === '') return qolganHajm(q, band);
  const n = Number(matni.replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}
/** Tanlangan qatorda xato bormi (inline ko'rsatiladi). */
export function hajmXatosi(q: Qd, band: Band, matni: string): 'ortiq' | 'notogri' | null {
  const h = tanlovHajmi(q, band, matni);
  if (h == null || h <= 0) return 'notogri';
  return h > qolganHajm(q, band) + 0.000001 ? 'ortiq' : null;
}
