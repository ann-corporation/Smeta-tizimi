/**
 * Hujjat qatorini kompaniya materialiga va obyekt smetasi resursiga moslash — MAVJUD yadrolar ustida (yangi o'xshashlik formulasi YO'Q):
 * `lugatMosla` (ombor lug'ati: sinonim -> kalit tengligi -> o'xshashlik) va `resursKaliti` (smeta resurs kaliti).
 *
 * Qoidalar:
 *  - taxminiy moslik hech qachon o'zi saqlanmaydi: «bir nechta» holatda foydalanuvchi BIR bosish bilan tanlaydi;
 *  - birlik hech qachon jimgina aylantirilmaydi: birlik oilasi farq qilsa — alohida tasdiq («hujjat birligida yozish»);
 *  - tasdiqlangan moslik keyin lug'atga (`omborLugatTahrir qosh`) yoziladi — shu yetkazuvchi iborasi qayta so'ralmaydi.
 */
import { birlikLugat, lugatMosla, oyrenishYozuvi, type LugatSinonim, type Nomzod, type Variant } from '../ombor-moslash/lugat';
import { resursKaliti } from '../smeta-ai/resurs-kalit';
import type { OqilganQator } from './turlar';

export type Holat = 'mos' | 'bir_nechta' | 'yangi';
export type Tanlov = { nomi: string; birligi: string | null; yangi: boolean; /** foydalanuvchi o'zi bosdi (lug'atga o'rganiladi) */ bosildi: boolean };
export type SmetaMos = { nomi: string; birligi: string; smeta: number | null; qoldiq: number | null; aniq: boolean };
export type Moslik = { holat: Holat; variantlar: Variant[]; tanlangan: Variant | null; sinonimdan: boolean; smeta: SmetaMos | null };
export type SmetaMaterial = { nomi: string; birligi: string; smeta: number | null; qoldiq: number | null };

const bosh = (s: string | null | undefined) => String(s ?? '').trim();

/** Smeta resursi: avval resurs kaliti tengligi (aniq), keyin lug'at moslashi (faqat yakka-yu aniq bo'lsa). */
export function smetaMosla(nomi: string, birligi: string | null, smeta: readonly SmetaMaterial[]): SmetaMos | null {
  if (!smeta.length || !bosh(nomi)) return null;
  const q = resursKaliti({ nom: nomi, birlik: birligi }).kalit;
  const aniq = smeta.find((s) => resursKaliti({ nom: s.nomi, birlik: s.birligi }).kalit === q);
  if (aniq) return { ...aniq, aniq: true };
  const nomzod: Nomzod[] = smeta.map((s) => ({ nomi: s.nomi, birligi: s.birligi || null, manba: 'katalog', soni: 1, oxirgi_sana: null }));
  const r = lugatMosla({ nomi, birlik: birligi }, nomzod, []);
  if (r.holat !== 'avto' || !r.tanlangan) return null;
  const s = smeta.find((x) => x.nomi === r.tanlangan!.nomi);
  return s ? { ...s, aniq: false } : null;
}

export function qatorMosla(q: OqilganQator, kompaniyaNomzod: readonly Nomzod[], sinonimlar: readonly LugatSinonim[], smeta: readonly SmetaMaterial[]): Moslik {
  const smetaNomzod: Nomzod[] = smeta.map((s) => ({ nomi: s.nomi, birligi: s.birligi || null, manba: 'katalog', soni: 1, oxirgi_sana: null }));
  const r = lugatMosla({ nomi: q.nomi, birlik: q.birligi }, [...kompaniyaNomzod, ...smetaNomzod], sinonimlar, 'material');
  const holat: Holat = r.holat === 'avto' ? 'mos' : r.holat === 'tanlash' ? 'bir_nechta' : 'yangi';
  const nom = r.tanlangan?.nomi ?? q.nomi;
  return { holat, variantlar: r.variantlar, tanlangan: r.tanlangan, sinonimdan: r.sinonimdan, smeta: smetaMosla(nom, q.birligi, smeta) };
}

/** Boshlang'ich tanlov: faqat ANIQ moslik (avto) yoki yangi material oldindan belgilanadi; noaniq — bo'sh (bir bosish kerak). */
export function boshlangichTanlov(q: OqilganQator, m: Moslik): Tanlov | null {
  if (m.holat === 'mos' && m.tanlangan) return { nomi: m.tanlangan.nomi, birligi: m.tanlangan.birligi, yangi: false, bosildi: false };
  if (m.holat === 'yangi') return { nomi: q.nomi, birligi: null, yangi: true, bosildi: false };
  return null;
}

export const tanlovVariantdan = (v: Variant): Tanlov => ({ nomi: v.nomi, birligi: v.birligi, yangi: false, bosildi: true });
export const tanlovYangi = (q: OqilganQator): Tanlov => ({ nomi: q.nomi, birligi: null, yangi: true, bosildi: true });

/** Hujjat birligi tanlangan materialning birligidan boshqa oilami (m3 = м3 = куб bir oila; tn ≠ kg — aylantirilmaydi). */
export function birlikFarqi(q: OqilganQator, t: Tanlov | null): boolean {
  if (!t || t.yangi || !t.birligi || !bosh(q.birligi)) return false;
  return birlikLugat(t.birligi) !== birlikLugat(q.birligi!);
}

export type QatorHolati = 'tayyor' | 'tanlang' | 'birlik_tasdiq' | 'toldiring';
/** Saqlashga tayyormi? toldiring: miqdor/birlik yo'q (hujjatda o'qilmadi) — foydalanuvchi bir marta kiritadi. */
export function qatorHolati(q: OqilganQator, t: Tanlov | null, birlikRozi: boolean): QatorHolati {
  // Hujjatda birlik o'qilmagan bo'lsa omborning birligi «taxmin» qilib olinmaydi: foydalanuvchi bir marta kiritadi.
  if (q.miqdori == null || !(q.miqdori > 0) || !bosh(q.birligi)) return 'toldiring';
  if (!t) return 'tanlang';
  if (birlikFarqi(q, t) && !birlikRozi) return 'birlik_tasdiq';
  return 'tayyor';
}

/** Yozuvdagi birlik: bir oila bo'lsa omborning o'z yozilishi, farq bo'lsa (tasdiqdan keyin) hujjatniki — AYLANTIRISHSIZ. */
export function yozuvBirligi(q: OqilganQator, t: Tanlov): string {
  if (t.birligi && (!bosh(q.birligi) || birlikLugat(t.birligi) === birlikLugat(q.birligi!))) return t.birligi;
  return bosh(q.birligi) || t.birligi || '';
}

/** Tasdiqlangan moslikni lug'atga o'rganish yozuvi (foydalanuvchi o'zi bosgan, iborasi kanonikdan farq qiladigan holat). */
export function oyrenishKerak(q: OqilganQator, t: Tanlov | null) {
  if (!t || t.yangi || !t.bosildi) return null;
  return oyrenishYozuvi('material', q.nomi, t.nomi, yozuvBirligi(q, t) || null);
}
