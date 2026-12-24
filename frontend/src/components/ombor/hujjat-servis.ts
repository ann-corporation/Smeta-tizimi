/**
 * «Hujjatdan to'ldirish» tashqi chaqiruvlari — HAMMASI mavjud yo'llar (yangi gateway yo'q):
 *  AI o'qish `/api/ai-parse` (hisobli o'ram), token narxi `t2-token`, kirim yozish `omborYoz`, takliflar/lug'at `/api/ombor-buyruq`,
 *  asl fayl `aslFaylSaqla`, smeta materiallari `t2_qator_holat`. Komponent shu interfeys orqali ishlaydi — testda soxta servis beriladi.
 */
import { omborLugatRoyxat, omborLugatTahrir, omborTaklif, omborYoz, type YozInput } from '../../api/t2-ombor';
import { omborHujjatBogla } from '../../api/t2-ombor-zayavka';
import { t2AiHujjatOqi } from '../../api/t2-ai';
import { tokenHolatOl, type TokenHolat } from '../../api/t2-token';
import { sbOqi, sbT2ObyektlarOlKomp } from '../../api/supabase';
import { t2ToliqOqi } from '../../api/t2-toliq-oqish';
import { materialVariantlari, type HolatMat } from '../../lib/xarid-avto';
import type { LugatSinonim, Nomzod } from '../../lib/ombor-moslash/lugat';
import type { SmetaMaterial } from '../../lib/hujjat-oqish/moslash';
import type { OqishNatija } from '../../lib/hujjat-oqish/turlar';

export type YozJavob = { ok: boolean; code?: string; takror?: boolean; harakatId?: number | null };
export type HujjatServis = {
  tokenHolat(kompaniyaId: number): Promise<TokenHolat | null>;
  oqi(p: { base64: string; mimeType: string; nomi: string; kompaniyaId: number }): Promise<OqishNatija>;
  nomzodlar(kompaniyaId: number, skladId: number, nom: string): Promise<Nomzod[]>;
  sinonimlar(kompaniyaId: number, skladId: number): Promise<LugatSinonim[]>;
  smeta(obyektId: number): Promise<SmetaMaterial[]>;
  obyektlar(kompaniyaId: number): Promise<{ id: number; nom: string }[]>;
  yoz(kompaniyaId: number, skladId: number, y: YozInput): Promise<YozJavob>;
  /** Kirim qatorlariga asl hujjatni bog'lash (keyin «Asl hujjat» tugmasi shu suratni ochadi). Bo'lmasa kirim baribir yozilgan. */
  bogla?(kompaniyaId: number, skladId: number, documentId: number, harakatlar: number[]): Promise<void>;
  oyren(kompaniyaId: number, skladId: number, yuk: { tur: 'material'; ibora: string; kanonik: string; birlik?: string }): Promise<void>;
};

const fayldanBase64 = (file: File) => new Promise<string>((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result)); r.onerror = () => reject(r.error);
  r.readAsDataURL(file);
});
export const faylBase64 = fayldanBase64;

export const HAQIQIY_SERVIS: HujjatServis = {
  tokenHolat: async (k) => { const r = await tokenHolatOl(k); return r.ok ? r.natija : null; },
  oqi: (p) => t2AiHujjatOqi({ base64: p.base64, mimeType: p.mimeType, nomi: p.nomi, kompaniya_id: p.kompaniyaId }),
  nomzodlar: async (k, s, nom) => {
    const r = await omborTaklif(k, s, nom, 'prixod', undefined, 8);
    // Javob chegarada tekshiriladi: ro'yxat massiv bo'lmasa — bo'sh (qator «yangi» bo'ladi, sahifa yiqilmaydi).
    if (!r.ok || !Array.isArray((r as { takliflar?: unknown }).takliflar)) return [];
    return (r as Extract<typeof r, { ok: true }>).takliflar.map((x) => ({ nomi: x.nomi, birligi: x.birligi || null, manba: 'ombor' as const, soni: x.soni, oxirgi_sana: x.oxirgi_sana, oxirgi_narx: x.narx_oxirgi }));
  },
  sinonimlar: async (k, s) => {
    const r = await omborLugatRoyxat(k, s, 'material');
    if (!r.ok || !Array.isArray((r as { qatorlar?: unknown }).qatorlar)) return [];
    return (r as Extract<typeof r, { ok: true }>).qatorlar.map((x) => ({ id: x.id, tur: x.tur, ibora_kalit: x.ibora_kalit, kanonik: x.kanonik, birlik: x.birlik }));
  },
  smeta: async (obyektId) => {
    const r = await Promise.resolve(t2ToliqOqi<HolatMat>(sbOqi, { jadval: 't2_qator_holat', filtr: `obyekt_id=eq.${obyektId}&tur=in.(mat,rs)`, ustunlar: 'qator_id,nom,birlik,kat,tur,smeta_hajm,qoldiq_hajm', limit: 50000 }, 'qator_id'));
    if (!r?.ok || r.toliq === false || !Array.isArray(r.qatorlar)) return [];
    return materialVariantlari(r.qatorlar);
  },
  obyektlar: async (k) => { const r = await sbT2ObyektlarOlKomp(k); return Array.isArray(r.qatorlar) ? r.qatorlar.map((o) => ({ id: o.id, nom: o.nom })) : []; },
  yoz: async (k, s, y) => { const r = await omborYoz(k, s, y); return { ok: r.ok === true, code: (r as { code?: string }).code, takror: (r as { takror?: boolean }).takror, harakatId: r.ok === true && Number.isSafeInteger(r.harakat_id) ? r.harakat_id : null }; },
  bogla: async (k, s, d, h) => { await omborHujjatBogla(k, s, d, h); },
  oyren: async (k, s, yuk) => { await omborLugatTahrir(k, s, { lugat_amal: 'qosh', yuk }); },
};
