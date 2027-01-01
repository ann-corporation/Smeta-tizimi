/**
 * М-29 - yagona kirish yuklagichi + hujjat quruvchi (avval M29Native sahifasi ichida edi).
 * Sahifa ham, shartnoma oylik paketi ham shu funksiyalarni chaqiradi: bir xil kirishdan bir xil bayt.
 */
import { sbOqi, sbT2DaraxtOl, sbT2KompaniyalarOl, type T2Kompaniya, type T2Qator } from '../../api/supabase';
import { sbT2F2TafsilotOl } from '../../api/t2-narx';
import { t2ToliqOqi } from '../../api/t2-toliq-oqish';
import { davalcheskiySmetaOl } from '../../api/t2-davalcheskiy';
import { kirimEgasiOl } from '../../api/t2-kirim-egasi';
import { m29ManbaOl, type M29DavrHolati } from '../../api/t2-m29';
import { t } from '../../i18n/til';
import { m29Hisobla, type M29F2Qator, type M29Kirish, type M29SmetaQator, type M29SkladQator } from '../m29';
import { m29Hujjat } from '../m29/export';
import { skladToza } from '../m29/sklad';
import type { ImzoNomlar } from '../hujjat-yozuvchi';

export type M29Yuklangan = { kirish: M29Kirish; ogoh: string; oylar: string[]; /** Davrlar holati (spisaniya / bajarilgan M-29); null — o'qilmagan. */ davrlar: M29DavrHolati[] | null;
  /** Biror manba shu safar o'qilmadi (uzilish, chala javob) — natija saqlab qo'yilmasin, keyingi so'rovda qayta o'qilsin. */ chala?: boolean };

/** Hisobot oylari: tasdiqlangan F2 oylari va sklad harakati (markaziy ombordan to'g'ridan chiqim ham) oylari (o'sish tartibida). */
export function m29Oylari(k: M29Kirish): string[] {
  return [...new Set([
    ...k.f2.filter((x) => x.akt_holat === 'tasdiqlangan').map((x) => x.oy.slice(0, 7)),
    ...k.sklad.map((x) => String(x.sana).slice(0, 7)),
    ...(k.kochirish ?? []).map((x) => String(x.sana).slice(0, 7)),
    ...(k.togridan ?? []).map((x) => x.davr),
    ...(k.buyurtmachi ?? []).map((x) => x.sana.slice(0, 7)),
  ])].filter((x) => /^\d{4}-\d{2}$/.test(x)).sort();
}

/**
 * Tasdiqlangan F-2 almashtirilgan (eski) smeta versiyasi qatorlariga tegishli bo'lsa — shu qatorlar, ishlari va ish resurslari id bo'yicha
 * o'qiladi (versiya: tarix, mavjud `smetaTarixBilan`). F2 qiymati faqat eski qatorda turadi (yangi qatorga ko'chirma — faqat ko'rinish,
 * t2_f2_versiya_kochirma_v1), shuning uchun ikki marta sanalmaydi.
 */
async function tarixOl(oid: number, smeta: readonly M29SmetaQator[], f2: readonly M29F2Qator[]): Promise<M29SmetaQator[]> {
  const bor = new Set(smeta.map((q) => q.id));
  const yoq = new Set(f2.filter((q) => q.akt_holat === 'tasdiqlangan' && q.hajm != null && !bor.has(q.qator_id)).map((q) => q.qator_id));
  if (!yoq.size) return [];
  const { smetaTarixBilan } = await import('../../api/f2-oylik-paket');
  return (await smetaTarixBilan(oid, smeta as unknown as T2Qator[], yoq)).slice(smeta.length) as unknown as M29SmetaQator[];
}

/**
 * Smeta + to'liq F2 qatorlari + sklad chiqimi. F2 to'liq o'qilmasa - xato (chala ma'lumot ustida M-29 tuzilmaydi). Sklad o'qilmasa yoki
 * kesilgan bo'lsa - ogohlantirish, fakt noma'lum (yarim chiqimdan «tejash» chiqmaydi). `kompaniyaId` berilsa — sabablar, ko'chirish va
 * tasdiqlangan nomlar ham o'qiladi (o'qilmasa ogohlantirish; M-29 baribir tuziladi).
 */
export async function m29KirishOl(oid: number, o?: { /** Faqat ish va resurs qatorlari, narxsiz (давальческие hujjatlari: pul kerak emas, bo'lim qatorlari o'qilmaydi). */ yengil?: boolean; kompaniyaId?: number }): Promise<M29Yuklangan> {
  const [d, f, s, m, e] = await Promise.all([
    o?.yengil ? davalcheskiySmetaOl(oid) : sbT2DaraxtOl(oid),
    sbT2F2TafsilotOl({ obyektId: oid, tur: 'f2' }),
    sbOqi<M29SkladQator>({ jadval: 't2_sklad_harakat', filtr: `obyekt_id=eq.${oid}&holat=eq.faol`, ustunlar: 'id,operatsiya,sana,nomi,birligi,obyomi,manba,m29_hujjat_id', tartib: 'id.asc', limit: 100000 }),
    o?.kompaniyaId ? m29ManbaOl({ kompaniyaId: o.kompaniyaId, obyektId: oid }) : null,
    o?.kompaniyaId ? kirimEgasiOl({ kompaniyaId: o.kompaniyaId, obyektId: oid }) : null,
  ]);
  if (!d.ok) throw new Error(t('Smeta o‘qilmadi.'));
  if (!f.ok || f.toliq === false) throw new Error(t('F2 qatorlari to‘liq o‘qilmadi — M-29 chala ma’lumot ustida tuzilmaydi.'));
  const ogohlar: string[] = [];
  const skladOk = s.ok && s.toliq !== false;
  if (!s.ok) ogohlar.push(t('Sklad harakatlari o‘qilmadi — «Фактически» ustuni bo‘sh (noma’lum) qoladi.'));
  else if (!skladOk) ogohlar.push(t('Sklad harakatlari to‘liq o‘qilmadi — «Фактически» ustuni bo‘sh (noma’lum) qoladi.'));
  if (m && !m.ok) ogohlar.push(m.yoqilmagan ? t('Og‘ish sabablari, obyektlararo ko‘chirish, markaziy ombordan to‘g‘ridan chiqimlar va tasdiqlangan nomlar serverda hali yoqilmagan — hisobotga kirmadi.') : t('Og‘ish sabablari, obyektlararo ko‘chirish, markaziy ombordan to‘g‘ridan chiqimlar va tasdiqlangan nomlar o‘qilmadi — hisobotga kirmadi.'));
  const egasiXato = !!e && !e.ok && !e.yoqilmagan; // yoqilmagan server: belgi ham yo'q, ogohlantirish shart emas
  if (egasiXato) ogohlar.push(t('Buyurtmachi bergan material belgilari o‘qilmadi — hisobotda ko‘rinmaydi.'));
  if (m?.ok && m.natija.sinonimKesildi) ogohlar.push(t('Tasdiqlangan nomlar juda ko‘p — hammasi hisobga olinmadi.'));
  const smeta = (d.qatorlar || []) as unknown as M29SmetaQator[];
  const f2: M29F2Qator[] = (f.qatorlar || []).map((q) => ({ qator_id: q.qator_id, oy: String(q.oy), hajm: q.certified_quantity ?? q.hajm, akt_holat: q.akt_holat, akt_id: q.akt_id, raqam: q.raqam }));
  const sklad = skladOk ? skladToza(s.qatorlar || []) : [];
  let tarix: M29SmetaQator[] = [], tarixOk = true;
  try { tarix = await tarixOl(oid, smeta, f2); }
  catch { tarixOk = false; ogohlar.push(t('F-2 ning almashtirilgan smeta versiyasidagi qatorlari o‘qilmadi — ular bo‘yicha norma sarfi hisobga kirmadi (diqqat ro‘yxatida).')); }
  const kirish: M29Kirish = {
    smeta, f2, sklad, ...(tarix.length ? { tarix } : {}),
    ...(m?.ok ? { sabablar: m.natija.sabablar, sinonimlar: m.natija.sinonimlar, ...(skladOk ? { kochirish: m.natija.kochirish } : {}) } : {}),
    ...(m ? { togridan: m.ok ? m.natija.togridan : null } : {}),
    ...(e?.ok ? { buyurtmachi: e.natija.belgilangan.map((x) => ({ sana: x.sana, nomi: x.nomi, birligi: x.birligi, miqdor: x.miqdor, ...(x.aralash ? { aralash: true } : {}) })) } : egasiXato ? { buyurtmachi: null } : {}),
  };
  return { kirish, ogoh: ogohlar.join(' '), oylar: m29Oylari(kirish), davrlar: m?.ok ? m.natija.davrlar : null,
    ...(!skladOk || !tarixOk || egasiXato || (m && !m.ok && !m.yoqilmagan) ? { chala: true } : {}) };
}

/**
 * Smeta va F-2 ochiq bo'lmagan odam (omborchi) uchun: material hajmi pulsiz (t2_qator_holat, HAJM_USTUNLARI). Me'yor - serverdagi bajarilgan ish × norma
 * (resurs qatorining `fakt_hajm`), chiqim - obyekt skladidan. Rasmiy M-29 emas: u tasdiqlangan F-2 bilan tuziladi (m29KirishOl).
 */
export async function m29HajmKirishOl(oid: number, davr: string): Promise<{ kirish: M29Kirish; ogoh: string }> {
  type Hajm = { qator_id: number; kod: string | null; nom: string | null; birlik: string | null; tur: string | null; kat: string | null; smeta_hajm: number | null; fakt_hajm: number | null };
  const [r, s] = await Promise.all([
    t2ToliqOqi<Hajm>(sbOqi, { jadval: 't2_qator_holat', filtr: `obyekt_id=eq.${oid}&tur=in.(mat,rs)`, ustunlar: 'qator_id,kod,nom,birlik,tur,kat,smeta_hajm,fakt_hajm', limit: 50000 }, 'qator_id'),
    sbOqi<M29SkladQator>({ jadval: 't2_sklad_harakat', filtr: `obyekt_id=eq.${oid}&holat=eq.faol`, ustunlar: 'operatsiya,sana,nomi,birligi,obyomi', limit: 100000 }),
  ]);
  if (!r.ok || r.toliq === false || !Array.isArray(r.qatorlar)) throw new Error(t('Material hajmlari o‘qilmadi.'));
  const son = (x: number | null) => (x == null ? null : Number(x));
  const smeta = r.qatorlar.map((q): M29SmetaQator => ({ id: Number(q.qator_id), ota_id: null, tur: q.tur, kod: q.kod, nom: q.nom, birlik: q.birlik, hajm: son(q.smeta_hajm), narx: null, kat: q.kat }));
  const f2 = r.qatorlar.filter((q) => q.fakt_hajm != null).map((q) => ({ qator_id: Number(q.qator_id), oy: davr, hajm: son(q.fakt_hajm), akt_holat: 'tasdiqlangan' }));
  return { kirish: { smeta, f2, sklad: s.ok ? (s.qatorlar || []).map((x) => ({ ...x, obyomi: son(x.obyomi) })) : [] }, ogoh: s.ok ? '' : t('Sklad harakatlari o‘qilmadi — «Фактически» ustuni bo‘sh (noma’lum) qoladi.') };
}

export async function pudratchiNomiOl(kompaniyaId: number): Promise<string | null> {
  const r = await sbT2KompaniyalarOl();
  if (!r.ok) return null;
  const k = ((r.qatorlar || []) as T2Kompaniya[]).find((x) => x.id === kompaniyaId);
  return k?.toliq_nom || k?.nom || null;
}

/** М-29 hujjati: hisobot oyi + oldingi har oy alohida ustun (egasi 2026-09-30). Sahifa va paket bir xil. */
export function m29HujjatQur(p: { kirish: M29Kirish; davr: string; obyektNom: string; pudratchi: string | null; imzo?: ImzoNomlar }): { bytes: Uint8Array; faylNomi: string } {
  const natija = m29Hisobla(p.kirish, p.davr);
  const oldingiOylar = m29Oylari(p.kirish).filter((m) => m < p.davr).map((oy) => ({ oy, natija: m29Hisobla(p.kirish, oy) }));
  return m29Hujjat(natija, { obyektNom: p.obyektNom, pudratchi: p.pudratchi, imzo: p.imzo, oldingiOylar });
}

export type M29PaketNatija = { ok: true; nom: string; bytes: Uint8Array } | { ok: false; bosh?: boolean; xato: string };

/** Paket yo'li: shartnoma oyi M-29 hisobot oyi bo'ladi; shu oyda tasdiqlangan F2 ham, sklad harakati ham bo'lmasa - hujjat yo'q. */
export async function m29PaketFayli(p: { kompaniyaId: number; obyektId: number; obyektNom: string; oy: string; imzo?: ImzoNomlar; pudratchi?: string | null }): Promise<M29PaketNatija> {
  let y: M29Yuklangan;
  try { y = await m29KirishOl(p.obyektId, { kompaniyaId: p.kompaniyaId }); } catch (e) { return { ok: false, xato: e instanceof Error ? e.message : t('Yuklanmadi.') }; }
  if (!y.oylar.includes(p.oy)) return { ok: false, bosh: true, xato: t('Bu oyda M-29 uchun ma’lumot yo‘q') };
  const pudratchi = p.pudratchi !== undefined ? p.pudratchi : await pudratchiNomiOl(p.kompaniyaId).catch(() => null);
  const h = m29HujjatQur({ kirish: y.kirish, davr: p.oy, obyektNom: p.obyektNom, pudratchi, imzo: p.imzo });
  return { ok: true, nom: h.faylNomi, bytes: h.bytes };
}

/** Bitta F-2 aktlari ro'yxati (M-29 kirishidagi qatorlardan): akt_id bo'yicha, oy va raqam bilan. */
export function m29Aktlari(k: M29Kirish): Array<{ aktId: number; oy: string; raqam: string | null; holat: string }> {
  const m = new Map<number, { aktId: number; oy: string; raqam: string | null; holat: string }>();
  for (const f of k.f2) if (f.akt_id != null && !m.has(f.akt_id)) m.set(f.akt_id, { aktId: f.akt_id, oy: f.oy.slice(0, 7), raqam: f.raqam ?? null, holat: f.akt_holat });
  return [...m.values()].sort((a, b) => b.oy.localeCompare(a.oy) || b.aktId - a.aktId);
}

/**
 * Faqat bitta F-2 dan M-29 kirishi (WP-10 T-15). `qoralamaSifatida` — akt hali tasdiqlanmagan: qatorlar faqat kerakli material
 * hisobi uchun tasdiqlangan deb olinadi (rasmiy hujjatga bu yo'l bilan chiqmaydi). Sklad — butun obyekt (qoldiq to'liq ko'rinsin).
 */
export function m29BittaAktKirish(k: M29Kirish, aktId: number, qoralamaSifatida = false): M29Kirish {
  const f2 = k.f2.filter((f) => f.akt_id === aktId).map((f) => (qoralamaSifatida ? { ...f, akt_holat: 'tasdiqlangan' } : f));
  return { ...k, f2 };
}

/** Bitta tasdiqlangan F-2 uchun to'liq M-29 (hisobot oyi = akt oyi). Akt tasdiqlanmagan bo'lsa — null: rasmiy hujjat chiqmaydi. */
export function m29BittaAktHujjat(p: { kirish: M29Kirish; aktId: number; obyektNom: string; pudratchi: string | null; imzo?: ImzoNomlar }): { bytes: Uint8Array; faylNomi: string } | null {
  const akt = m29Aktlari(p.kirish).find((a) => a.aktId === p.aktId);
  if (!akt || akt.holat !== 'tasdiqlangan') return null;
  return m29HujjatQur({ kirish: m29BittaAktKirish(p.kirish, p.aktId), davr: akt.oy, obyektNom: p.obyektNom, pudratchi: p.pudratchi, imzo: p.imzo });
}
