/**
 * Yuk tashish (Logistika P1, 20261216400000) — /api/yuk-tashish uchun SOF funksiyalar (Pages turlarisiz).
 * Actor DOIM sessiyadan. Tanadan faqat oq ro'yxatdagi amal va maydonlar o'tadi; RPC lar o'zi ruxsat/tenant/qoidani tekshiradi.
 * Haydovchi/yakka foydalanuvchi amallari kompaniya a'zoligini TALAB QILMAYDI (profil — t2_yb_tashuvchi, kompaniyasiz).
 * Yuk egasi amallari kompaniya_id talab qiladi (a'zolik va procurement.* RPC ichida).
 */
import { sanaYaroqli } from '../../src/lib/yuk-tashish/sana-tekshir';

type So = Record<string, unknown>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const operationIdYaroqli = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);
const id = (v: unknown) => (v != null && v !== '' && Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : null);

/** Amal turlari: o'qish (actor, bolim, filtr) | yozish (actor, op, data) | joy (actor, data) | ega o'qish/yozish (kompaniya) */
type Tur = 'tashuvchi_ol' | 'yozish' | 'filtr' | 'joy' | 'ega_kuzat' | 'ega_yozish' | 'faqat_actor' | 'iz' | 'ega_ids' | 'ega_oqish';
export type AmalRoyxat = Readonly<Record<string, { rpc: string; tur: Tur; bolim?: string; kalit: readonly string[] }>>;
const TARIF_KALIT = ['versiya', 'min_reys', 'yaxlit_qadam', 'min_yuklanish_foiz', 'qaytish_km_narx', 'yuklash_narx', 'kutish_soat_narx',
  'm3_sochma', 'm3_beton', 'm3_qoplangan', 'm3_metall', 'm3_gisht', 'm3_uzun', 'm3_uskuna', 'm3_boshqa'] as const;
export const AMALLAR: AmalRoyxat = {
  profil: { rpc: 't2_yb_tashuvchi_ol_v1', tur: 'tashuvchi_ol', bolim: 'profil', kalit: [] },
  reys: { rpc: 't2_yb_p2_reys_v1', tur: 'faqat_actor', kalit: [] },
  yaqin: { rpc: 't2_yb_p1_yaqin_v1', tur: 'filtr', kalit: ['lat', 'lng', 'radius_km', 'limit'] },
  saqla: { rpc: 't2_yb_tashuvchi_saqla_v1', tur: 'yozish', kalit: ['ism', 'telefon', 'davlat_raqami', 'turi', 'yuk_t', 'yuk_m3', 'kompaniya_id'] },
  holat: { rpc: 't2_yb_p1_holat_v1', tur: 'yozish', kalit: ['onlayn', 'lat', 'lng', 'tashuvchi_id'] },
  qabul: { rpc: 't2_yb_p2_qabul_v1', tur: 'yozish', kalit: ['yuk_id', 'harakat', 'narx_qqs_siz', 'mashina_id', 'izoh', 'tashuvchi_id'] },
  qadam: { rpc: 't2_yb_p2_qadam_v1', tur: 'yozish', kalit: ['bron_id', 'qadam', 'qabul_nom', 'kod', 'imzo_r2_kalit', 'tashuvchi_id'] },
  dalil: { rpc: 't2_yb_p2_dalil_v1', tur: 'yozish', kalit: ['bron_id', 'tur', 'r2_kalit', 'sha256', 'tashuvchi_id'] },
  bekor: { rpc: 't2_yb_bron_bekor_v1', tur: 'yozish', kalit: ['bron_id', 'sabab', 'tashuvchi_id'] },
  baho: { rpc: 't2_yb_tashuvchi_baho_v1', tur: 'yozish', kalit: ['bron_id', 'ball', 'izoh', 'tashuvchi_id'] },
  nizo: { rpc: 't2_yb_tashuvchi_nizo_v1', tur: 'yozish', kalit: ['bron_id', 'sabab', 'tashuvchi_id'] },
  joy: { rpc: 't2_yb_p2_joy_v1', tur: 'joy', kalit: ['bron_id', 'lat', 'lng', 'aniqlik_m', 'tashuvchi_id'] },
  haydovchi_qosh: { rpc: 't2_yb_p2_haydovchi_qosh_v1', tur: 'yozish', kalit: ['login', 'tashuvchi_id'] },
  // Akkauntsiz haydovchi (kartochka) birja reysida va tashuvchining «menga qarz» ro'yxati (20270303130000).
  karta_tayinla: { rpc: 't2_yb_karta_tayinla_v1', tur: 'yozish', kalit: ['bron_id', 'haydovchi_karta_id', 'mashina_id', 'tashuvchi_id'] },
  karta_qadam: { rpc: 't2_yb_karta_qadam_v1', tur: 'yozish', kalit: ['bron_id', 'qadam', 'qabul_nom', 'kod', 'imzo_r2_kalit', 'tashuvchi_id'] },
  karta_reyslar: { rpc: 't2_yb_karta_reys_ol_v1', tur: 'joy', kalit: ['tashuvchi_id'] },
  karta_haydovchi: { rpc: 't2_yb_karta_haydovchi_ol_v1', tur: 'iz', kalit: ['bron_id'] },
  haqim: { rpc: 't2_yb_haqim_v1', tur: 'joy', kalit: ['tashuvchi_id'] },
  tayinla: { rpc: 't2_yb_p2_tayinla_v1', tur: 'yozish', kalit: ['bron_id', 'haydovchi_id', 'mashina_id', 'tashuvchi_id'] },
  park: { rpc: 't2_yb_p2_park_ol_v1', tur: 'joy', kalit: ['tashuvchi_id'] },
  // Tashuvchining o'z reysi (20270228110000): login-siz haydovchi, keyin akkauntga bog'lash, o'z qoralama yukiga mashina/haydovchi/mijoz.
  haydovchi_karta: { rpc: 't2_yb_haydovchi_karta_qosh_v1', tur: 'yozish', kalit: ['ism', 'telefon', 'tashuvchi_id'] },
  haydovchi_bogla: { rpc: 't2_yb_haydovchi_bogla_v1', tur: 'yozish', kalit: ['haydovchi_karta_id', 'login', 'tashuvchi_id'] },
  oz_reys: { rpc: 't2_yb_oz_reys_saqla_v1', tur: 'yozish', kalit: ['yuk_id', 'mashina_id', 'haydovchi_karta_id', 'mijoz_ism', 'mijoz_telefon', 'tashuvchi_id'] },
  oz_park: { rpc: 't2_yb_oz_park_v1', tur: 'joy', kalit: ['tashuvchi_id'] },
  // Hozir bo'sh mashina va haydovchilar (20270302190000).
  bosh: { rpc: 't2_yb_bosh_v1', tur: 'joy', kalit: ['tashuvchi_id'] },
  // Park qaydi (haydovchi guvohnomasi, biriktirilgan mashina, hujjat muddati) va reys qaydi (ortilgan og'irlik, tushirishga kelish) — 20270302100000.
  park_qayd: { rpc: 't2_yb_park_qayd_ol_v1', tur: 'joy', kalit: ['tashuvchi_id'] },
  park_haydovchi: { rpc: 't2_yb_park_haydovchi_v1', tur: 'yozish', kalit: ['haydovchi_karta_id', 'mashina_id', 'dam', 'guvohnoma_raqam', 'guvohnoma_muddat', 'tashuvchi_id'] },
  park_hujjat: { rpc: 't2_yb_park_mashina_hujjat_v1', tur: 'yozish', kalit: ['mashina_id', 'turi', 'muddat', 'tashuvchi_id'] },
  reys_qayd: { rpc: 't2_yb_reys_qayd_v1', tur: 'yozish', kalit: ['bron_id', 'yuklangan_t', 'yuklangan_m3', 'tushirishga_keldi', 'tashuvchi_id'] },
  reys_qayd_ol: { rpc: 't2_yb_reys_qayd_ol_v1', tur: 'iz', kalit: ['bron_id'] },
  iz_arxivla: { rpc: 't2_yb_p2_iz_ol_v1', tur: 'iz', kalit: ['bron_id'] },
  buyurtma_yuklar: { rpc: 't2_yb_p2_buyurtma_yuklar_v1', tur: 'ega_ids', kalit: [] },
  ega_kuzat: { rpc: 't2_yb_p2_ega_kuzat_v1', tur: 'ega_kuzat', kalit: ['yuk_id'] },
  yuk_qosh: { rpc: 't2_yb_p1_yuk_qosh_v1', tur: 'ega_yozish', kalit: ['yuk_id', 'narx_rejim', 'mashina_sinf', 'zayavka_id', 'buyurtma_id'] },
  /* Reys bitimi va hujjatlari (20270212013400). Rol (yuk egasi / tashuvchi / haydovchi) RPC ichida bron bo'yicha aniqlanadi. */
  lenta: { rpc: 't2_yb_tashuvchi_ol_v1', tur: 'tashuvchi_ol', bolim: 'lenta', kalit: [] },
  hujjat_ol: { rpc: 't2_yb_hujjat_ol_v1', tur: 'iz', kalit: ['bron_id'] },
  hujjat_saqla: { rpc: 't2_yb_hujjat_saqla_v1', tur: 'yozish', kalit: ['tur', 'bron_id', 'sxema', 'yuk_jonatuvchi_nom', 'yuk_oluvchi_nom', 'ishonchnoma_kerak',
    'mashina_id', 'marka', 'tirkama_raqami', 'foydalanuvchi_id', 'guvohnoma_raqam', 'guvohnoma_toifa', 'guvohnoma_sana'] },
  bitim_bogla: { rpc: 't2_yb_bitim_bogla_v1', tur: 'yozish', kalit: ['bron_id'] },
  sverka: { rpc: 't2_yb_sverka_v1', tur: 'joy', kalit: ['kompaniya_id', 'tashuvchi_id', 'qarshi_kompaniya_id', 'dan', 'gacha'] },
  // Yuk-taksi 2-bosqich (20270212013300): navbat (bitta haydovchiga taklif, muddat bilan) va obyekt/yetkazuvchi nuqtalari
  menga_taklif: { rpc: 't2_yb_p3_menga_taklif_v1', tur: 'faqat_actor', kalit: [] },
  navbat_javob: { rpc: 't2_yb_p3_navbat_javob_v1', tur: 'yozish', kalit: ['yuk_id', 'javob', 'mashina_id', 'tashuvchi_id'] },
  navbat_ol: { rpc: 't2_yb_p3_navbat_ol_v1', tur: 'ega_kuzat', kalit: ['yuk_id'] },
  // Obyekt id mijozdan OLINMAYDI: server uni shu kompaniyaning buyurtmasi yoki ta'minot so'rovidan topadi.
  manzil_ol: { rpc: 't2_yb_p3_manzil_ol_v1', tur: 'ega_oqish', kalit: ['buyurtma_id', 'zayavka_id'] },
  manzil_saqla: { rpc: 't2_yb_p3_manzil_saqla_v1', tur: 'ega_yozish', kalit: ['nuqta', 'buyurtma_id', 'zayavka_id', 'lat', 'lng', 'nom', 'manba', 'versiya'] },
  // Reys yakuni (20270218110000): qadam vaqtlari va fotolar; narxni obyekt xarajatiga yozish (financial.write RPC ichida).
  yakun: { rpc: 't2_yb_p4_yakun_v1', tur: 'iz', kalit: ['bron_id'] },
  xarajat_yoz: { rpc: 't2_yb_p4_xarajat_yoz_v1', tur: 'ega_yozish', kalit: ['bron_id', 'tasdiq_yetkazish'] },
  // Haydovchi yuk topishi (20270220110000): yuk egasi kimligi, o'z takliflari natijasi, qarshi narxga javob (faqat qabul/qaytar — yangi taklif 'qabul' amalida).
  yuk_egalari: { rpc: 't2_yb_p5_yuk_egalari_v1', tur: 'joy', kalit: [] },
  takliflarim: { rpc: 't2_yb_p5_takliflarim_v1', tur: 'faqat_actor', kalit: [] },
  taklif_javob: { rpc: 't2_yb_p5_taklif_javob_v1', tur: 'yozish', kalit: ['taklif_id', 'harakat'] },
  // Ikki tomonlama baho (20270220110000): tomon serverda aniqlanadi; nazorat/bekor — faqat QURAI moderatori (RPC tekshiradi).
  baho_ol: { rpc: 't2_yb_p5_baho_ol_v1', tur: 'faqat_actor', kalit: [] },
  baho_ber: { rpc: 't2_yb_p5_baho_ber_v1', tur: 'yozish', kalit: ['bron_id', 'ball', 'sabablar', 'tahrir'] },
  baho_nazorat: { rpc: 't2_yb_p5_baho_nazorat_v1', tur: 'faqat_actor', kalit: [] },
  baho_bekor: { rpc: 't2_yb_p5_baho_bekor_v1', tur: 'yozish', kalit: ['baho_id', 'sabab'] },
  // Tizim narxi va tariflar (20270220150000): narx FAQAT serverda hisoblanadi; mijozdan narx qabul qilinmaydi. Platforma tarifi — superadmin (RPC tekshiradi).
  narx_hisobla: { rpc: 't2_yb_narx_hisobla_v1', tur: 'ega_oqish', kalit: ['nom', 'yuk_turi', 'sinf', 'mashina_sinf', 'km', 'km_manba', 'tonna', 'hajm_m3', 'qaytish', 'yuklash', 'kutish_soat'] },
  narx_yoz: { rpc: 't2_yb_narx_yoz_v1', tur: 'ega_yozish', kalit: ['yuk_id', 'km_manba', 'sinf', 'qaytish', 'yuklash', 'kutish_soat'] },
  narx_belgi: { rpc: 't2_yb_narx_belgi_v1', tur: 'joy', kalit: [] },
  tarif_ol: { rpc: 't2_yb_tarif_ol_v1', tur: 'ega_oqish', kalit: [] },
  tarif_saqla: { rpc: 't2_yb_tarif_saqla_v1', tur: 'ega_yozish', kalit: TARIF_KALIT },
  platforma_tarif_ol: { rpc: 't2_yb_platforma_tarif_ol_v1', tur: 'faqat_actor', kalit: [] },
  platforma_tarif_saqla: { rpc: 't2_yb_platforma_tarif_saqla_v1', tur: 'yozish', kalit: TARIF_KALIT },
  // Reys bekatlari va qadam joylashuvi (20270219160000): haydovchi ham chaqiradi. Kompaniya amallari (joylar daftari, doska, bekat tuzish) — alohida /api/logistika.
  bekat_ol: { rpc: 't2_lg_bekat_ol_v1', tur: 'joy', kalit: [] },
  bekat_tartib: { rpc: 't2_lg_bekat_tartib_v1', tur: 'yozish', kalit: ['yuk_id'] },
  bekat_belgi: { rpc: 't2_lg_bekat_belgi_v1', tur: 'yozish', kalit: ['bekat_id', 'belgi', 'lat', 'lng', 'fakt_tonna'] },
  qadam_joy: { rpc: 't2_lg_qadam_joy_v1', tur: 'yozish', kalit: ['bron_id', 'qadam', 'lat', 'lng', 'aniqlik_m'] },
};
export const yukTashishAmalmi = (a: unknown): a is string => typeof a === 'string' && Object.prototype.hasOwnProperty.call(AMALLAR, a);

function oq(x: unknown, kalitlar: readonly string[]): So {
  const r: So = {};
  if (!x || typeof x !== 'object' || Array.isArray(x)) return r;
  for (const k of kalitlar) {
    const v = (x as So)[k];
    if (v === undefined) continue;
    if (v !== null && !['string', 'number', 'boolean'].includes(typeof v)) continue;
    r[k] = typeof v === 'string' ? v.slice(0, 600) : v;
  }
  return r;
}

/** Massiv maydonlar: id ro'yxati yoki oq ro'yxatdagi maydonli qatorlar; soni cheklangan. */
const ROYXAT: Readonly<Record<string, { maydon: string; kalit?: readonly string[]; max: number }>> = {
  bekat_ol: { maydon: 'yuk_ids', max: 100 },
  yuk_egalari: { maydon: 'yuk_ids', max: 100 },
  narx_belgi: { maydon: 'yuk_ids', max: 100 },
  tarif_saqla: { maydon: 'qatorlar', kalit: ['sinf', 'mashina_sinf', 'km_dan', 'stavka_tkm', 'manba', 'manba_soni'], max: 200 },
  platforma_tarif_saqla: { maydon: 'qatorlar', kalit: ['sinf', 'mashina_sinf', 'km_dan', 'stavka_tkm', 'manba', 'manba_soni'], max: 200 },
  bekat_tartib: { maydon: 'ids', max: 20 },
  bekat_saqla: { maydon: 'bekatlar', kalit: ['nom', 'lat', 'lng', 'tonna', 'obyekt_id'], max: 20 },
};
function royxatQosh(amal: string, xom: unknown, data: So): boolean {
  const r = ROYXAT[amal];
  if (!r) return true;
  const v = (xom as So | undefined)?.[r.maydon];
  if (!Array.isArray(v) || v.length > r.max) return false;
  data[r.maydon] = r.kalit ? v.map((x) => oq(x, r.kalit as readonly string[])) : v.map(id).filter((x) => x != null);
  return true;
}

/** Sana maydonlari: bo'sh (tozalash) yoki haqiqiy sana. Yil yozilayotgan paytdagi «0002-05-01» bazaga bormaydi. */
const SANA_KALIT: ReadonlySet<string> = new Set(['muddat', 'guvohnoma_muddat', 'guvohnoma_sana', 'dan', 'gacha', 'sana_dan', 'sana_gacha']);
const sanaNotogri = (d: So) => Object.entries(d).some(([k, v]) => SANA_KALIT.has(k) && v != null && v !== '' && !sanaYaroqli(v, 1950));

export type Qurilgan = { ok: true; rpc: string; body: So; ega: boolean } | { ok: false; code: string };

/** R2 kaliti faqat shu foydalanuvchining yuklash prefiksi ostida bo'lishi shart (boshqa odamning faylini bog'lab bo'lmaydi). */
export const dalilPrefiks = (actorId: number) => `yb/u${actorId}/`;
const kalitYaroqli = (k: unknown, actorId: number) => typeof k === 'string' && k.startsWith(dalilPrefiks(actorId)) && k.length <= 300 && !k.includes('..');

export function quraRpc(amal: unknown, actorId: number, so: So, amallar: AmalRoyxat = AMALLAR): Qurilgan {
  if (typeof amal !== 'string' || !Object.prototype.hasOwnProperty.call(amallar, amal)) return { ok: false, code: 'AMAL_NOMA_LUM' };
  const a = amallar[amal];
  const data = oq(so.data, a.kalit);
  if (!royxatQosh(amal, so.data, data)) return { ok: false, code: 'ROYXAT_NOTOGRI' };
  if (sanaNotogri(data)) return { ok: false, code: 'SANA_NOTOGRI' };
  if (amal === 'kerak_saqla' && data.kerak_vaqt != null && data.kerak_vaqt !== '' && !sanaYaroqli(String(data.kerak_vaqt).slice(0, 10), 1950)) return { ok: false, code: 'SANA_NOTOGRI' };
  if (a.tur === 'tashuvchi_ol') return { ok: true, rpc: a.rpc, body: { p_actor_id: actorId, p_bolim: a.bolim, p_filtr: {} }, ega: false };
  if (a.tur === 'iz') { const bid = id(data.bron_id); return bid == null ? { ok: false, code: 'BRON_KERAK' } : { ok: true, rpc: a.rpc, body: { p_actor_id: actorId, p_bron_id: bid }, ega: false }; }
  if (a.tur === 'faqat_actor') return { ok: true, rpc: a.rpc, body: { p_actor_id: actorId }, ega: false };
  if (a.tur === 'filtr') return { ok: true, rpc: a.rpc, body: { p_actor_id: actorId, p_filtr: data }, ega: false };
  if (a.tur === 'joy') return { ok: true, rpc: a.rpc, body: { p_actor_id: actorId, p_data: data }, ega: false };
  if (amal === 'dalil' && !kalitYaroqli(data.r2_kalit, actorId)) return { ok: false, code: 'R2_KALIT_NOTOGRI' };
  if ((amal === 'qadam' || amal === 'karta_qadam') && data.imzo_r2_kalit != null && !kalitYaroqli(data.imzo_r2_kalit, actorId)) return { ok: false, code: 'R2_KALIT_NOTOGRI' };
  if (a.tur === 'yozish') {
    if (!operationIdYaroqli(so.operation_id)) return { ok: false, code: 'OPERATION_ID_REQUIRED' };
    return { ok: true, rpc: a.rpc, body: { p_actor_id: actorId, p_operation_id: so.operation_id, p_data: data }, ega: false };
  }
  const kid = id(so.kompaniya_id);
  if (kid == null) return { ok: false, code: 'KOMPANIYA_KERAK' };
  if (a.tur === 'ega_ids') {
    const xom = (so.data as { ids?: unknown } | undefined)?.ids;
    const ids = Array.isArray(xom) ? xom.map(id).filter((v): v is number => v != null).slice(0, 100) : [];
    return { ok: true, rpc: a.rpc, body: { p_kompaniya_id: kid, p_actor_id: actorId, p_ids: ids }, ega: true };
  }
  if (a.tur === 'ega_kuzat') {
    const yid = id(data.yuk_id);
    if (yid == null) return { ok: false, code: 'YUK_KERAK' };
    return { ok: true, rpc: a.rpc, body: { p_kompaniya_id: kid, p_actor_id: actorId, p_yuk_id: yid }, ega: true };
  }
  if (a.tur === 'ega_oqish') return { ok: true, rpc: a.rpc, body: { p_kompaniya_id: kid, p_actor_id: actorId, p_data: data }, ega: true };
  if (!operationIdYaroqli(so.operation_id)) return { ok: false, code: 'OPERATION_ID_REQUIRED' };
  return { ok: true, rpc: a.rpc, body: { p_kompaniya_id: kid, p_actor_id: actorId, p_operation_id: so.operation_id, p_data: data }, ega: true };
}

/** Foydalanuvchi xatosi (400) bo'lgan kodlar; PostgREST 42501 → 403; P0002 → 404. Boshqa xato matni qaytarilmaydi. */
export function xatoHolati(pgKod: string | undefined): number {
  if (pgKod === '42501') return 403;
  if (pgKod === 'P0002') return 404;
  return 500;
}
