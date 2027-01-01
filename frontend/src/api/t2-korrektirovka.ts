/**
 * Korrektirovka paketi (migratsiya 20270303220000): «qurilgan, lekin smetada yo'q» ishdan qo'shimcha kelishuvgacha + F-2 ogohlantirishlari.
 * O'qish: /api/sb `korrektirovka_nomzod_v1`, `korrektirovka_ol_v1`, `f2_ogoh_v1`. Yozish: /api/sb-yoz `korrektirovka_yoz_v1` (smeta.write, idempotent, CAS).
 * Pul faqat server yadrosidan (`_t2_summa_paket_v1`); bu yerda qo'shilmaydi. Asl smeta o'zgarmaydi.
 */
import { vaqtliOqish } from './vaqtli-fetch';
import { yozAmali, type AktNatija } from './supabase';
import { summaPaket, type SummaPaket } from '../lib/summa-paket';

export type KorrektirovkaTur = 'qoshimcha' | 'zamena' | 'oshgan' | 'kamaygan' | 'yozma';
export type KorrektirovkaHolat = 'qoralama' | 'kelishuvda' | 'kelishildi' | 'bekor';
export type SababTur = 'smetada_yoq' | 'loyihada_yoq' | 'loyiha_ozgardi' | 'buyurtmachi_talabi' | 'joy_sharoiti' | 'hajm_xatosi' | 'boshqa';

export type KorrektirovkaNomzod = {
  tur: Exclude<KorrektirovkaTur, 'yozma'>; qator_id: number; kod: string | null; nom: string | null; birlik: string | null; bolim: string | null;
  smeta_hajm: number | null; yozilgan_hajm: number | null; fakt_hajm: number | null; f2_hajm: number | null; paketda: number; taklif_hajm: number | null;
  asl_qator_id: number | null; asl_nom: string | null; asl_farq_hajm: number | null; sabab: string | null; hujjat_id: number | null; hujjat_nom: string | null; aosr_soni: number;
};
export type Nomzodlar = { soni: Partial<Record<KorrektirovkaTur, number>>; cheklandi: boolean; nomzodlar: KorrektirovkaNomzod[] };

export type KorrektirovkaHisob = {
  qoshiladi: SummaPaket | null; ayriladi: SummaPaket | null; jami: SummaPaket | null;
  narxsiz_soni: number; smetasiz_soni: number; toliq: boolean; qatorlar: Record<string, { ustamasiz: number | null; narxsiz: number }>;
};
export type KorrektirovkaQator = {
  id: number; tur: KorrektirovkaTur; qator_id: number | null; asl_qator_id: number | null; asl_nom: string | null; asl_birlik: string | null; kod: string | null; nom: string; birlik: string | null; joy: string | null;
  farq_hajm: number; asl_farq_hajm: number | null; sabab_tur: SababTur; asos_matn: string | null; hujjat_id: number | null; hujjat_nom: string | null; smeta_hajm: number | null;
};
export type DsQisqa = { id: number; raqam: string | null; sana: string | null; jami_nds_bilan: number | null; holat: string };
export type Korrektirovka = {
  id: number; raqam: string; sana: string; nom: string; izoh: string | null; holat: KorrektirovkaHolat; versiya: number;
  kelishgan_kim: string | null; kelishuv_sana: string | null; kelishuv_hujjat_id: number | null; kelishuv_hujjat_nom: string | null;
  ds: DsQisqa | null; qator_soni: number; hisob: KorrektirovkaHisob; qatorlar?: KorrektirovkaQator[];
  /** Kelishilgan paketda `hisob` o'sha paytdagi (muhrlangan) summa; `asos_shartnoma_jami` — o'shandagi shartnoma summasi. */
  muhrlandi?: boolean; asos_shartnoma_jami?: number | null;
};
export type ShartnomaQism = {
  tur: 'shartnoma' | 'boshqa_shartnoma' | 'ds'; id: number; shartnoma_id: number; raqam: string | null; sana: string | null; turi?: string | null;
  jami_nds_bilan: number | null; izoh: string | null; olindi: boolean; joriy: boolean; mos: boolean;
};
export type ShartnomaQismlar = { shartnoma_id: number | null; jami_nds_bilan: number | null; boshqa_soni: number; boshqa_nds_bilan: number | null; qismlar: ShartnomaQism[] };
/** `pul_yashirin` — odamda pul ko'rish huquqi yo'q: summalar null (0 emas). */
export type KorrektirovkaRoyxat = { paketlar: Korrektirovka[]; shartnoma: ShartnomaQismlar; pul_yashirin?: boolean };

type Manba = { fayl?: string | null; hujjat?: string | null; varaq?: string | null; katak?: string | null } | null;
export type F2Ogoh =
  | ({ kod: 'SHARTNOMA_SUMMASI'; kiritilgan_qqs_bilan: number; f2_jami_qqs_bilan: number; shu_f2_qqs_bilan: number | null; farq_qqs_bilan: number; obyekt_soni: number } & ShartnomaQismlar)
  | { kod: 'BOLIM_USTAMA'; bolim_qator_id: number; bolim: string | null; turi: string; ustamasiz: number; ustamali: number; ustama: number; manba: Manba; sabab: string | null }
  | { kod: 'BOLIM_EKSPERTIZA'; bolim_qator_id: number; bolim: string | null; chegara_qqs_bilan: number; f2_jami_qqs_bilan: number; farq_qqs_bilan: number; manba: Manba }
  | { kod: 'BOLIM_OLDINGI_F2'; bolim_qator_id: number; bolim: string | null; aktlar: Array<{ akt_id: number; raqam: string | null; oy: string | null }> }
  | { kod: 'KELISHUVSIZ_ISH'; soni: number; yangi_soni: number; oshgan_soni: number; kutilmoqda_soni: number; yangi_qqs_bilan: number | null;
      qatorlar: Array<{ qator_id: number; nom: string | null; birlik: string | null; yangi: boolean; smeta_hajm: number | null; f2_jami_hajm: number | null; kelishilgan_hajm: number; ortiq_hajm: number | null; kutilmoqda_hajm: number; ustamasiz: number | null }> };
export type F2OgohJavob = { akt_id: number | null; shu_f2_qqs_bilan: number | null; ogohlar: F2Ogoh[]; tekshirilmadi: Array<{ kod: string; sabab?: string | null; soni?: number }> };

export type Javob<T> = { ok: true; natija: T } | { ok: false; code?: string; error: string };

async function ol<T>(soro: string, tana: Record<string, unknown>): Promise<Javob<T>> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro, ...tana }) });
    const j = await r.json() as { ok: boolean; code?: string; error?: string; natija?: ({ ok?: boolean; code?: string; error?: string } & T) | null };
    if (!j.ok || !j.natija || j.natija.ok !== true) return { ok: false, code: j.natija?.code ?? j.code, error: j.natija?.error ?? j.error ?? 'Ma’lumot o‘qilmadi' };
    return { ok: true, natija: j.natija };
  } catch (e) { return { ok: false, code: 'TARMOQ', error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}

const hisobTozala = (h: KorrektirovkaHisob): KorrektirovkaHisob => ({ ...h, qoshiladi: summaPaket(h?.qoshiladi), ayriladi: summaPaket(h?.ayriladi), jami: summaPaket(h?.jami), qatorlar: h?.qatorlar ?? {} });

const BOSH_SHARTNOMA: ShartnomaQismlar = { shartnoma_id: null, jami_nds_bilan: null, boshqa_soni: 0, boshqa_nds_bilan: null, qismlar: [] };

export async function nomzodlarOl(kompaniyaId: number, obyektId: number): Promise<Javob<Nomzodlar>> {
  const r = await ol<Nomzodlar>('korrektirovka_nomzod_v1', { kompaniya_id: kompaniyaId, obyekt_id: obyektId });
  return r.ok ? { ok: true, natija: { soni: r.natija.soni ?? {}, cheklandi: !!r.natija.cheklandi, nomzodlar: r.natija.nomzodlar ?? [] } } : r;
}

export async function korrektirovkaOl(kompaniyaId: number, obyektId: number, id?: number | null): Promise<Javob<KorrektirovkaRoyxat>> {
  const r = await ol<KorrektirovkaRoyxat>('korrektirovka_ol_v1', { kompaniya_id: kompaniyaId, obyekt_id: obyektId, korrektirovka_id: id ?? null });
  if (!r.ok) return r;
  return { ok: true, natija: { pul_yashirin: r.natija.pul_yashirin === true, shartnoma: { ...BOSH_SHARTNOMA, ...r.natija.shartnoma, qismlar: r.natija.shartnoma?.qismlar ?? [] }, paketlar: (r.natija.paketlar ?? []).map((k) => ({ ...k, hisob: hisobTozala(k.hisob) })) } };
}

export async function f2OgohOl(kompaniyaId: number, obyektId: number, aktId: number): Promise<Javob<F2OgohJavob>> {
  const r = await ol<F2OgohJavob>('f2_ogoh_v1', { kompaniya_id: kompaniyaId, obyekt_id: obyektId, akt_id: aktId });
  return r.ok ? { ok: true, natija: { ...r.natija, ogohlar: r.natija.ogohlar ?? [], tekshirilmadi: r.natija.tekshirilmadi ?? [] } } : r;
}

export type KorrektirovkaAmal = 'yarat' | 'sarlavha' | 'qator_qosh' | 'qator_tahrir' | 'qator_olib_tashla' | 'qator_ish' | 'qator_bogla' | 'holat' | 'ds_bogla';
export type KorrektirovkaYozNatija = AktNatija & { id?: number; raqam?: string; versiya?: number; code?: string };

export function korrektirovkaYoz(p: {
  kompaniyaId: number; obyektId: number; id?: number | null; versiya?: number | null; amal: KorrektirovkaAmal; malumot: Record<string, unknown>; operationId: string;
}): Promise<KorrektirovkaYozNatija> {
  return yozAmali({
    amal: 'korrektirovka_yoz_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, korrektirovka_id: p.id ?? null, kutilgan_versiya: p.versiya ?? null,
    korrektirovka_amal: p.amal, malumot: p.malumot, operation_id: p.operationId,
  });
}
