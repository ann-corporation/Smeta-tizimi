/**
 * tizim-maxfiy.ts — TIZIMGA OID MA'LUMOT faqat platforma superadminiga (egasi 2026-10-27: «tizim uchun taaluqli hamma narsalar
 * superadmindan boshqada umuman chiqmasligi shart»). Server qatlami — UI yashirishga tayanilmaydi.
 *
 * Kim superadmin: middleware (`api/_middleware.ts`) bazadan (t2_men_v1.platform_role) olgan YANGI vakolat — cookie roli EMAS.
 * Vakolat yo'q bo'lsa (middleware ishlamagan) — superadmin EMAS deb hisoblanadi (fail-closed).
 *
 * Bu yerda yashiriladi:
 *   • token tannarxi, foyda foizi, platforma ustamasi (token_holat_v1, token_sarfla_v1 javoblari);
 *   • AI provayder sarfi (usage.cost, *_usd) — AI javoblari va AI jurnali (model nomi ko'rinadi);
 *   • AI model narxi — kompaniyaga USD/ustama o'rniga MIJOZ narxi (token) va narx darajasi (ai-mijoz-narx.ts);
 *   • tizim boshqaruv markazi (sog'liq, integratsiya, fon ishlari, imkoniyat bayroqlari) — kompaniyaga faqat o'z audit jurnali.
 */
import { cachedAuthority } from './permission-policy';

/** Platforma superadmini (bazadan olingan vakolat bo'yicha). */
export function platformaSuperadminmi(ctx: { data?: unknown }): boolean {
  return cachedAuthority(ctx)?.rol === 'superadmin';
}

const yaxlit2 = (x: number) => Math.round(x * 100) / 100;
const son = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);

/** Sarf hisobidan (NarxTafsilot) tannarx va foyda olib tashlanadi — mijozga faqat hajm va yakuniy narx qoladi. */
export function tokenHisobTozala(h: unknown): unknown {
  if (!h || typeof h !== 'object' || Array.isArray(h)) return h;
  const x = h as Record<string, unknown>;
  const qoldir = ['amal', 'nom', 'birlik_soni', 'birlik', 'qism', 'yakuniy_som', 'token_som', 'token'];
  return Object.fromEntries(qoldir.filter((k) => k in x).map((k) => [k, x[k]]));
}

/** Narx/sarf izohi ichki iqtisodni (tannarx, $, kurs, foyda, ustama, «egasi belgilaydi») aytsa — mijozga berilmaydi (egasi 2026-12-18:
 *  «faqat narx va nima uchun»). Masalan bazadagi AI izohi provayder narxini dollarda aytadi. */
const ICHKI_IZOH = /(tannarx|\$|usd|kurs|foyda|marja|ustama|markup|namuna narx|egasi belgilaydi)/i;
export function izohTozala(s: string): string | null { return ICHKI_IZOH.test(s) ? null : s; }

/** Sarf yozuvining meta'si — mijozga faqat «nima uchun» qoladi (sabab, amal, model, profil, hisob: hajm va token).
 *  AI sarfida bazada tannarx_usd, mijoz_usd, ustama_foiz, usd_kurs, token_som ham bor — ular oq ro'yxatda yo'q. */
const META_OQ = ['sabab', 'amal', 'model', 'profil', 'hujjat', 'obyekt', 'obyekt_id', 'kirish_token', 'chiqish_token'];
export function harakatMetaTozala(m: Record<string, unknown>): Record<string, unknown> {
  const r: Record<string, unknown> = {};
  for (const k of META_OQ) if (k in m) r[k] = k === 'sabab' && typeof m[k] === 'string' ? izohTozala(m[k] as string) : m[k];
  if ('hisob' in m) r.hisob = tokenHisobTozala(m.hisob);
  if ('obuna_id' in m) r.obuna = true;   // obuna oynasi qoplagan sarf (balans kamaymagan) — ichki id emas, faqat belgi
  return r;
}

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null);
const tanla = (o: Record<string, unknown>, kalitlar: readonly string[]) => Object.fromEntries(kalitlar.filter((k) => k in o).map((k) => [k, o[k]]));
const oyna = (v: unknown) => { const o = obj(v); return o ? tanla(o, ['foiz', 'tiklanadi']) : null; };

/** `t2_obuna_holat_v1` (egasi 18.12, Claude kabi halqa): mijozga FAQAT foiz, tiklanish vaqti, reja nomi/muddati va ortiqcha kaliti.
 *  Limitning token soni, oyna sarfi (token), tannarx — hech kimga (superadmin raqamlari faqat /api/boshqaruv pultida). Oq ro'yxat. */
export function obunaHolatTozala(j: unknown): unknown {
  const r = obj(j);
  if (!r) return j;
  const ob = obj(r.obuna);
  const sorov = obj(r.sorov);
  return {
    ...tanla(r, ['ok', 'code', 'error', 'balans']),
    obuna: ob ? tanla(ob, ['reja_kod', 'nom', 'daraja', 'davr', 'tugaydi', 'ortiqcha_ruxsat', 'ortiqcha_kim', 'boshqara_oladi']) : null,
    oyna_5soat: oyna(r.oyna_5soat), hafta: oyna(r.hafta),
    sorov: sorov ? tanla(sorov, ['reja_kod', 'davr', 'holat', 'yaratildi']) : null,
  };
}

/** `t2_obuna_rejalar_v1`: reja kartasi — nom, tavsif, narx (QQS siz), imkoniyatlar. Limit raqamlari va ichki maydonlar yo'q. */
export function obunaRejalarTozala(j: unknown): unknown {
  const r = obj(j);
  if (!r) return j;
  const rejalar = Array.isArray(r.rejalar) ? r.rejalar.map((x) => { const o = obj(x); return o ? tanla(o, ['kod', 'nom', 'daraja', 'tavsif', 'oylik_som', 'yillik_som', 'narx_belgilandi', 'imkoniyatlar']) : null; }).filter(Boolean) : [];
  return { ...tanla(r, ['ok', 'code', 'error', 'qqs_foiz']), rejalar };
}

/** `t2_obuna_yuk_hisob_v1` (kompaniya yuki -> oylik USD): mijozga yuk, kvota, ortiq birlik narxi va jami (USD, so'm; QQS alohida).
 *  Limit token soni va ichki maydonlar yo'q — oq ro'yxat. */
export function obunaYukTozala(j: unknown): unknown {
  const r = obj(j);
  if (!r) return j;
  const qosh = Array.isArray(r.qoshimcha) ? r.qoshimcha.map((x) => { const o = obj(x); return o ? tanla(o, ['ulchov', 'nom', 'ortiqcha', 'qadam', 'birlik_soni', 'qadam_som', 'som']) : null; }).filter(Boolean) : [];
  const yuk = obj(r.yuk), kvota = obj(r.kvota);
  return {
    ...tanla(r, ['ok', 'code', 'error', 'reja_kod', 'nom', 'obuna_faol', 'baza_som', 'jami_som', 'qqs_foiz']),
    yuk: yuk ? tanla(yuk, ['azo', 'obyekt', 'disk_mb', 'oylik_sarf']) : null,
    kvota: kvota ? tanla(kvota, ['azo', 'obyekt', 'disk_mb', 'oylik_sarf']) : null,
    qoshimcha: qosh,
  };
}

/**
 * `t2_token_holat_v1` natijasi — superadmin bo'lmaganga:
 *   • narxlar: tannarx (asos_som, birlik_som) foyda bilan birlashtirilib MIJOZ narxi sifatida beriladi; foyda_foiz = 0;
 *     eski v1 maydonlari (narx, minimum) olib tashlanadi. Shunda `narxHisob` oldindan ko'rsatishi yakuniy narxni beradi,
 *     lekin tannarx ham, foyda foizi ham javobda yo'q.
 *   • sozlama: foyda_foiz = 0, usd_kurs olib tashlanadi (AI tannarxi uchun ichki kurs).
 *   • harakatlar[].meta.hisob: tokenHisobTozala.
 */
export function tokenHolatTozala(natija: unknown): unknown {
  if (!natija || typeof natija !== 'object' || Array.isArray(natija)) return natija;
  const n = natija as Record<string, unknown>;
  const sozlama = (n.sozlama && typeof n.sozlama === 'object' ? n.sozlama : {}) as Record<string, unknown>;
  const umumiyFoyda = son(sozlama.foyda_foiz);
  const narxlar = Array.isArray(n.narxlar) ? n.narxlar.map((x) => {
    if (!x || typeof x !== 'object') return x;
    const { narx: _n, minimum: _m, foyda_foiz, asos_som, birlik_som, izoh, ...qolgan } = x as Record<string, unknown>;
    const k = 1 + (foyda_foiz == null ? umumiyFoyda : son(foyda_foiz)) / 100;
    return { ...qolgan, izoh: typeof izoh === 'string' ? izohTozala(izoh) : izoh ?? null, asos_som: yaxlit2(son(asos_som) * k), birlik_som: yaxlit2(son(birlik_som) * k), foyda_foiz: 0 };
  }) : n.narxlar;
  const { usd_kurs: _u, ...sozQolgan } = sozlama;
  const harakatlar = Array.isArray(n.harakatlar) ? n.harakatlar.map((x) => {
    if (!x || typeof x !== 'object') return x;
    const r = x as Record<string, unknown>;
    const meta = r.meta && typeof r.meta === 'object' && !Array.isArray(r.meta) ? r.meta as Record<string, unknown> : null;
    return meta ? { ...r, meta: harakatMetaTozala(meta), ...(typeof r.izoh === 'string' ? { izoh: izohTozala(r.izoh) } : {}) } : r;
  }) : n.harakatlar;
  return { ...n, narxlar, sozlama: n.sozlama ? { ...sozQolgan, foyda_foiz: 0 } : n.sozlama, harakatlar, superadmin: false };
}

/** Javobdagi `hisob` maydoni (token_sarfla_v1) tozalanadi. */
export function tokenJavobTozala(j: unknown): unknown {
  if (!j || typeof j !== 'object' || Array.isArray(j)) return j;
  const r = j as Record<string, unknown>;
  return 'hisob' in r ? { ...r, hisob: tokenHisobTozala(r.hisob) } : r;
}

/** AI javobi (JSON, NDJSON oqim qatori, jurnal): model nomi, provayder, qadamlar — O'ZGARMAYDI (egasi 2026-10-27: «AI doimgiday
 *  ishlashi kerak»). Faqat provayder sarfi (USD) olib tashlanadi: `usage.cost` va har darajadagi `*_usd` maydonlari. */
export function aiJavobTozala(j: unknown): unknown {
  if (Array.isArray(j)) return j.map(aiJavobTozala);
  if (!j || typeof j !== 'object') return j;
  const r: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(j as Record<string, unknown>)) {
    if (/_usd$/.test(k)) continue;
    if (k === 'usage' && v && typeof v === 'object' && !Array.isArray(v)) {
      const { cost: _c, ...u } = v as Record<string, unknown>;
      r[k] = aiJavobTozala(u);
      continue;
    }
    r[k] = aiJavobTozala(v);
  }
  return r;
}

/** Tizim boshqaruv markazi (t2_system_control_v1) — kompaniyaga faqat O'Z audit jurnali (biznes amallari). */
export function tizimNazoratTozala(j: unknown): unknown {
  if (!j || typeof j !== 'object' || Array.isArray(j)) return j;
  const r = j as Record<string, unknown>;
  return { ok: r.ok, auditEvents: Array.isArray(r.auditEvents) ? r.auditEvents : [] };
}

/** Kompaniya o'zi boshqaradigan imkoniyatlar — faqat modullar (Kompaniya → Modullar). Qolgan bayroqlar tizimniki. */
export const kompaniyaModulKodimi = (kod: unknown): boolean => typeof kod === 'string' && /^module\.[a-z0-9_]+$/.test(kod);

/** Platforma AI iqtisodiyoti va global katalog — faqat platforma superadmini (egasi 2026-10-27, 2-javob):
 *  katalogni yozish, OpenRouter'dan katalogga qo'shish, ustama (markup) va USD byudjet (platforma limiti, `t2_agent_byudjet` USD da).
 *  Model TANLASH (kompaniya va shaxsiy) va kompaniya model SIYOSATI — kompaniyaga qaytarildi (bazadagi ruxsat bilan). */
export const AI_TIZIM_AMALLAR: ReadonlySet<string> = new Set(['model_katalog_yoz', 'model_openrouterdan_qosh', 'ustama_belgila', 'byudjet_belgila']);
