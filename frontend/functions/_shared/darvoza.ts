/**
 * Darvoza (qorovul) va oddiy ishchi amallari — sof qism: amal → RPC, ruxsat, kirish tozalash (20270220100000_t2_darvoza_v1, 20270303201000_t2_darvoza_sozlama_qabul_v1).
 * Yakuniy tekshiruv har doim RPC ichida: a'zolik, capability va obyekt doirasi. Bu yerda faqat ortiqcha kalit va noto'g'ri shakl to'xtatiladi.
 */
import { operationIdYaroqli } from './yuk-tashish';

type So = Record<string, unknown>;
export const DARVOZA_AMALLAR: Readonly<Record<string, { rpc: string; zaxira?: string; yozish: boolean; ruxsat: string; kalit: readonly string[] }>> = {
  /* v2 (20270303201000) hali qo'llanmagan bazada — v1: ekran avvalgidek ishlaydi. */
  holat: { rpc: 't2_dv_holat_v2', zaxira: 't2_dv_holat_v1', yozish: false, ruxsat: 'company.read', kalit: ['kun'] },
  /* Darvozadan kirgan, qabul qilinmagan mashinalar: kirim yoza oladigan odamga; faqat o'qiydi. */
  qabul: { rpc: 't2_dv_qabul_v1', yozish: false, ruxsat: 'warehouse.receive|warehouse.write|document.write', kalit: [] },
  men: { rpc: 't2_ishchi_men_v1', yozish: false, ruxsat: 'self.work.read', kalit: [] },
  /* Qorovul — hammasi; ishchi (self.work.read) — faqat o'z obyekti bo'yicha «hodisa» (RPC tekshiradi). */
  yoz: { rpc: 't2_dv_yoz_v1', yozish: true, ruxsat: 'gate.write|self.work.read', kalit: ['tur', 'vaqt', 'raqam', 'ism', 'soni', 'matn', 'manba_tur', 'manba_id', 'bog_operation_id', 'foto_r2', 'foto_sha256'] },
  /* Ishchi: o'z xavf xabarlari ko'rildimi, «bu kun noto'g'ri» va tabel yurituvchining javobi (20270303204000). Tabelni bu amallar o'zgartirmaydi. */
  xabarlarim: { rpc: 't2_ishchi_xabarlarim_v1', yozish: false, ruxsat: 'self.work.read', kalit: [] },
  kun_xato: { rpc: 't2_ishchi_kun_xato_v1', yozish: true, ruxsat: 'self.work.read', kalit: ['sana', 'matn'] },
  kun_xabarlar: { rpc: 't2_hr_kun_xabarlar_v1', yozish: false, ruxsat: 'hr.tabel.write', kalit: [] },
  kun_xabar_yop: { rpc: 't2_hr_kun_xabar_yop_v1', yozish: true, ruxsat: 'hr.tabel.write', kalit: ['id', 'holat', 'javob'] },
  propusk: { rpc: 't2_dv_ruxsat_v1', yozish: true, ruxsat: 'control.company.write|object.write|warehouse.write|logistics.dispatch', kalit: ['bekor_id', 'tur', 'matn', 'ism', 'raqam', 'kun'] },
  biriktir: { rpc: 't2_dv_biriktir_v1', yozish: true, ruxsat: 'control.company.write|object.write', kalit: ['foydalanuvchi_id', 'bor'] },
  sozlama: { rpc: 't2_dv_sozlama_yoz_v1', yozish: true, ruxsat: 'control.company.write|object.write', kalit: ['faol', 'boshi', 'oxiri', 'oraliq'] },
};
const amalOl = (a: unknown) => (typeof a === 'string' && Object.prototype.hasOwnProperty.call(DARVOZA_AMALLAR, a) ? DARVOZA_AMALLAR[a] : null);
/** Middleware uchun; noma'lum amal — boshqaruv ruxsati (yopiq). */
export const darvozaRuxsat = (amal: unknown): string => amalOl(amal)?.ruxsat ?? 'control.company.write';

const id = (v: unknown): number | null => { const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d{1,15}$/.test(v) ? Number(v) : NaN; return Number.isSafeInteger(n) && n > 0 ? n : null; };
/** Foto kaliti doim shu odamning prefiksida: begona rasmni yozuvga ulab bo'lmaydi. */
export const darvozaFotoPrefiks = (actorId: number) => `dv/u${actorId}/`;

/** Telefon soati shuncha adashgan bo'lsagina tuzatiladi (tarmoq kechikishi tuzatish emas). */
export const SOAT_FARQI_MS = 2 * 60_000;
/** Telefon soati adashgan bo'lsa voqea vaqti server soatiga keltiriladi: so'rov ketgan paytdagi telefon vaqti (`telefon_vaqt`) bilan farq bo'yicha. */
function vaqtTuzat(vaqt: unknown, telefon: unknown, hozir: number): string | null {
  const v = typeof vaqt === 'string' ? Date.parse(vaqt) : NaN; const f = hozir - (typeof telefon === 'string' ? Date.parse(telefon) : NaN);
  return Number.isFinite(v) && Number.isFinite(f) && Math.abs(f) > SOAT_FARQI_MS ? new Date(Math.min(v + f, hozir)).toISOString() : null;
}

export function darvozaRpc(so: So, actorId: number, hozir: number = Date.now()): { ok: true; rpc: string; zaxira?: string; body: So } | { ok: false; code: string } {
  const a = amalOl(so.amal);
  if (!a) return { ok: false, code: 'AMAL_NOMA_LUM' };
  const kid = id(so.kompaniya_id);
  if (kid == null) return { ok: false, code: 'KOMPANIYA_KERAK' };
  const kirish = so.data && typeof so.data === 'object' && !Array.isArray(so.data) ? so.data as So : {};
  const data: So = {};
  for (const k of a.kalit) { const v = kirish[k]; if (v == null || (typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean')) continue; data[k] = typeof v === 'string' ? v.slice(0, 600) : v; }
  /* Obyekt faqat yuqori darajadan olinadi: middleware uning kompaniyasini shu kalit bo'yicha tekshiradi. */
  if (so.obyekt_id != null) { const o = id(so.obyekt_id); if (o == null) return { ok: false, code: 'OBYEKT_KERAK' }; data.obyekt_id = o; }
  if (data.foto_r2 != null && !String(data.foto_r2).startsWith(darvozaFotoPrefiks(actorId))) return { ok: false, code: 'FOTO_INVALID' };
  if (data.vaqt != null) data.vaqt = vaqtTuzat(data.vaqt, so.telefon_vaqt, hozir) ?? data.vaqt;
  const body: So = { p_kompaniya_id: kid, p_actor_id: actorId, p_data: data };
  if (!a.yozish) return { ok: true, rpc: a.rpc, ...(a.zaxira ? { zaxira: a.zaxira } : {}), body };
  if (!operationIdYaroqli(so.operation_id)) return { ok: false, code: 'OPERATION_ID_REQUIRED' };
  return { ok: true, rpc: a.rpc, body: { ...body, p_operation_id: so.operation_id } };
}
