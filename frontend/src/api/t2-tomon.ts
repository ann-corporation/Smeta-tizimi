/**
 * t2-tomon.ts — tomonlar aloqasi (zakazchik ↔ pudratchi va boshqalar) klienti. Shlyuz: /api/tomon.
 * Hamma ruxsat serverda (grant, rol, a'zolik); bu fayl faqat so'rov yuboradi va javobni tiplaydi.
 * Shartnoma: ops/handoff/T2_ZAKAZCHIK_TOMON_001.md.
 */
import { yangiOperationId } from './supabase';

export type AloqaHolat = 'taklif' | 'faol' | 'toxtatilgan' | 'yopilgan' | 'rad' | 'bekor';
export type TaqdimHolat = 'yuborilgan' | 'ko_rilmoqda' | 'qabul' | 'rad' | 'tuzatish' | 'qaytarilgan';

export type Aloqa = {
  id: number; holat: AloqaHolat; turi: string; nom: string | null;
  men_taklif_qildim: boolean; men_rol: string; qarshi_rol: string;
  qarshi_kompaniya_id: number | null; qarshi_nom: string; qarshi_inn: string | null;
  kod_kutilmoqda: boolean; kod_muddati: string | null;
  taklif_vaqti: string; javob_vaqti: string | null; yopish_sababi: string | null; izoh: string | null;
  berilgan_grant_soni: number; olingan_grant_soni: number; kelgan_ochiq_taqdim: number; yuborilgan_ochiq_taqdim: number;
};
export type GrantQatori = {
  id: number; resurs: string; amallar: string[]; loyiha_id?: number | null; obyekt_id?: number | null; shartnoma_id?: number | null;
  doira_nom: string | null; yaratildi: string;
};
export type Hodisa = { id: number; tur: string; matn: string | null; vaqt: string; taqdim_id?: number | null; meni: boolean; kompaniya_nom: string | null };
export type AloqaTafsilot = {
  aloqa: Pick<Aloqa, 'id' | 'holat' | 'turi' | 'nom' | 'men_rol' | 'qarshi_rol' | 'qarshi_kompaniya_id' | 'qarshi_nom' | 'taklif_vaqti' | 'javob_vaqti' | 'izoh'>;
  berilgan: GrantQatori[]; olingan: GrantQatori[]; hodisalar: Hodisa[];
};
export type TomonResurs = { kalit: string; nom: string; nom_ru: string | null; guruh: string; amallar: string[]; taqdim_mumkin: boolean; izoh: string | null };
export type TaqdimQisqa = {
  id: number; aloqa_id: number; resurs: string; nom: string; oy: string | null; summa: number | null; holat: TaqdimHolat; kelgan: boolean;
  qarshi_nom: string | null; obyekt_nom: string | null; taqdim_vaqti: string; qaror_vaqti: string | null; qaror_izoh: string | null; oldingi_taqdim_id: number | null;
  /** 20261108102000 dan keyin; eski serverda yo'q. */
  obyekt_id?: number | null; manba_jadval?: string; manba_id?: number;
};
export type TaqdimQator = { akt_qator_id?: number; qator_id: number; tartib: number; kod: string | null; nom: string | null; birlik: string | null; tur: string | null; kat: string | null; hajm: number | null; narx: number | null; summa: number | null; narx_manba: string | null;
  /** Buyurtmachi/nazorat ko‘rinishi (20270227100000): hajm kesimi va izohlar soni. Eski serverda yo‘q. */
  smeta_hajm?: number | null; oldingi_hajm?: number | null; joriy_hajm?: number | null; qoldiq_hajm?: number | null; izoh_soni?: number; izoh_ochiq?: number };
export type TaqdimTafsilot = {
  taqdim: Omit<TaqdimQisqa, 'qarshi_nom'> & {
    snapshot: Record<string, unknown>; etuvchi_nom: string | null; qabul_qiluvchi_nom: string | null; taqdim_izoh: string | null; document_id: number | null; manba_jadval?: string; manba_id?: number;
  };
  qatorlar: TaqdimQator[]; qator_jami: number; qisqartirilgan: boolean; butunlik_ok: boolean | null; hodisalar: Hodisa[];
  /** Faqat buyurtmachi darajasidagi ko‘ruvchiga: rasmiy akt jami (ustama bilan). */
  mijoz_jami?: { ustamali: number | null; qqs_bilan: number | null; narxsiz_soni: number } | null;
};
/** Rasmiy hujjatdagi ikki raqam + podval satrlari (server hisoblaydi; ichki koeffitsient/marja ko'rsatilmaydi). */
export type AktUstama = {
  /** Buyurtmachi/nazoratga server bermaydi. */
  pryamye?: number; ustamali: number; katsiz: number; narxsiz_qator: number;
  /** Ustama tarkibi bank, investor va sug'urtaga berilmaydi: kalit yo'q (20270303182000). */
  podval?: Partial<Record<'tr_mat' | 'skl_mat' | 'tr_kab' | 'itogo1' | 'prochie' | 'itogo2' | 'tr_ob' | 'zag_ob' | 'itogo3' | 'strax' | 'risk' | 'itogo4' | 'nds' | 'vsego', number | null>>;
};
/** Shartnoma muddati (20270303182000): null = shartnoma ochilmagan; tugash null = sana kiritilmagan (noma'lum). Eski serverda kalit yo'q. */
export type ObyektMuddat = { boshlanish: string | null; tugash: string | null; qolgan_kun: number | null };
/** Oxirgi obyekt fotolari: null = pudratchi ochmagan; soni 0 = hali foto yo'q. hujjatlar — ko'pi bilan 4 ta hujjat id, yangisi oldin. */
export type ObyektFotoXulosa = { soni: number; oxirgi_sana: string | null; hujjatlar: number[] };
export type ZakazchikObyekt = {
  aloqa_id: number; qarshi_kompaniya_id: number; qarshi_nom: string; qarshi_rol: string; obyekt_id: number; obyekt_nom: string;
  shartnoma: { raqam: string; nom: string | null; summa_bez_nds: number | null; jami_nds_bilan: number | null } | null;
  f2: { soni: number; jami: number | null; oxirgi_oy: string | null; royxat: Array<{ akt_id: number; raqam: string | null; oy: string | null; jami: number | null; ustama?: AktUstama }>; ustama_jami?: AktUstama | null } | null;
  kutayotgan_taqdim: number;
  muddat?: ObyektMuddat | null; foto?: ObyektFotoXulosa | null;
  /** Buyurtmachi tayinlagan texnadzor (vakolat): aloqa_id — buyurtmachi bilan aloqa, qarshi — pudratchi. */
  vakil?: boolean; nomidan_kompaniya_id?: number; nomidan_nom?: string;
};

export type TomonJavob<T> = { ok: true; natija: T } | { ok: false; error: string; code?: string; band?: number };
type Xom = { ok?: boolean; natija?: unknown; error?: string; code?: string } & Record<string, unknown>;

async function chaqir(url: string, init?: RequestInit): Promise<Xom> {
  try {
    const r = await fetch(url, init);
    const matn = await r.text();
    try { return JSON.parse(matn) as Xom; } catch { return { ok: false, error: `Server javob bermadi (HTTP ${r.status})` }; }
  } catch (e) { return { ok: false, error: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
}

/** O'qish: massiv javoblar `natija` da; obyekt javoblar (ok bilan) to'g'ridan. */
export async function tomonOqi<T>(bolim: string, kompaniyaId: number, params: Record<string, string | number | null | undefined> = {}): Promise<TomonJavob<T>> {
  const q = new URLSearchParams({ bolim, kompaniya_id: String(kompaniyaId) });
  for (const [k, v] of Object.entries(params)) if (v != null && v !== '') q.set(k, String(v));
  const d = await chaqir('/api/tomon?' + q.toString(), { credentials: 'same-origin' } as RequestInit);
  if (d.ok === false) return { ok: false, error: d.error || 'Xato', code: d.code };
  const natija = 'natija' in d ? d.natija : d;
  const tekshir = TOMON_SHAKL[bolim];
  if (tekshir && !tekshir(natija, params)) return { ok: false, error: 'Server javobi noto‘g‘ri' };
  return { ok: true, natija: natija as T };
}

const _obj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const _arr = (x: unknown) => Array.isArray(x);
const _kalit = (...k: string[]) => (n: unknown) => _obj(n) && k.every((x) => _arr(n[x]));
/**
 * Chegara tekshiruvi (qoida 16): sahifa massiv sifatida ishlatadigan maydonlar. Shakl noto'g'ri bo'lsa
 * (masalan faqat `{ ok: true }`) sahifa yiqilmaydi — oddiy `{ ok:false, error }` qaytadi. Ixtiyoriy maydonlar tekshirilmaydi.
 */
export const TOMON_SHAKL: Record<string, (n: unknown, p: Record<string, unknown>) => boolean> = {
  aloqalar: _arr, resurslar: _arr, taqdimlar: _arr, obyektlar: _arr, murojaatlar: _arr, murojaat_turlari: _arr, tolovlar: _arr, tekshiruvlar: _arr, ichki_navbat: _arr,
  aloqa: (n) => _kalit('berilgan', 'olingan', 'hodisalar')(n),
  // Ikki shakl: taqdim_id bilan — bitta hujjat bosqichlari; usiz — men yuborgan ochiq hujjatlar.
  yol: (n, p) => (p.taqdim_id != null ? _kalit('bosqichlar')(n) && _obj((n as Record<string, unknown>).navbat) : _kalit('qatorlar')(n)),
  taqdim: (n) => _kalit('qatorlar', 'hodisalar')(n) && _obj((n as Record<string, unknown>).taqdim),
  murojaat: (n) => _kalit('hujjatlar', 'hodisalar')(n) && _obj((n as Record<string, unknown>).murojaat),
  bugun: (n) => _kalit('obyektlar')(n) && _obj((n as Record<string, unknown>).kutayotgan),
  izohlar: _kalit('izohlar'),
  nazorat_tayinlar: _kalit('bergan', 'olgan', 'xodimlar', 'kim_tekshiradi'),
  tomon_qidir: _kalit('odamlar', 'tashkilotlar'),
  katalog: _kalit('qatorlar'),
  hamkorlar: _kalit('aloqalar'),
  tomon_profil: (n) => _obj(n) && _kalit('yonalishlar')(n.profil),
  faoliyat: _kalit('yonalishlar', 'faoliyat'),
  nazorat_uy: (n) => _kalit('obyektlar')(n) && _obj((n as Record<string, unknown>).jami),
  tekshiruv: (n) => _kalit('fotolar', 'predpisaniyalar')(n) && _obj((n as Record<string, unknown>).tekshiruv),
  aosr_korik: _kalit('protokollar', 'fotolar', 'ishlar'),
  f2_tekshiruv: (n) => _kalit('muammolar')(n) && _obj((n as Record<string, unknown>).xulosa),
  aosr_qamrov: (n) => _kalit('qatorlar')(n) && _obj((n as Record<string, unknown>).xulosa),
  aosr_remarklar: _kalit('remarklar'),
  nazorat_aosr_stol: _kalit('qatorlar'), // jami SQL da har doim bor, lekin davlat pasporti faqat qatorlar o'qiydi (NazoratAosrStoli jami ni o'zi tekshiradi)
  eslatmalar: _kalit('eslatmalar'),
  hajm: (n) => _kalit('qatorlar')(n) && ['ruxsat', 'xulosa'].every((k) => _obj((n as Record<string, unknown>)[k])),
  sverka: (n) => _obj(n) && ['pudratchi', 'buyurtmachi'].every((k) => _obj(n[k])) && ['aktlar', 'tolovlar', 'forma3'].every((k) => n[k] === null || _arr(n[k])),
  f2_eslatma_bayroq: _kalit('eslatmalar'),
  planyorkalar: _kalit('qatorlar'),
  planyorka: (n) => _kalit('tomonlar', 'bandlar', 'oldingi')(n) && _obj((n as Record<string, unknown>).bayon),
  planyorka_tanlov: _kalit('tomonlar'),
  imzochilar: _kalit('imzochilar'),
  sub_ishlarim: _kalit('ishlar'),
  sub_boshqaruv: _kalit('topshiriqlar'),
  sub_aktlar: _kalit('aktlar'),
  sub_tolov: _kalit('aktlar'),
  sub_akt: (n) => _kalit('qatorlar', 'hodisalar')(n) && _obj((n as Record<string, unknown>).akt),
  sub_oy_xulosa: _kalit('aktlar', 'subpudratchilar'),
  // Ikki shakl: ro'yxat (parametrsiz) yoki bitta ijara tafsiloti (ijara_id bilan).
  texnika_ijaralar: (n, p) => (p.ijara_id != null ? _kalit('kunlar', 'aktlar')(n) && _obj((n as Record<string, unknown>).ijara) : _kalit('ijaralar')(n)),
  // Ikki shakl: sub_akt_id bilan — bitta aktning qatorlari; usiz — aktlar ro'yxati.
  sub_kun_navbat: (n, p) => (p.sub_akt_id != null ? _kalit('qatorlar')(n) : _kalit('aktlar')(n)),
};

export async function tomonYoz<T = Record<string, unknown>>(amal: string, kompaniyaId: number, yuk: Record<string, unknown> = {}): Promise<TomonJavob<T>> {
  const d = await chaqir('/api/tomon', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amal, kompaniya_id: kompaniyaId, ...yuk }) } as RequestInit);
  if (d.ok === false) return { ok: false, error: d.error || 'Xato', code: d.code, ...(typeof d.band === 'number' ? { band: d.band } : {}) };
  return { ok: true, natija: d as unknown as T };
}

/**
 * Chegara tekshiruvi: kutilgan ro'yxat massiv bo'lmasa (masalan server faqat `{ ok: true }` qaytarsa) — oddiy xato javob,
 * sahifa `natija.xxx.map` da qulamaydi. `kalitlar` — natija ichidagi massiv maydonlari; bo'sh bo'lsa natijaning o'zi massiv.
 */
export async function royxatTekshir<T>(p: Promise<TomonJavob<T>>, ...kalitlar: string[]): Promise<TomonJavob<T>> {
  const r = await p;
  if (!r.ok) return r;
  const n = r.natija as unknown;
  if (kalitlar.length === 0) return Array.isArray(n) ? r : { ok: false, error: 'Server javobi noto‘g‘ri: ro‘yxat kutilgan edi' };
  const obj = n && typeof n === 'object' ? (n as Record<string, unknown>) : null;
  for (const k of kalitlar) if (!obj || !Array.isArray(obj[k])) return { ok: false, error: `Server javobi noto‘g‘ri: «${k}» ro‘yxati yo‘q` };
  return r;
}

export const aloqalarOl = (k: number) => royxatTekshir(tomonOqi<Aloqa[]>('aloqalar', k));
export const aloqaTafsilotOl = (k: number, aloqaId: number) => tomonOqi<AloqaTafsilot>('aloqa', k, { aloqa_id: aloqaId });
export const resurslarOl = (k: number) => tomonOqi<TomonResurs[]>('resurslar', k);
export const taqdimlarOl = (k: number, p: { yonalish?: 'kelgan' | 'yuborilgan'; holat?: string; aloqaId?: number } = {}) =>
  tomonOqi<TaqdimQisqa[]>('taqdimlar', k, { yonalish: p.yonalish, holat: p.holat, aloqa_id: p.aloqaId });
export const taqdimTafsilotOl = (k: number, taqdimId: number) => tomonOqi<TaqdimTafsilot>('taqdim', k, { taqdim_id: taqdimId });
/** Standart — tez ro'yxat (ustamali podvalsiz). tafsil (bitta obyekt) — har aktning ustamali podvali bilan to'liq (faqat obyekt sahifasi). */
export const zakazchikObyektlarOl = (k: number, tafsil?: { obyektId: number }) =>
  tomonOqi<ZakazchikObyekt[]>('obyektlar', k, tafsil ? { obyekt_id: tafsil.obyektId, ustama: 1 } : {});
export const kompaniyaQidir = (k: number, inn: string) => tomonOqi<{ topildi: boolean; kompaniya?: { id: number; nom: string; inn: string } }>('qidir', k, { inn });

export const taklifYubor = (k: number, p: { qabulKompaniyaId?: number | null; qabulInn?: string; qabulNom?: string; taklifRol: string; qabulRol: string; turi?: string; nom?: string; izoh?: string }) =>
  tomonYoz<{ id: number; holat: AloqaHolat; kod_kerak: boolean; kod?: string; qayta?: boolean }>('taklif', k, {
    qabul_kompaniya_id: p.qabulKompaniyaId ?? null, qabul_inn: p.qabulInn || null, qabul_nom: p.qabulNom || null,
    taklif_rol: p.taklifRol, qabul_rol: p.qabulRol, turi: p.turi || 'shartnoma', nom: p.nom || null, izoh: p.izoh || null, operation_id: yangiOperationId(),
  });
export const taklifgaJavob = (k: number, aloqaId: number, qaror: 'qabul' | 'rad', izoh?: string) => tomonYoz('javob', k, { aloqa_id: aloqaId, qaror, izoh: izoh || null });
export const kodBilanQabul = (k: number, kod: string) => tomonYoz<{ id: number; holat: AloqaHolat; ulashish?: boolean; nom?: string | null }>('kod_qabul', k, { kod });

/* ───── T5: obyektni havola bilan ulashish (Telegram modeli) ───── */
export type UlashResurs = 'shartnoma_xulosa' | 'f2';
export type Ulash = {
  aloqa_id: number; holat: 'taklif' | 'faol'; yaratildi: string; kod_muddati: string | null; qabul_vaqti: string | null;
  oluvchi: { id: number; nom: string; turi: 'shaxsiy' | 'tashkilot' | null } | null; resurslar: string[] | null;
};
export const obyektUlashlari = async (k: number, obyektId: number): Promise<TomonJavob<Ulash[]>> => {
  const r = await tomonOqi<{ ulashlar?: Ulash[] }>('ulashlar', k, { obyekt_id: obyektId });
  return r.ok ? { ok: true, natija: r.natija.ulashlar ?? [] } : r;
};
export const obyektniUlash = (k: number, obyektId: number, resurslar: UlashResurs[], izoh?: string) =>
  tomonYoz<{ id: number; kod?: string; resurslar: string[] }>('ulash', k, { obyekt_id: obyektId, resurslar, izoh: izoh || null });
/** Ulashish havolasi: ochiq kod faqat URL ichida, serverga faqat xesh boradi. */
export const ulashHavolasi = (kod: string, origin = typeof window === 'undefined' ? '' : window.location.origin) => `${origin}/ulash/${encodeURIComponent(kod)}`;
export const aloqaHolati = (k: number, aloqaId: number, harakat: 'toxtatish' | 'davom' | 'yopish' | 'bekor', sabab?: string) => tomonYoz('holat', k, { aloqa_id: aloqaId, harakat, sabab: sabab || null });
export type GrantKirish = { resurs: string; amallar: string[]; obyekt_id?: number; loyiha_id?: number; shartnoma_id?: number };
export const grantSaqla = (k: number, aloqaId: number, grantlar: GrantKirish[]) => tomonYoz<{ saqlandi: number }>('grant_saqla', k, { aloqa_id: aloqaId, grantlar });
export const grantBekor = (k: number, grantId: number) => tomonYoz('grant_bekor', k, { grant_id: grantId });
export const taqdimYubor = (k: number, aloqaId: number, resurs: string, manbaId: number, izoh?: string) =>
  tomonYoz<{ id: number; holat: TaqdimHolat }>('taqdim_yarat', k, { aloqa_id: aloqaId, resurs, manba_id: manbaId, izoh: izoh || null, operation_id: yangiOperationId() });
export const taqdimQarori = (k: number, taqdimId: number, qaror: 'korilmoqda' | 'qabul' | 'rad' | 'tuzatish', izoh?: string) => tomonYoz('qaror', k, { taqdim_id: taqdimId, qaror, izoh: izoh || null });
export const taqdimniQaytar = (k: number, taqdimId: number, sabab?: string) => tomonYoz('taqdim_qaytar', k, { taqdim_id: taqdimId, sabab: sabab || null });
export const izohYoz = (k: number, p: { aloqaId?: number; taqdimId?: number; matn: string }) => tomonYoz('izoh', k, { aloqa_id: p.aloqaId ?? null, taqdim_id: p.taqdimId ?? null, matn: p.matn });

/* ───── Murojaat (remark / predpisaniya / sinov so'rovi …): bitta mexanizm hamma tomonlar uchun ───── */
export type MurojaatHolat = 'qoralama' | 'ochiq' | 'bajarildi' | 'yopildi' | 'bekor';
export type Muhimlik = 'past' | 'oddiy' | 'yuqori' | 'kritik';
export type MurojaatTuri = { kalit: string; nom: string; nom_ru: string | null };
export type MurojaatQisqa = {
  id: number; aloqa_id: number; turi: string; sarlavha: string; muhimlik: Muhimlik; muddat: string | null; holat: MurojaatHolat; raund: number;
  menga: boolean; qarshi_nom: string | null; obyekt_nom: string | null; yaratildi: string; yangilandi: string; kechikkan: boolean;
};
export type MurojaatTafsilot = {
  murojaat: Omit<MurojaatQisqa, 'qarshi_nom' | 'yangilandi' | 'kechikkan'> & {
    matn: string | null; joy: string | null; men_beruvchiman: boolean; beruvchi_nom: string | null; ijrochi_nom: string | null;
    javob_matn: string | null; javob_vaqti: string | null; yopish_izoh: string | null;
  };
  hujjatlar: Array<{ document_id: number; raund: number; vaqt: string; men_biriktirdim: boolean; kompaniya_nom: string | null; fayl: string | null; mime: string | null; olcham: number | null }>;
  hodisalar: Hodisa[];
};

export const murojaatlarOl = (k: number, p: { yonalish?: 'menga' | 'mendan'; holat?: string; aloqaId?: number } = {}) =>
  tomonOqi<MurojaatQisqa[]>('murojaatlar', k, { yonalish: p.yonalish, holat: p.holat, aloqa_id: p.aloqaId });
export const murojaatTafsilotOl = (k: number, id: number) => tomonOqi<MurojaatTafsilot>('murojaat', k, { murojaat_id: id });
export const murojaatTurlariOl = (k: number) => tomonOqi<MurojaatTuri[]>('murojaat_turlari', k);
export const murojaatYarat = (k: number, p: { aloqaId: number; turi: string; sarlavha: string; matn?: string; muhimlik?: Muhimlik; muddat?: string; obyektId?: number | null; joy?: string }) =>
  tomonYoz<{ id: number; holat: MurojaatHolat }>('murojaat_yarat', k, {
    aloqa_id: p.aloqaId, turi: p.turi, sarlavha: p.sarlavha, matn: p.matn || null, muhimlik: p.muhimlik || 'oddiy', muddat: p.muddat || null,
    obyekt_id: p.obyektId ?? null, joy: p.joy || null, operation_id: yangiOperationId(),
  });
export const murojaatJavob = (k: number, id: number, matn: string, documentIds: number[] = []) => tomonYoz<{ dalil_soni: number }>('murojaat_javob', k, { murojaat_id: id, matn, document_ids: documentIds });
export const murojaatHujjat = (k: number, id: number, documentId: number) => tomonYoz('murojaat_hujjat', k, { murojaat_id: id, document_id: documentId });
export const murojaatQarori = (k: number, id: number, qaror: 'tasdiqlash' | 'yopish' | 'qayta_ochish', izoh?: string) => tomonYoz('murojaat_qaror', k, { murojaat_id: id, qaror, izoh: izoh || null });
export const murojaatBekor = (k: number, id: number, sabab?: string) => tomonYoz('murojaat_bekor', k, { murojaat_id: id, sabab: sabab || null });

/* ───── Buyurtmachi «Bugun»: portfel + F3 bo'yicha to'lov xabari ───── */
/** Pul: smeta/fakt/F2 QQS siz (ustamasiz), shartnoma/F3/to'lov QQS bilan. null = noma'lum yoki ruxsat yo'q (0 emas). */
export type BugunPaket = { qqs_bilan: number | null; ustamali: number | null; ustamasiz: number | null; narxsiz_soni: number; qator_soni: number };
export type BugunObyekt = {
  aloqa_id: number; qarshi_kompaniya_id: number; qarshi_nom: string; obyekt_id: number; obyekt_nom: string;
  shartnoma_id: number | null; shartnoma_raqam: string | null; shartnoma_summa: number | null;
  /** Smeta / fakt / F2: yagona hisob yadrosi paketi (pudratchi ko'radigan raqam bilan bir xil). null = ruxsat yo'q yoki ma'lumot yo'q. */
  smeta: BugunPaket | null;
  fakt: BugunPaket | null;
  /** qabul_qqs — buyurtmachi qabul qilgan (platformada yoki imzolangan F-3) F2, QQS bilan; eski serverda kalit yo'q. */
  f2: ({ soni: number; oxirgi_oy: string | null; qabul_qqs?: number | null; qabul_belgisiz?: boolean } & Partial<BugunPaket>) | null;
  f3: { soni: number; summa: number | null; oxirgi_sana: string | null } | null;
  tolangan: { soni: number; summa: number | null; oxirgi_sana: string | null } | null;
  /** Qabul qilingan F2 − to'langan (QQS bilan); ruxsat yo'q yoki noma'lum bo'lsa null. Eski serverda: F3 − to'langan. */
  qarz: number | null;
  xabar_kutilmoqda: number; kutayotgan_taqdim: number; ochiq_murojaat: number;
  muddat?: ObyektMuddat | null; foto?: ObyektFotoXulosa | null;
};
export type BugunKutayotgan = {
  taqdim: Record<string, number>; murojaat_menga_ochiq: number; murojaat_tekshiruv: number; murojaat_kechikkan: number; tolov_xabar_kutilmoqda: number;
};
/** pul_korinadi: false — a'zoning O'ZIDA pul ko'rish huquqi yo'q, hamma summa null (soni va sanalar qoladi). Kalit yo'q — eski server. */
export type Bugun = { obyektlar: BugunObyekt[]; kutayotgan: BugunKutayotgan; sana: string; pul_korinadi?: boolean };
export type TolovXabari = {
  id: number; aloqa_id: number; obyekt_id: number; obyekt_nom: string | null; qarshi_nom: string | null; summa: number | null; summa_yashirin?: boolean; sana: string;
  hujjat_raqam: string | null; izoh: string | null; holat: 'xabar' | 'tasdiqlangan' | 'rad' | 'bekor'; forma3_id: number | null; forma3_raqam: string | null;
  kelgan: boolean; qaror_izoh: string | null; qaror_vaqti: string | null; yaratildi: string;
};
export const bugunOl = (k: number) => tomonOqi<Bugun>('bugun', k);

/** Buyurtmachi qator hajmlari (20270302150000). Ruxsat berilmagan ustun null. Narx/summa yo'q. */
export type HajmQator = { qator_id: number; tartib: number | null; kod: string | null; nom: string | null; birlik: string | null; bolim: string | null;
  smeta_hajm: number | null; oldingi_hajm: number | null; joriy_hajm: number | null; fakt_hajm: number | null;
  aosr: number[]; murojaat: Array<{ id: number; turi: string; meniki: boolean }> };
export type HajmJavob = { ruxsat: { smeta: boolean; f2: boolean; fakt: boolean }; xulosa: { jami: number; boshlangan: number | null; tugagan: number | null };
  joriy_akt: { akt_id: number; raqam: string | null; oy: string | null } | null; akt_soni: number; qatorlar: HajmQator[]; offset: number; limit: number };
export const hajmOl = (k: number, aloqaId: number, obyektId: number, offset = 0) => tomonOqi<HajmJavob>('hajm', k, { aloqa_id: aloqaId, obyekt_id: obyektId, offset });
export type SverkaJavob = {
  /** false — `Bugun.pul_korinadi` bilan bir xil. */
  pul_korinadi?: boolean;
  aktlar: Array<{ akt_id: number; raqam: string | null; oy: string | null; obyekt_nom: string; qqs_bilan: number | null; taqdim_holat: string | null }> | null;
  tolovlar: Array<{ sana: string | null; summa: number | null; tur: string | null; raqam: string | null }> | null;
  forma3: Array<{ sana: string | null; summa: number | null }> | null;
  obyekt_soni: number; shartnoma: { raqam: string | null; sana: string | null } | null;
  pudratchi: { nom: string | null; inn: string | null }; buyurtmachi: { nom: string | null; inn: string | null } };
export const sverkaOl = (k: number, aloqaId: number, obyektId: number) => tomonOqi<SverkaJavob>('sverka', k, { aloqa_id: aloqaId, obyekt_id: obyektId });
/** To'lov chegarasi (20270212010400): rad etmaydi, faqat ogohlantiradi. Kalit yo'q = jim; solishtirib_bolmadi = jami NULL (0 emas). */
export type TolovOgohlantirish = {
  oshiq?: { asos: string; jami_qqs_bilan: number; oldingi_tolangan: number; yangi: number; qoldiq_oldin: number; ortiqcha: number; xabar: string };
  dublikat?: { id: number; xabar: string };
  solishtirib_bolmadi?: boolean; sabab?: string;
};
/** 20270212010500: partiyaviy yozuv (sverka importi) yig'masi: soni = oshiq/dublikat qatorlar, qatorlar = dastlabki 5, solishtirib_bolmadi = jami noma'lum qatorlar soni. */
export type TolovYigmaOgoh = { soni: number; qatorlar: { i: number; id: number; ogohlantirish: TolovOgohlantirish }[]; solishtirib_bolmadi?: number };
export const tolovXabarlariOl = (k: number, p: { yonalish?: 'menga' | 'mendan'; holat?: string } = {}) => tomonOqi<TolovXabari[]>('tolovlar', k, { yonalish: p.yonalish, holat: p.holat });
export const tolovXabarYoz = (k: number, p: { obyektId: number; summa: number; sana: string; forma3Id?: number | null; hujjatRaqam?: string; izoh?: string }) =>
  tomonYoz<{ id: number; holat: string; ogohlantirish?: TolovOgohlantirish }>('tolov_xabar', k, { obyekt_id: p.obyektId, summa: p.summa, sana: p.sana, forma3_id: p.forma3Id ?? null, hujjat_raqam: p.hujjatRaqam || null, izoh: p.izoh || null, operation_id: yangiOperationId() });
export const tolovXabarBekor = (k: number, tolovId: number) => tomonYoz('tolov_xabar_bekor', k, { tolov_id: tolovId });
export const tolovXabarQarori = (k: number, tolovId: number, qaror: 'tasdiq' | 'rad', izoh?: string) =>
  tomonYoz<{ id?: number; holat?: string; tolov_id?: number | null; ogohlantirish?: TolovOgohlantirish }>('tolov_qaror', k, { tolov_id: tolovId, qaror, izoh: izoh || null });

/* ───── Qator izohi (P4 t2_izoh): taqdim qilingan F2 aktning har qatoriga ───── */
export type QatorIzoh = {
  id: number; manba_jadval: string; manba_id: number; ota_izoh_id: number | null; matn: string; holat: 'faol' | 'hal_qilingan'; versiya: number;
  yaratildi: string; meniki: boolean; ichki: boolean; kompaniya_nom: string | null;
};
const IZOH_XATO: Record<string, string> = { RUXSAT_YOQ: 'Bu qatorga izoh yozishga ruxsat yo‘q', VERSIYA_ESKI: 'Izoh o‘zgargan - sahifani yangilang', MANBA_QOLLANMAYDI: 'Bu turdagi manbaga izoh hali yoqilmagan', OTA_IZOH_YOQ: 'Javob beriladigan izoh topilmadi', MATN_NOTOGRI: 'Izoh matni 1–4000 belgi' };
function izohXatosi<T>(r: TomonJavob<T>): TomonJavob<T> { return r.ok ? r : { ...r, error: (r.code && IZOH_XATO[r.code]) || r.error }; }
/** Akt bo'yicha barcha qator izohlari (ichki izohlar faqat yozuvchi tenantga ko'rinadi - serverda). */
export const qatorIzohlariOl = async (k: number, aktId: number, aloqaId?: number | null) =>
  izohXatosi(await tomonOqi<{ izohlar: QatorIzoh[] }>('izohlar', k, { akt_id: aktId, aloqa_id: aloqaId }));
export const qatorIzohYoz = async (k: number, p: { aloqaId?: number | null; aktQatorId: number; matn: string; otaIzohId?: number | null }) =>
  izohXatosi(await tomonYoz<{ id: number; versiya: number }>('qator_izoh', k, { aloqa_id: p.aloqaId ?? null, manba_jadval: 't2_akt_qator', manba_id: p.aktQatorId, matn: p.matn, ota_izoh_id: p.otaIzohId ?? null, operation_id: yangiOperationId() }));
export const qatorIzohHal = async (k: number, izohId: number, versiya: number, hal: boolean) =>
  izohXatosi(await tomonYoz<{ versiya: number }>('qator_izoh_hal', k, { izoh_id: izohId, versiya, hal, operation_id: yangiOperationId() }));

/* ── Texnik nazorat = funksiya: buyurtmachi xodimi / vakil / ichki / mustaqil ── */
export type NazoratBoglanishTuri = 'vakil' | 'xodim' | 'mustaqil';
export type NazoratTayinlar = {
  bergan: Array<{ id: number; vakil_kompaniya_id: number; vakil_nom: string; obyekt_id: number; obyekt_nom: string; resurslar: string[]; amallar: string[]; aloqa_id: number; boglanish_turi: 'vakil' }>;
  olgan: Array<{ id: number; nomidan_kompaniya_id: number; nomidan_nom: string; obyekt_id: number; obyekt_nom: string; resurslar: string[]; amallar: string[]; boglanish_turi: 'vakil' }>;
  xodimlar: Array<{ id: number; obyekt_id: number; obyekt_nom: string; foydalanuvchi_id: number; ism: string | null; boglanish_turi: 'xodim' }>;
  kim_tekshiradi: Array<{ obyekt_id: number; obyekt_nom: string; nomidan_nom: string; vakil_nom: string; amallar: string[]; boglanish_turi: 'vakil' }>;
};
export type NazoratSozlama = { ichki_majburiy: boolean; texnik_bosqich: 'avto' | 'ha' | 'yoq' };
export type IchkiNavbat = Array<{ id: number; resurs: string; manba_id: number; izoh: string | null; vaqt: string }>;
export const nazoratTayinlarOl = (k: number) => tomonOqi<NazoratTayinlar>('nazorat_tayinlar', k);
export const nazoratSozlamaOl = (k: number) => tomonOqi<NazoratSozlama>('nazorat_sozlama', k);
export const ichkiNavbatOl = (k: number) => tomonOqi<IchkiNavbat>('ichki_navbat', k);
export const nazoratSozlamaSaqla = (k: number, p: { ichkiMajburiy?: boolean; texnikBosqich?: 'avto' | 'ha' | 'yoq' }) =>
  tomonYoz('nazorat_sozlama_saqla', k, { ichki_majburiy: p.ichkiMajburiy, texnik_bosqich: p.texnikBosqich, operation_id: yangiOperationId() });
export const nazoratTayinla = (k: number, obyektId: number, foydalanuvchiId: number) => tomonYoz('tayinlash', k, { obyekt_id: obyektId, foydalanuvchi_id: foydalanuvchiId, operation_id: yangiOperationId() });
export const nazoratTayinBekor = (k: number, id: number) => tomonYoz('tayinlash_bekor', k, { id });
export const vakolatBer = (k: number, p: { aloqaId: number; obyektId: number; resurslar: string[]; amallar: string[] }) =>
  tomonYoz('vakolat_ber', k, { aloqa_id: p.aloqaId, obyekt_id: p.obyektId, resurslar: p.resurslar, amallar: p.amallar, operation_id: yangiOperationId() });
export const vakolatBekor = (k: number, id: number) => tomonYoz('vakolat_bekor', k, { id });
export const ichkiQaror = (k: number, resurs: string, manbaId: number, qaror: 'qabul' | 'tuzatish' | 'rad', izoh?: string) =>
  tomonYoz('ichki_qaror', k, { resurs, manba_id: manbaId, qaror, izoh: izoh || null, operation_id: yangiOperationId() });