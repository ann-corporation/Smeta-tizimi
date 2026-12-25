/**
 * kesh-rpc.ts - /api/kesh uchun OQ RO'YXAT: faqat t2_kesh_* o'ramlar (20270212002400_t2_hisob_kesh_v1; 7-si: 20270212004100 bux foyda/zarar).
 * Har o'ram o'z ruxsat tekshiruvini birinchi qatorda qiladi va keshni YOZADI (VOLATILE) - shuning uchun POST/RPC;
 * `/api/sb` GET-proksi (faqat STABLE) bo'lib qoladi. Argumentlar bu yerda qat'iy tekshiriladi, `p_actor_id` doim sessiyadan.
 */
export const KESH_RPC = [
  't2_kesh_nakopitelniy_v1', 't2_kesh_ostatka_paket_v1', 't2_kesh_financials_v1',
  't2_kesh_akt_reestr_v1', 't2_kesh_akt_summa_v1', 't2_kesh_rahbar_panel_v1',
  't2_kesh_bux_pnl_v1',
  't2_kesh_bux_fakturalanmagan_v1',   // 20270223120000: tasdiqlangan F-2 - F-3 (accounting.read RPC ichida)
  't2_kesh_pul_qotgan_v1', 't2_kesh_pul_zarar_v1',   // 20270216120000: docs/PUL_VA_ZARAR.md
  't2_kesh_pul_kechikish_v1', 't2_kesh_pul_material_farq_v1', 't2_kesh_pul_grafik_v1', 't2_kesh_pul_oy_kerak_v1',   // 20270217100000: docs/NAZORAT_2.md
  't2_kesh_pul_taminot_v1', 't2_kesh_pul_taminot_material_v1', 't2_kesh_pul_yopilgan_narx_v1', 't2_kesh_pul_f2_narx_v1',   // 20270219120000: docs/TAMINOT_NAZORAT.md
  't2_kesh_pul_uch_foyda_v1', 't2_kesh_pul_davr_tekshir_v1',   // 20270218140000: docs/BUX_1C_DAN_KUCHLI.md (accounting.read RPC ichida)
  't2_kesh_pul_tannarx_v1', 't2_kesh_pul_tannarx_obyekt_v1', 't2_kesh_pul_narx_tarixi_v1',   // 20270219170000: docs/REAL_TANNARX.md
  't2_kesh_pul_chiqim_narx_v1', 't2_kesh_pul_taminotchi_dalil_v1',   // 20270219180000: docs/REAL_TANNARX.md
  't2_kesh_iyerarxiya_v1',   // 20270219100000: docs/IYERARXIYA.md
] as const;
export type KeshRpc = typeof KESH_RPC[number];

/** Ruxsat/ilova darvozasi uchun: o'ramning asl (sb) nomi - `dataPermission` va `soroIlovasi` bilan bir xil qaror. */
const ASL: Record<KeshRpc, string> = {
  t2_kesh_nakopitelniy_v1: 't2_nakopitelniy_v2',
  t2_kesh_ostatka_paket_v1: 't2_object_ostatka_paket_v1',
  t2_kesh_financials_v1: 't2_object_financials_v1',
  t2_kesh_akt_reestr_v1: 'akt_reestr_obyekt_v1',
  t2_kesh_akt_summa_v1: 'akt_summa_paket_v1',
  t2_kesh_rahbar_panel_v1: 'rahbar_panel_v1',
  t2_kesh_bux_fakturalanmagan_v1: 'bux_obyekt_pnl_v1',
  t2_kesh_bux_pnl_v1: 'bux_obyekt_pnl_v1',   // darvoza qarori (ilova 'moliya', financial.read) obyekt foydasi bilan bir xil
  t2_kesh_pul_qotgan_v1: 'bux_obyekt_pnl_v1',   // shu qaror; rol cheklovi (Qarzdorlik rollari) RPC ichida
  t2_kesh_pul_zarar_v1: 'bux_obyekt_pnl_v1',
  t2_kesh_pul_kechikish_v1: 'bux_obyekt_pnl_v1',
  t2_kesh_pul_material_farq_v1: 'bux_obyekt_pnl_v1',
  t2_kesh_pul_grafik_v1: 'bux_obyekt_pnl_v1',
  t2_kesh_pul_oy_kerak_v1: 'bux_obyekt_pnl_v1',
  // Ta'minot nazorati sahifasi ilgari shu jadvallarni /api/sb orqali o'qirdi: darvoza qarori o'zgarmaydi. Narx (narx.read) va F-2 (f2.read, smeta.read) ruxsati RPC ichida.
  t2_kesh_pul_taminot_v1: 't2_sklad_harakat',
  t2_kesh_pul_taminot_material_v1: 't2_sklad_harakat',
  t2_kesh_pul_yopilgan_narx_v1: 't2_akt',
  t2_kesh_pul_f2_narx_v1: 't2_narx_kuzatuv',
  t2_kesh_pul_uch_foyda_v1: 'bux_obyekt_pnl_v1',
  t2_kesh_pul_davr_tekshir_v1: 'bux_obyekt_pnl_v1',
  t2_kesh_pul_tannarx_v1: 'bux_obyekt_pnl_v1',
  t2_kesh_pul_tannarx_obyekt_v1: 'bux_obyekt_pnl_v1',
  t2_kesh_pul_narx_tarixi_v1: 'bux_obyekt_pnl_v1',
  t2_kesh_pul_chiqim_narx_v1: 'bux_obyekt_pnl_v1',   // narx.read va smeta.read ham RPC ichida
  t2_kesh_pul_taminotchi_dalil_v1: 't2_narx_kuzatuv',
  t2_kesh_iyerarxiya_v1: 't2_obyekt_jami',   // obyekt ro'yxati bilan bir xil qaror (object.read); loyiha/shartnoma/razdel qavati ruxsati RPC ichida
};
export const keshRpcmi = (x: unknown): x is KeshRpc => typeof x === 'string' && (KESH_RPC as readonly string[]).includes(x);
export const keshAsl = (nom: KeshRpc): string => ASL[nom];

/** Yangi ko'rinish funksiyasi bazada hali yo'q (PostgREST 404 / PGRST202): ekran sababini aytadi, umumiy xato emas. */
export const keshFunksiyaYoqmi = (nom: KeshRpc, status: number, matn: string): boolean =>
  (nom.startsWith('t2_kesh_pul_') || nom === 't2_kesh_iyerarxiya_v1') && status === 404 && /PGRST202/.test(matn);

export type KeshArgs =
  | { ok: true; args: Record<string, unknown>; obyektId?: number; kompaniyaId?: number }
  | { ok: false; error: string };

const id = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? n : null;
};
const bor = (v: unknown) => v != null && v !== '';
const obyektmi = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const sonmi = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const sana = (v: unknown): string | null => (typeof v === 'string' && /^\d{4}-\d{2}(-\d{2})?$/.test(v) ? (v.length === 7 ? `${v}-01` : v) : null);

/** Tanadan RPC argumentlarini yig'adi. Noma'lum maydonlar e'tiborsiz; actor kiritilmaydi (chaqiruvchi qo'shadi). */
export function keshArgs(nom: KeshRpc, b: Record<string, unknown>): KeshArgs {
  switch (nom) {
    case 't2_kesh_nakopitelniy_v1': {
      const o = id(b.obyekt_id); if (!o) return { ok: false, error: "obyekt_id noto'g'ri" };
      const args: Record<string, unknown> = { p_obyekt_id: o };
      if (bor(b.davr)) { const d = sana(b.davr); if (!d) return { ok: false, error: "davr noto'g'ri" }; args.p_davr = d; }
      if (bor(b.limit)) { const n = Number(b.limit); if (!Number.isInteger(n) || n < 1 || n > 5000) return { ok: false, error: 'limit 1..5000' }; args.p_limit = n; }
      if (bor(b.offset)) { const n = Number(b.offset); if (!Number.isInteger(n) || n < 0 || n > 1_000_000) return { ok: false, error: "offset noto'g'ri" }; args.p_offset = n; }
      if (bor(b.faqat_faol)) { if (typeof b.faqat_faol !== 'boolean') return { ok: false, error: "faqat_faol noto'g'ri" }; args.p_faqat_faol = b.faqat_faol; }
      return { ok: true, args, obyektId: o };
    }
    case 't2_kesh_ostatka_paket_v1':
    case 't2_kesh_financials_v1': {
      const k = id(b.kompaniya_id); if (!k) return { ok: false, error: "kompaniya_id noto'g'ri" };
      const max = nom === 't2_kesh_ostatka_paket_v1' ? 50 : 200;
      const x = b.object_ids;
      if (!Array.isArray(x) || x.length < 1 || x.length > max || !x.every((v) => id(v) === v)) return { ok: false, error: `object_ids 1..${max} ta musbat butun son` };
      return { ok: true, args: { p_kompaniya_id: k, p_object_ids: x }, kompaniyaId: k };
    }
    case 't2_kesh_akt_reestr_v1': {
      const o = id(b.obyekt_id); if (!o) return { ok: false, error: "obyekt_id noto'g'ri" };
      const args: Record<string, unknown> = { p_obyekt_id: o };
      if (bor(b.tur)) { if (b.tur !== 'f2' && b.tur !== 'fakt') return { ok: false, error: "tur f2 yoki fakt bo'lishi kerak" }; args.p_tur = b.tur; }
      return { ok: true, args, obyektId: o };
    }
    case 't2_kesh_akt_summa_v1': {
      const a = id(b.akt_id); if (!a) return { ok: false, error: "akt_id noto'g'ri" };
      return { ok: true, args: { p_akt_id: a } };
    }
    case 't2_kesh_rahbar_panel_v1': {
      const k = id(b.kompaniya_id); if (!k) return { ok: false, error: "kompaniya_id noto'g'ri" };
      const args: Record<string, unknown> = { p_kompaniya_id: k };
      if (bor(b.obyekt_id)) { const o = id(b.obyekt_id); if (!o) return { ok: false, error: "obyekt_id noto'g'ri" }; args.p_obyekt_id = o; }
      for (const [kalit, param] of [['davr_dan', 'p_davr_dan'], ['davr_gacha', 'p_davr_gacha']] as const) {
        if (!bor(b[kalit])) continue;
        const d = sana(b[kalit]); if (!d) return { ok: false, error: `${kalit} noto'g'ri` };
        args[param] = d;
      }
      return { ok: true, args, kompaniyaId: k };
    }
    case 't2_kesh_pul_qotgan_v1':
    case 't2_kesh_pul_zarar_v1':
    case 't2_kesh_pul_kechikish_v1':
    case 't2_kesh_pul_material_farq_v1':
    case 't2_kesh_pul_uch_foyda_v1':
    case 't2_kesh_pul_tannarx_v1':
    case 't2_kesh_pul_narx_tarixi_v1':
    case 't2_kesh_pul_grafik_v1':
    case 't2_kesh_iyerarxiya_v1': {
      const k = id(b.kompaniya_id); if (!k) return { ok: false, error: "kompaniya_id noto'g'ri" };
      return { ok: true, args: { p_kompaniya_id: k }, kompaniyaId: k };
    }
    case 't2_kesh_pul_taminotchi_dalil_v1': {
      const k = id(b.kompaniya_id); if (!k) return { ok: false, error: "kompaniya_id noto'g'ri" };
      if (typeof b.kalit !== 'string' || !b.kalit || b.kalit.length > 1000) return { ok: false, error: "kalit noto'g'ri" };
      return { ok: true, args: { p_kompaniya_id: k, p_kalit: b.kalit }, kompaniyaId: k };
    }
    case 't2_kesh_pul_chiqim_narx_v1':
    case 't2_kesh_pul_tannarx_obyekt_v1': {
      const k = id(b.kompaniya_id); if (!k) return { ok: false, error: "kompaniya_id noto'g'ri" };
      const o = id(b.obyekt_id); if (!o) return { ok: false, error: "obyekt_id noto'g'ri" };
      return { ok: true, args: { p_kompaniya_id: k, p_obyekt_id: o }, kompaniyaId: k, obyektId: o };
    }
    case 't2_kesh_pul_davr_tekshir_v1': {
      const k = id(b.kompaniya_id); if (!k) return { ok: false, error: "kompaniya_id noto'g'ri" };
      const oy = sana(b.oy); if (!oy) return { ok: false, error: "oy noto'g'ri" };
      return { ok: true, args: { p_kompaniya_id: k, p_oy: `${oy.slice(0, 7)}-01` }, kompaniyaId: k };
    }
    case 't2_kesh_pul_oy_kerak_v1': {
      const k = id(b.kompaniya_id); if (!k) return { ok: false, error: "kompaniya_id noto'g'ri" };
      const u = b.ulush; const kech = b.kech ?? [];
      if (!u || typeof u !== 'object' || Array.isArray(u)) return { ok: false, error: "ulush noto'g'ri" };
      const juft = Object.entries(u);
      if (juft.length > 20_000 || !juft.every(([r, v]) => /^[1-9]\d{0,15}$/.test(r) && typeof v === 'number' && v >= 0 && v <= 1)) return { ok: false, error: 'ulush: razdel_id -> 0..1' };
      if (!Array.isArray(kech) || kech.length > 20_000 || !kech.every((v) => id(v) === v)) return { ok: false, error: 'kech: musbat butun sonlar' };
      return { ok: true, args: { p_kompaniya_id: k, p_ulush: u, p_kech: kech }, kompaniyaId: k };
    }
    case 't2_kesh_pul_taminot_v1':
    case 't2_kesh_pul_taminot_material_v1':
    case 't2_kesh_pul_yopilgan_narx_v1': {
      const k = id(b.kompaniya_id); if (!k) return { ok: false, error: "kompaniya_id noto'g'ri" };
      const args: Record<string, unknown> = { p_kompaniya_id: k };
      // Obyekt shu kompaniyaniki ekanini RPC tekshiradi (OBYEKT_NOT_FOUND).
      if (bor(b.obyekt_id)) { const o = id(b.obyekt_id); if (!o) return { ok: false, error: "obyekt_id noto'g'ri" }; args.p_obyekt_id = o; }
      if (nom === 't2_kesh_pul_yopilgan_narx_v1') return { ok: true, args, kompaniyaId: k };
      if (bor(b.davr)) { if (typeof b.davr !== 'string' || !['3', '6', '12', 'hammasi'].includes(b.davr)) return { ok: false, error: 'davr: 3, 6, 12 yoki hammasi' }; args.p_davr = b.davr; }
      if (nom === 't2_kesh_pul_taminot_v1') {
        if (bor(b.limit)) { const n = Number(b.limit); if (!Number.isInteger(n) || n < 1 || n > 5000) return { ok: false, error: 'limit 1..5000' }; args.p_limit = n; }
        return { ok: true, args, kompaniyaId: k };
      }
      if (typeof b.kalit !== 'string' || !b.kalit || b.kalit.length > 1000) return { ok: false, error: "kalit noto'g'ri" };
      args.p_kalit = b.kalit;
      if (bor(b.katalog)) {
        const x = b.katalog;
        if (!Array.isArray(x) || x.length > 200 || !x.every((v) => obyektmi(v) && sonmi(v.narx) && v.narx > 0 && typeof v.chorak === 'string' && /^\d{4}-Q[1-4]$/.test(v.chorak))) return { ok: false, error: 'katalog: [{narx, chorak}]' };
        args.p_katalog = x.map((v) => ({ narx: v.narx, chorak: v.chorak }));
      }
      return { ok: true, args, kompaniyaId: k };
    }
    case 't2_kesh_pul_f2_narx_v1': {
      const k = id(b.kompaniya_id); if (!k) return { ok: false, error: "kompaniya_id noto'g'ri" };
      if (bor(b.akt_id)) { const a = id(b.akt_id); return a ? { ok: true, args: { p_kompaniya_id: k, p_akt_id: a }, kompaniyaId: k } : { ok: false, error: "akt_id noto'g'ri" }; }
      const x = b.qatorlar;
      if (typeof b.oy !== 'string' || !sana(b.oy)) return { ok: false, error: "oy noto'g'ri" };
      const matnmi = (v: unknown, n: number) => v == null || (typeof v === 'string' && v.length <= n);
      if (!Array.isArray(x) || x.length < 1 || x.length > 5000 || !x.every((v) => obyektmi(v) && id(v.ref) === v.ref && typeof v.nomi === 'string' && v.nomi.length <= 4000 && matnmi(v.birligi, 200) && matnmi(v.tur, 50) && matnmi(v.kat, 200)
        && sonmi(v.hajm) && (v.narx == null || sonmi(v.narx)))) return { ok: false, error: 'qatorlar 1..5000: {ref, nomi, birligi, hajm, narx, tur, kat}' };
      return { ok: true, args: { p_kompaniya_id: k, p_oy: b.oy.slice(0, 7), p_qatorlar: x.map((v) => ({ ref: v.ref, nomi: v.nomi, birligi: v.birligi ?? null, hajm: v.hajm, narx: v.narx ?? null, tur: v.tur ?? null, kat: v.kat ?? null })) }, kompaniyaId: k };
    }
    case 't2_kesh_bux_fakturalanmagan_v1': {
      const k = id(b.kompaniya_id); if (!k) return { ok: false, error: "kompaniya_id noto'g'ri" };
      return { ok: true, args: { p_kompaniya_id: k }, kompaniyaId: k };
    }
    case 't2_kesh_bux_pnl_v1': {
      const k = id(b.kompaniya_id); if (!k) return { ok: false, error: "kompaniya_id noto'g'ri" };
      const args: Record<string, unknown> = { p_kompaniya_id: k };
      for (const [kalit, param] of [['dan', 'p_dan'], ['gacha', 'p_gacha']] as const) {
        if (!bor(b[kalit])) continue;
        const d = sana(b[kalit]); if (!d) return { ok: false, error: `${kalit} noto'g'ri` };
        args[param] = d;
      }
      if (bor(b.obyekt_ids)) {
        const x = b.obyekt_ids;
        if (!Array.isArray(x) || x.length < 1 || x.length > 200 || !x.every((v) => id(v) === v)) return { ok: false, error: 'obyekt_ids 1..200 ta musbat butun son' };
        args.p_obyekt_ids = x;
      }
      return { ok: true, args, kompaniyaId: k };
    }
  }
}
