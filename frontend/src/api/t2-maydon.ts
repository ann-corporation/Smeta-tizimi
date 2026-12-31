/**
 * t2-maydon.ts — Qurilish maydoni YOZUVLARI (migratsiya 20270212014100). O'qish: /api/sb `maydon_ol_v1` (fakt.read RPC ichida);
 * yozish: /api/sb-yoz `maydon_*_v1` (ruxsat, tenant, obyekt doirasi va operation_id idempotentligi RPC ichida).
 * Migratsiya hali qo'llanmagan bo'lsa server FUNKSIYA_YOQ qaytaradi: UI shaklni «server hali yangilanmagan» sababi bilan o'chiradi.
 * Har javob chegarada tekshiriladi (qoida 16): `{ ok: true }` xolos yoki buzuq shakl — `{ ok: false, code: 'SHAKL' }`, sahifa yiqilmaydi.
 */
import { vaqtliOqish } from './vaqtli-fetch';
import { yozAmali } from './supabase';
import type { MBrigada, MDavomat, MImzo, MIsh, MKadr, MMaterial, MProstoy, MResurs, ProstoySabab, Javobgar, KelmaslikSabab } from '../lib/quruvchi/maydon';
import type { Naryad, NaryadKat } from '../lib/naryad';
import type { HisobotBolimlar, KunlikHisobot } from '../lib/quruvchi/kunlik-hisobot';

export type MaydonXato = { ok: false; code: string; xato?: string };
export type MaydonNatija<T> = ({ ok: true } & T) | MaydonXato;
/** Server funksiyasi yo'q (migratsiya qo'llanmagan) — shakl sababi bilan o'chiriladi. */
export const funksiyaYoqmi = (r: { ok: boolean; code?: string } | null | undefined): boolean => !!r && r.ok === false && (r.code === 'FUNKSIYA_YOQ' || r.code === 'HTTP_501');

const massiv = (x: unknown): x is unknown[] => Array.isArray(x);
const obj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const son = (x: unknown): number | null => (x == null || x === '' ? null : Number.isFinite(Number(x)) ? Number(x) : null);
const shakl: MaydonXato = { ok: false, code: 'SHAKL', xato: 'Server javobi kutilgan shaklda emas' };

async function ol(kompaniyaId: number, bolim: string, filtr: Record<string, unknown>): Promise<Record<string, unknown> | MaydonXato> {
  try {
    const r = await vaqtliOqish('/api/sb', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ soro: 'maydon_ol_v1', kompaniya_id: kompaniyaId, bolim, filtr }),
    });
    const j = await r.json().catch(() => null) as { ok?: boolean; code?: string; error?: string; natija?: unknown } | null;
    if (!j || j.ok !== true) return { ok: false, code: j?.code ?? (r.status === 501 ? 'FUNKSIYA_YOQ' : 'XATO'), xato: j?.error };
    const n = j.natija as { ok?: boolean; code?: string } | null;
    if (!obj(n)) return shakl;
    if (n.ok !== true) return { ok: false, code: typeof n.code === 'string' ? n.code : 'XATO' };
    return n as Record<string, unknown>;
  } catch { return { ok: false, code: 'TARMOQ' }; }
}
const xatomi = (x: Record<string, unknown> | MaydonXato): x is MaydonXato => x.ok === false;

/** Ro'yxat bo'limi: `qatorlar` massiv bo'lmasa — SHAKL; qator ichida `soat`/`miqdor` sonlari songa keltiriladi. */
async function royxat<T>(kompaniyaId: number, bolim: string, filtr: Record<string, unknown>, tozala: (q: Record<string, unknown>) => T | null): Promise<MaydonNatija<{ qatorlar: T[] }>> {
  const r = await ol(kompaniyaId, bolim, filtr);
  if (xatomi(r)) return r;
  if (!massiv(r.qatorlar)) return shakl;
  return { ok: true, qatorlar: r.qatorlar.filter(obj).map(tozala).filter((x): x is T => x != null) };
}

export async function brigadalarOl(kompaniyaId: number, p: { obyektId?: number; sana?: string } = {}): Promise<MaydonNatija<{ sana: string | null; brigadalar: MBrigada[]; kadrlar: MKadr[] }>> {
  const r = await ol(kompaniyaId, 'brigadalar', { obyekt_id: p.obyektId, sana: p.sana });
  if (xatomi(r)) return r;
  if (!massiv(r.brigadalar) || !massiv(r.kadrlar)) return shakl;
  const brigadalar = r.brigadalar.filter(obj).filter((b) => typeof b.id === 'number' && typeof b.nom === 'string')
    .map((b) => ({ ...(b as unknown as MBrigada), azolar: massiv(b.azolar) ? (b.azolar.filter(obj) as unknown as MBrigada['azolar']) : [] }));
  const kadrlar = r.kadrlar.filter(obj).filter((k) => typeof k.kadr_id === 'number' && typeof k.ism === 'string') as unknown as MKadr[];
  return { ok: true, sana: typeof r.sana === 'string' ? r.sana : null, brigadalar, kadrlar };
}

export const davomatOl = (kompaniyaId: number, obyektId: number, dan: string, gacha: string) =>
  royxat<MDavomat>(kompaniyaId, 'davomat', { obyekt_id: obyektId, dan, gacha }, (q) => (typeof q.kadr_id === 'number' && son(q.soat) != null
    ? { ...(q as unknown as MDavomat), soat: son(q.soat)! } : null));

export const prostoyOl = (kompaniyaId: number, obyektId: number, dan: string, gacha: string) =>
  royxat<MProstoy>(kompaniyaId, 'prostoy', { obyekt_id: obyektId, dan, gacha }, (q) => (typeof q.id === 'number' && son(q.soat) != null
    ? { ...(q as unknown as MProstoy), soat: son(q.soat)!, odam_soni: son(q.odam_soni) } : null));

export const ishlarOl = (kompaniyaId: number, obyektId: number, qidiruv?: string) =>
  royxat<MIsh>(kompaniyaId, 'ishlar', { obyekt_id: obyektId, qidiruv: qidiruv || undefined }, (q) => (typeof q.qator_id === 'number' && typeof q.nom === 'string' ? q as unknown as MIsh : null));

export const ishResurslariOl = (kompaniyaId: number, obyektId: number, ishQatorId: number) =>
  royxat<MResurs>(kompaniyaId, 'ish_resurs', { obyekt_id: obyektId, qator_id: ishQatorId }, (q) => (typeof q.qator_id === 'number' && typeof q.nom === 'string'
    ? { ...(q as unknown as MResurs), hajm: son(q.hajm) } : null));

export const talabnomalarOl = (kompaniyaId: number, obyektId: number, dan: string, gacha: string) =>
  royxat<MMaterial>(kompaniyaId, 'material', { obyekt_id: obyektId, dan, gacha }, (q) => (typeof q.id === 'number' && son(q.miqdor) != null
    ? { ...(q as unknown as MMaterial), miqdor: son(q.miqdor)!, keldi: son(q.keldi) } : null));

/** Imzolanadigan naryad (pulsiz). Naryad bitta odamga yoziladi, imzo esa ustadan ham kerak: shu ro'yxat obyektdagi hammasini beradi. */
export type ImzoNaryad = { id: number; raqam: string; usta_nom: string; brigada: string | null; holat: Naryad['holat']; ishlar: string | null; /** nimaga imzo qo'yilyapti: ish va hajm (narxsiz) */ satrlar?: { nom: string; birlik: string | null; hajm: number | null; kat?: NaryadKat | null }[]; /** odam ko'rgan holat: imzo bilan birga yuboriladi, orada o'zgargan bo'lsa server rad etadi */ versiya?: number; /** shart o'rin, lekin obyektga bunday odam qo'yilmagan: imzo o'zi kelmaydi */ biriktirilmagan?: ImzoOrni[] | null; /** naryad yozilgan brigadir */ brigadir_ism?: string | null; /** naryad boshqa brigadirga yozilgan: brigadir imzosini faqat o'sha odam qo'yadi */ boshqa_brigadirniki?: boolean };
export type ImzoOrni = 'master' | 'brigadir';
/** `naryadlar` null - server hali yangilanmagan: chaqiruvchi naryadlar ro'yxatidan oladi. */
export async function naryadImzolariOl(kompaniyaId: number, obyektId: number): Promise<MaydonNatija<{ qatorlar: MImzo[]; naryadlar: ImzoNaryad[] | null; /** qabuldan oldin shart o'rinlar; null - server hali aytmaydi */ kerak: ImzoOrni[] | null }>> {
  const r = await ol(kompaniyaId, 'naryad_imzo', { obyekt_id: obyektId });
  if (xatomi(r)) return r;
  if (!massiv(r.qatorlar)) return shakl;
  const kutilgan = new Set(massiv(r.naryadlar) ? r.naryadlar.filter(obj).filter((q) => q.holat === 'bajarildi').map((q) => q.id) : []);
  // Qabulni kutayotgan naryadda server yaroqsiz degan imzo (eskirgan yoki o'rniga boshqa odam qo'ygan) qayta qo'yiladi: ekranda ham eskirgan ko'rinadi. Qabuldan keyin imzo almashtirilmaydi.
  const imzolar = r.qatorlar.filter(obj).filter((q) => typeof q.naryad_id === 'number' && (q.rol === 'master' || q.rol === 'brigadir')).map((q) => (!massiv(r.naryadlar) ? q : { ...q, ozgargan: kutilgan.has(q.naryad_id) ? (q.yaroqli === false ? true : q.ozgargan) : false }));
  return { ok: true, qatorlar: imzolar as unknown as MImzo[], kerak: massiv(r.kerak) ? r.kerak.filter((x): x is ImzoOrni => x === 'master' || x === 'brigadir') : null,
    naryadlar: massiv(r.naryadlar) ? r.naryadlar.filter(obj).filter((q) => typeof q.id === 'number' && typeof q.raqam === 'string') as unknown as ImzoNaryad[] : null };
}

/** `yuborildi`: buyurtmachiga yuborilgan vaqt; kalit umuman yo'q - server hali yangilanmagan. */
export type HisobotQisqa = { id: number; sana: string; raqam: string; versiya: number; yaratildi: string; yuborildi?: string | null };
export const hisobotlarOl = (kompaniyaId: number, obyektId: number, dan: string, gacha: string) =>
  royxat<HisobotQisqa>(kompaniyaId, 'hisobotlar', { obyekt_id: obyektId, dan, gacha }, (q) => (typeof q.id === 'number' && typeof q.raqam === 'string' ? q as unknown as HisobotQisqa : null));

export async function hisobotOl(kompaniyaId: number, id: number): Promise<MaydonNatija<{ hisobot: KunlikHisobot }>> {
  const r = await ol(kompaniyaId, 'hisobot', { id });
  if (xatomi(r)) return r;
  const h = r.hisobot;
  if (!obj(h) || typeof h.raqam !== 'string' || !obj(h.tarkib)) return shakl;
  const t = h.tarkib;
  if (!massiv(t.odamlar) || !massiv(t.prostoy) || !massiv(t.material_sorov) || !massiv(t.fakt) || !massiv(t.texnika)) return shakl;
  return { ok: true, hisobot: h as unknown as KunlikHisobot };
}

/* ───── Yozish ───── */
type YozNatija = MaydonNatija<{ id?: number; takror?: boolean; [k: string]: unknown }>;
async function yoz(amal: string, yuk: Record<string, unknown>): Promise<YozNatija> {
  try {
    const r = await yozAmali({ amal, ...yuk, operation_id: (yuk.operation_id as string | undefined) ?? crypto.randomUUID() }) as unknown as Record<string, unknown> | null;
    if (!obj(r)) return shakl;
    if (r.ok === true) return r as YozNatija;
    return { ok: false, code: typeof r.code === 'string' ? r.code : (r.status === 501 ? 'FUNKSIYA_YOQ' : 'XATO'), xato: typeof r.error === 'string' ? r.error : undefined };
  } catch { return { ok: false, code: 'TARMOQ' }; }
}

export const brigadaSaqla = (p: { kompaniyaId: number; brigadaId?: number | null; kutilganVersiya?: number | null; nom: string; brigadirKadrId?: number | null; holat?: 'faol' | 'yopilgan'; operationId?: string }) =>
  yoz('maydon_brigada_saqla_v1', { kompaniya_id: p.kompaniyaId, brigada_id: p.brigadaId ?? null, kutilgan_versiya: p.kutilganVersiya ?? null, nom: p.nom, brigadir_kadr_id: p.brigadirKadrId ?? null, holat: p.holat ?? null, operation_id: p.operationId });

export const brigadaAzo = (p: { kompaniyaId: number; brigadaId: number; kadrId: number; amal: 'qosh' | 'chiqar'; sana: string; operationId?: string }) =>
  yoz('maydon_brigada_azo_v1', { kompaniya_id: p.kompaniyaId, brigada_id: p.brigadaId, kadr_id: p.kadrId, amal_turi: p.amal, sana: p.sana, operation_id: p.operationId });

export const davomatYoz = (p: { kompaniyaId: number; obyektId: number; sana: string; qatorlar: Array<{ kadr_id: number; soat: number; sabab: KelmaslikSabab | null } | { kadr_id: number; ochir: true }>; operationId?: string }) =>
  yoz('maydon_davomat_yoz_v1', { kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, sana: p.sana, qatorlar: p.qatorlar, operation_id: p.operationId });

export const prostoyYoz = (p: { kompaniyaId: number; obyektId: number; sana: string; soat: number; sabab: ProstoySabab; javobgar?: Javobgar | null; qatorId?: number | null; brigadaId?: number | null; odamSoni?: number | null; izoh?: string | null; operationId?: string }) =>
  yoz('maydon_prostoy_yoz_v1', { kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, sana: p.sana, soat: p.soat, sabab: p.sabab, javobgar: p.javobgar ?? null, qator_id: p.qatorId ?? null, brigada_id: p.brigadaId ?? null, odam_soni: p.odamSoni ?? null, izoh: p.izoh ?? null, operation_id: p.operationId });

export const prostoyBekor = (p: { kompaniyaId: number; prostoyId: number; sabab: string; operationId?: string }) =>
  yoz('maydon_prostoy_bekor_v1', { kompaniya_id: p.kompaniyaId, prostoy_id: p.prostoyId, sabab: p.sabab, operation_id: p.operationId });

export const talabnomaYoz = (p: { kompaniyaId: number; obyektId: number; ishQatorId: number; resursQatorId: number; miqdor: number; kerakSana?: string | null; izoh?: string | null; operationId?: string }) =>
  yoz('maydon_material_sorov_v1', { kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, ish_qator_id: p.ishQatorId, resurs_qator_id: p.resursQatorId, miqdor: p.miqdor, kerak_sana: p.kerakSana ?? null, izoh: p.izoh ?? null, operation_id: p.operationId });

export const naryadImzola = (p: { kompaniyaId: number; naryadId: number; rol: 'master' | 'brigadir'; /** ro'yxatda kelgan versiya */ versiya?: number; izoh?: string | null; operationId?: string }) =>
  yoz('maydon_naryad_imzo_v1', { kompaniya_id: p.kompaniyaId, naryad_id: p.naryadId, rol: p.rol, ...(p.versiya == null ? {} : { versiya: p.versiya }), izoh: p.izoh ?? null, operation_id: p.operationId });

/** Naryad pulining a'zolarga taqsimoti: ulushlar `lib/hr/zanjir.ts` formulasi bilan; server yig'indi va odamlarni tekshiradi. */
export const naryadTaqsimYoz = (p: { kompaniyaId: number; naryadId: number; kutilganVersiya: number; usul: 'teng' | 'soat' | 'ktu'; asos: 'narx' | 'smeta'; jami: number;
  qatorlar: Array<{ kadr_id: number; ktu: number; soat: number | null; summa: number }>; operationId: string }) =>
  yoz('maydon_naryad_taqsim_v1', { kompaniya_id: p.kompaniyaId, naryad_id: p.naryadId, kutilgan_versiya: p.kutilganVersiya, usul: p.usul, asos: p.asos, jami: p.jami, qatorlar: p.qatorlar, operation_id: p.operationId });

export const kunlikHisobotYoz = (p: { kompaniyaId: number; obyektId: number; sana: string; bolimlar: HisobotBolimlar; operationId?: string }) =>
  yoz('maydon_kunlik_hisobot_v1', { kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, sana: p.sana, bolimlar: p.bolimlar, operation_id: p.operationId });

/** Saqlangan hisobotni buyurtmachiga yuborish. Kimga ochilganini rahbar «Tomonlar bilan aloqa»da belgilaydi. */
export const hisobotYubor = (p: { kompaniyaId: number; hisobotId: number; operationId?: string }) =>
  yoz('maydon_hisobot_yubor_v1', { kompaniya_id: p.kompaniyaId, hisobot_id: p.hisobotId, operation_id: p.operationId });

/** Prorab o'z obyektiga biriktira oladigan dala odamlari. `biriktiradi: false` - bu obyekt unga biriktirilmagan (server hukmi). */
export type ObyektDalaOdami = { id: number; nom: string; rol: string; biriktirilgan: boolean; ozgartira_oladi: boolean };
export async function obyektOdamlariOl(kompaniyaId: number, obyektId: number): Promise<MaydonNatija<{ biriktiradi: boolean; odamlar: ObyektDalaOdami[] }>> {
  const r = await ol(kompaniyaId, 'obyekt_odamlar', { obyekt_id: obyektId });
  if (xatomi(r)) return r;
  if (typeof r.biriktiradi !== 'boolean' || !massiv(r.odamlar)) return shakl;
  return { ok: true, biriktiradi: r.biriktiradi, odamlar: r.odamlar.filter(obj).filter((o) => typeof o.id === 'number' && typeof o.nom === 'string' && typeof o.rol === 'string')
    .map((o) => ({ id: o.id as number, nom: o.nom as string, rol: o.rol as string, biriktirilgan: o.biriktirilgan === true, ozgartira_oladi: o.ozgartira_oladi === true })) };
}
export const odamBiriktir = (p: { kompaniyaId: number; obyektId: number; foydalanuvchiId: number; biriktir: boolean; operationId?: string }) =>
  yoz('maydon_odam_biriktir_v1', { kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, foydalanuvchi_id: p.foydalanuvchiId, biriktir: p.biriktir, operation_id: p.operationId });

/** Buyurtmachi tomoni: unga yuborilgan kunlik hisobotlar (ism, sabab, narx va ichki izohsiz). */
export type KelganHisobot = {
  id: number; obyekt_id: number; obyekt: string; beruvchi: string; sana: string; raqam: string; versiya: number; yuborildi: string; odam_soni: number | null; odam_soat: number | null;
  brigadalar: Array<{ tartib: number; soni: number }>;
  /** nom null - smetada yo'q ish: qo'lda yozilgan matn serverdan kelmaydi. */
  ishlar: Array<{ kod: string | null; nom: string | null; birlik: string | null; hajm: number | null }>;
  texnika: Array<{ tur: string; reys: number | null; soat: number | null }>; prostoy_soat: number | null; foto_soni: number | null;
};
export async function kelganHisobotlarOl(kompaniyaId: number, oy: string): Promise<MaydonNatija<{ hisobotlar: KelganHisobot[] }>> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'tomon_kunlik_hisobot_v1', kompaniya_id: kompaniyaId, oy }) });
    const j = await r.json().catch(() => null) as { ok?: boolean; code?: string; error?: string; natija?: { ok?: boolean; code?: string; hisobotlar?: unknown } } | null;
    if (!j || j.ok !== true) return { ok: false, code: j?.code ?? 'XATO', xato: j?.error };
    const h = j.natija?.hisobotlar;
    if (j.natija?.ok !== true || !massiv(h)) return j.natija?.ok === false ? { ok: false, code: j.natija.code ?? 'XATO' } : shakl;
    return { ok: true, hisobotlar: h.filter(obj).filter((x) => typeof x.raqam === 'string' && massiv(x.ishlar) && massiv(x.texnika) && massiv(x.brigadalar)) as unknown as KelganHisobot[] };
  } catch { return { ok: false, code: 'TARMOQ' }; }
}

/** Server rad kodlari — odam tilida (UI t() orqali). */
export const KOD_MATNI: Record<string, string> = {
  FUNKSIYA_YOQ: 'Server hali yangilanmagan: bu yozuv bazada yoqilmagan. Administrator migratsiyani qo‘llagach ishlaydi.',
  TARMOQ: 'Internet yo‘q — yuborilmadi. Qayta urinib ko‘ring.',
  NETWORK: 'Internet yo‘q — yuborilmadi. Qayta urinib ko‘ring.',
  SHAKL: 'Server javobi kutilgan shaklda emas.',
  DOIRA_YOQ: 'Bu obyekt sizga biriktirilmagan.',
  OBYEKT_DOIRA: 'Bu obyekt sizga biriktirilmagan.',
  OZIGA_ULUSH: 'O‘z ulushingizni o‘zingiz yozmaysiz. Rahbar, kadrlar xodimi yoki boshqa prorab saqlasin.',
  OBYEKT_SIZGA_EMAS: 'Bu obyekt sizga biriktirilmagan. Rahbar sizni biriktirsa, dala odamlarini o‘zingiz qo‘shasiz.',
  FAQAT_PRORAB: 'Bu yo‘l faqat obyekt prorabi uchun.',
  DALA_ODAMI_EMAS: 'Faqat kompaniyadagi dala odamini biriktirasiz: usta, brigadir, ishchi, haydovchi, qorovul yoki geodezist.',
  OZINI_MUMKIN_EMAS: 'O‘zingizni obyektga rahbar biriktiradi yoki chiqaradi.',
  RAHBAR_BIRIKTIRGAN: 'Bu odamni rahbar biriktirgan. Chiqarishni undan so‘rang.',
  RAHBAR_CHIQARGAN: 'Bu odamni obyektdan rahbar chiqargan. Qaytarishni undan so‘rang.',
  IKKI_IMZO_BIR_ODAM: 'Siz bu naryadga imzo qo‘ygansiz. Ikkinchi imzoni boshqa odam qo‘yadi.',
  IMZO_EGASI_BOSHQA: 'Bu naryad boshqa brigadirga yozilgan: brigadir imzosini o‘sha odam qo‘yadi.',
  STALE_VERSION: 'Naryad siz ko‘rgandan keyin o‘zgargan. Yangi hajmni ko‘rib, qayta imzolang.',
  IMZO_ORNI_BOSHQA: 'Bu o‘rin sizniki emas: usta usta o‘rnida, brigadir brigadir o‘rnida imzolaydi.',
  OBYEKT_BEGONA: 'Obyekt bu kompaniyaga tegishli emas.',
  OLUVCHI_YOQ: 'Bu obyekt hisoboti hali hech kimga ochilmagan. Rahbar «Tomonlar bilan aloqa»da buyurtmachiga «Kunlik hisobot»ni ochsin.',
  HISOBOT_ESKI: 'Bu kunning yangiroq hisoboti bor: o‘shani yuboring.',
  VERSION_CONFLICT: 'Boshqa odam o‘zgartirgan — sahifani yangilang.',
  ICHKI_YOZUV: 'Bu yozuvda ishchilar ismi va ichki izohlar bor: uni faqat kompaniyaning o‘z xodimlari ko‘radi.',
  OPERATION_ID_ZIDDIYAT: 'So‘rov raqami boshqa amalda ishlatilgan. Sahifani yangilab, qayta urinib ko‘ring.',
  NARYAD_PULI_BOSHQA: 'Naryad summasi o‘zgargan yoki ulushlar unga to‘g‘ri kelmaydi. Sahifani yangilab, variantni qayta tanlang.',
  NARYAD_PULI_NOMALUM: 'Naryadda summasi noma’lum ish bor: avval narxni (yoki smeta mehnatini) kiriting.',
  KADR_BEGONA_OBYEKT: 'Ro‘yxatda bu obyektda ishlamagan odam bor. Uni obyektga biriktiring yoki shu obyekt tabelida soatini yozing.',
  OY_TASDIQLANGAN: 'Bu oyning oyligi tasdiqlangan: ulush endi o‘zgarmaydi.',
  TAQSIM_YIGINDI: 'Ulushlar yig‘indisi naryad summasiga teng emas. Variantni qayta tanlang.',
  TAQSIM_NOTOGRI: 'KTU 0 dan 10 gacha bo‘ladi. Sonlarni tekshiring.',
  SANA_NOTOGRI: 'Sana ruxsat etilgan oraliqda emas (kelajak yoki 62 kundan eski).',
  SABAB_KERAK: 'Sabab yozilishi kerak.',
  IZOH_KERAK: '«Boshqa» sabab uchun izoh yozing.',
  ISH_BEGONA: 'Ish bu obyektning amaldagi smetasida yo‘q.',
  RESURS_BEGONA: 'Material bu ishning smetadagi materiallari orasida yo‘q.',
  NARYAD_BAJARILMAGAN: 'Naryad hali bajarilmagan — imzolab bo‘lmaydi.',
  NOM_BAND: 'Bu nomdagi faol brigada bor.',
  VERSIYA_ESKI: 'Boshqa odam o‘zgartirgan — sahifani yangilang.',
  KADR_BEGONA: 'Xodim bu kompaniyada yo‘q.',
  KEYINGI_AZOLIK_BOR: 'Bu xodimning keyingi sanadan boshlangan a’zoligi bor.',
  BRIGADA_YOPILGAN: 'Brigada yopilgan.',
  BRIGADA_BEGONA: 'Bu odam yoki brigada sizniki emas. Uni prorab yoki kadrlar xodimi o‘zgartiradi.',
  PERMISSION_DENIED: 'Bu amal uchun huquqingiz yo‘q.',
};
export const kodMatni = (code: string | undefined): string => KOD_MATNI[code ?? ''] ?? 'Saqlanmadi. Qayta urinib ko‘ring.';
