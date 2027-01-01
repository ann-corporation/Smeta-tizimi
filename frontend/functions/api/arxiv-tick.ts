/**
 * POST /api/arxiv-tick - tungi sovuq-arxiv ishi (GitHub Actions .github/workflows/arxiv-tungi.yml, kuniga 3 jadval; Postgres R2 ga yoza olmaydi).
 *
 *  - Kirish FAQAT `X-Cron-Kalit` (BILDIRISHNOMA_CRON_KALIT, telegram-kunlik bilan bir xil sir); sozlanmagan 503, noto'g'ri 403.
 *  - Oyna: 17:00-05:59 UTC (Toshkent 22:00-10:59; GitHub cron 3-6 soatgacha kechikadi - eski 21-24 oynasi hech qachon tushmagan). Tashqarida { oyna:false }; body.majbur=true (cron kaliti bilan; workflow_dispatch ham shuni yuboradi) oynani chetlab o'tadi.
 *  - IO byudjeti: chaqiruvga <= 2 partiya/jadval, partiya <= 1000 qator, partiyalar orasida pauza; workflow `qoldi:true` bo'lsa davom etadi.
 *  - Har ish t2_arxiv_ish_jurnal ga yoziladi; xato yoki baza hajmi chegaradan oshsa - superadminga bildirishnoma (kuniga bir marta).
 *  - Javobda faqat sonlar/nomlar (qator mazmuni, sir yo'q).
 *  POST /api/arxiv-tick { amal:'snapshot', majbur?, kun?, songgi_ham? } - FAQAT snapshot sovutish (yangi + tasdiqlangan-issiq bloklar); jadval arxivini o'tkazib yuboradi.
 *  POST /api/arxiv-tick { amal:'muhr', majbur?, kun? } - FAQAT t2_qator_muhr yuklamasini R2 ga sovutish: chaqiruvga BITTA kichik blok (MUHR_BLOK_QATOR).
 *  POST /api/arxiv-tick { amal:'tikla', jadval, r2_key, sha256 } - bitta arxiv partiyasini R2 dan bazaga qaytaradi (cron kaliti bilan).
 */
import { gunzipSync, gzipSync } from 'fflate';
import { cronKalitTekshir } from './bildirishnoma-yetkaz';
import { supabaseBaseUrl } from '../_shared/supabase-url';
import { jadvalArxivla, partiyaTikla, type ArxivDeps, type IshNatija } from '../_shared/arxiv';
import { qatorArxivRoyxati, siyosatOl } from '../_shared/arxiv-siyosat';
import { r2Bosh, r2Oqi, r2Yoz, sha256Hex } from '../_shared/r2-saqlash';
import { sovuqKalit } from '../../src/lib/snapshot-r2/sovuq';
import { sovutMuhrBlokAloqa, type MuhrSovutAloqa } from '../../src/lib/qator-muhr-r2/sovuq';
import { jarvisArchiveBatch, jarvisArchivePurge } from '../_shared/jarvis-conversation-archive';

type Env = { SUPABASE_URL: string; SUPABASE_KEY: string; R2_CANONICAL?: R2Bucket; BILDIRISHNOMA_CRON_KALIT?: string; DB_LIMIT_MB?: string; ARXIV_OGOH_MB?: string; JARVIS_ARCHIVE_YOQILGAN?: string };
const javob = (d: unknown, status = 200) => Response.json(d, { status, headers: { 'Cache-Control': 'no-store' } });
const MB = 1024 * 1024;
export const OYNA_BOSH_SOAT = 17; // UTC, [17, 24) + [0, 6): tungi/past yuk (Toshkent 22:00-11:00)
export const OYNA_OXIR_SOAT = 6;
export const oynadaMi = (d: Date) => d.getUTCHours() >= OYNA_BOSH_SOAT || d.getUTCHours() < OYNA_OXIR_SOAT;
const SNAP_SAQLASH_KUN = 30;
/** snapshotSovut uchun eng kichik yosh (kun): Worker `SNAPSHOT_SOVUT_KUN` standarti bilan bir xil. */
export const SNAP_MIN_KUN = 2;
/** Bitta chaqiruvdagi qator va snapshot soni (Cloudflare CPU limiti). */
export const ARXIV_PARTIYA_LIMIT = 250;
/** 1 blok/chaqiruv: 2 blok (~300 kB jsonb, gzip) Pages CPU chegarasidan (1102) oshib, workflow to'xtardi (2026-12-14). */
export const SNAP_CHAQIRUV_LIMIT = 1;
/**
 * Og'ir payloadli jadvallar uchun KICHIK partiya (qator). `t2_onboarding_command_log` qatori o'rtacha ~95 KB (natija jsonb), 250 qator = ~24 MB JSON:
 * Pages Function CPU/xotira chegarasi (1102) va PostgREST javobini yiqitadi => jadval hamma narsani (snapshot sovutishni ham) to'sib qo'yardi (BAZA_TOZALASH_REJA §2).
 * Qiymatlar TAXMIN (prod o'lchanmagan); BATCH_ xatosida arxivTickIsh bir marta 1/4 hajm bilan qayta urinadi.
 */
export const ARXIV_JADVAL_LIMIT: Readonly<Record<string, number>> = { t2_onboarding_command_log: 8, t2_addrepl_command: 25, t2_f2_import_draft_qator: 50 };
export const jadvalLimit = (jadval: string): number => ARXIV_JADVAL_LIMIT[jadval] ?? ARXIV_PARTIYA_LIMIT;
/** Tasdiqlangan R2 nusxasi bor, lekin bazada issiq turgan snapshot bloklarini qayta sovutish (R2 ga YOZMAYDI; HEAD + sha256 + DB sha256). */
export const SNAP_QAYTA_LIMIT = 10;
/** Baza shu hajmdan (MB) oshsa har obyektning so'nggi snapshoti bloklari ham qayta sovutiladi (Worker `HAJM_SONGGI_MB` bilan bir xil siyosat). */
export const ARXIV_SONGGI_MB = 450;
/** Baza hajmi ogohlantirish chegarasi (MB; Supabase Free 500). 380: arxiv/VACUUM FULL uchun vaqtincha joy zaxirasi qolsin. */
export const ARXIV_OGOH_STANDART_MB = 380;

export function depsYarat(env: Env, fetchFn: typeof fetch = fetch): ArxivDeps {
  const baza = supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/';
  const sarlavha = { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' };
  const b = env.R2_CANONICAL as R2Bucket;
  return {
    async rpc(nom, args) {
      const r = await fetchFn(baza + nom, { method: 'POST', headers: sarlavha, body: JSON.stringify(args) });
      if (!r.ok) throw new Error('RPC_' + nom + '_' + r.status);
      /* `returns void` RPC (masalan t2_qator_muhr_sovuq_tasdiq_v1) bo'sh tana qaytaradi: r.json() «Unexpected end of JSON input» bilan yiqilardi
       * va muhr sovutish 2026-12-18 dan beri har kecha to'xtab qolgan edi (audit 2026-12-30). */
      const matn = await r.text();
      return matn.trim() ? JSON.parse(matn) : null;
    },
    r2: {
      put: async (k, bayt) => { await r2Yoz(b, k, bayt, { httpMetadata: { contentType: 'application/gzip' } }); },
      get: async (k) => { const o = await r2Oqi(b, k); return o ? new Uint8Array(await o.arrayBuffer()) : null; },
      boshHajm: async (k) => (await r2Bosh(b, k))?.size ?? null,
    },
    kut: (ms) => new Promise((ok) => setTimeout(ok, ms)),
  };
}

/** snapshot.bolak_mazmun sovuq mazmunini R2 ga (mavjud snapshot.sovuq_* oqimi; DB o'zi sha256 ni qayta tekshiradi). */
export async function snapshotSovut(d: ArxivDeps, limit = 10, kun: number = SNAP_SAQLASH_KUN): Promise<IshNatija> {
  const n: IshNatija = { jadval: 'snapshot.bolak_mazmun', partiya: 0, qator: 0, bayt: 0, xato: null, qoldi: false };
  // kun: so'nggi bo'lmagan snapshot shu kundan keyin sovutiladi (Worker siyosati SNAPSHOT_SOVUT_KUN=2; pastki chegara SNAP_MIN_KUN).
  const nomzod = await d.rpc('t2_arxiv_snap_nomzod_v1', { p_kun: Math.max(SNAP_MIN_KUN, Math.trunc(kun)), p_limit: limit });
  if (!Array.isArray(nomzod)) { n.xato = 'SNAP_NOMZOD_XATO'; return n; }
  const enc = new TextEncoder();
  for (const c of nomzod as Array<{ xesh: string }>) {
    try {
      const o = await d.rpc('t2_arxiv_snap_oqi_v1', { p_xesh: c.xesh });
      const matn = o?.matn;
      if (typeof matn !== 'string') continue;
      const sha = await sha256Hex(enc.encode(matn));
      const kalit = sovuqKalit(sha);
      const gz = gzipSync(enc.encode(matn), { level: 6 }); // 9 -> 6: CPU ~3x kam, hajm ~2-4% katta (1102 chegarasi)
      await d.r2.put(kalit, gz);
      if ((await d.r2.boshHajm(kalit)) !== gz.length) { n.xato = 'R2_HEAD_HAJM_MOS_EMAS'; return n; }
      const q = await d.r2.get(kalit);
      if (!q) { n.xato = 'R2_QAYTA_OQILMADI'; return n; }
      if ((await sha256Hex(gunzipSync(q))) !== sha) { n.xato = 'R2_SHA256_MOS_EMAS'; return n; }
      const j = await d.rpc('t2_arxiv_snap_sovut_v1', { p_xesh: c.xesh, p_r2_key: kalit, p_sha256: sha, p_r2_bayt: gz.length });
      if (j?.ok !== true) { n.xato = 'SNAP_SOVUT_' + String(j?.code ?? 'XATO'); return n; }
      n.partiya++; n.qator++; n.bayt += gz.length;
    } catch (e) { n.xato = 'SNAP_' + (e instanceof Error ? e.message.slice(0, 60) : 'XATO'); return n; }
  }
  n.qoldi = nomzod.length >= limit;
  return n;
}

/**
 * t2_qator_muhr yuklamasi R2 ga (qator-muhr-r2/sovuq.ts: yagona mexanizm; R2 ga yoz -> qayta o'qi -> gunzip -> sha256 -> JSON soni -> DB tekshirib NULL).
 * Nega bu yerda: Worker cron'da 3000 qatorlik blok (~1,9 MB matn; gzip + gunzip + JSON + sha256) bitta chaqiruvning CPU chegarasiga sig'magan -
 * 2026-12-03 dan beri cron birorta ham muhr bloki yaratmagan (docs/ops/BAZA_TOZALASH_REJA_2026-12.md). Endi: chaqiruvga BITTA blok,
 * MUHR_BLOK_QATOR qator (~0,3 MB), workflow `qoldi:true` bo'lsa qayta chaqiradi (snapshot yo'li bilan bir xil).
 */
export const MUHR_BLOK_QATOR = 500;
/** Bir chaqiruvda ko'rib chiqiladigan nomzod obyektlar (o'zgargan qatorlari tufayli bo'sh blok beradiganlarini o'tkazib yuborish uchun). */
export const MUHR_NOMZOD_OBYEKT = 5;
export const MUHR_MIN_KUN = 2;

export function muhrRestAloqa(d: Pick<ArxivDeps, 'rpc'>): MuhrSovutAloqa {
  return {
    async oqi(obyektId, kun, limit) {
      const r = await d.rpc('t2_qator_muhr_sovuq_oqi_v1', { p_obyekt_id: Number(obyektId), p_kun: kun, p_limit: limit });
      const o = Array.isArray(r) ? r[0] : null;
      if (!o || typeof o.matn !== 'string') return null;
      return { idlar: Array.isArray(o.idlar) ? o.idlar.map(String) : [], qator_soni: Number(o.qator_soni), bayt: Number(o.bayt), matn: o.matn };
    },
    async yoz(obyektId, idlar, sha, kalit, r2Bayt) {
      const id = await d.rpc('t2_qator_muhr_sovuq_yoz_v1', { p_obyekt_id: Number(obyektId), p_idlar: idlar.map(Number), p_sha256: sha, p_r2_key: kalit, p_r2_bayt: r2Bayt });
      if (id == null) throw new Error('MUHR_YOZ_ID_YOQ');
      return String(id);
    },
    async tasdiq(id, sha) { await d.rpc('t2_qator_muhr_sovuq_tasdiq_v1', { p_id: Number(id), p_sha256: sha }); },
    async sovut(id, sha) { return Number((await d.rpc('t2_qator_muhr_sovuq_sovut_v1', { p_id: Number(id), p_sha256: sha })) ?? 0); },
  };
}

export async function muhrSovut(d: ArxivDeps, kun: number = MUHR_MIN_KUN, qatorLimit: number = MUHR_BLOK_QATOR): Promise<IshNatija> {
  const n: IshNatija = { jadval: 't2_qator_muhr', partiya: 0, qator: 0, bayt: 0, xato: null, qoldi: false };
  const k = Math.max(MUHR_MIN_KUN, Math.trunc(kun));
  const obyektlar = await d.rpc('t2_qator_muhr_sovuq_nomzod_v2', { p_kun: k, p_limit: MUHR_NOMZOD_OBYEKT });
  if (!Array.isArray(obyektlar)) { n.xato = 'MUHR_NOMZOD_XATO'; return n; }
  const r2 = { put: (key: string, b: Uint8Array) => d.r2.put(key, b), get: (key: string) => d.r2.get(key) };
  const a = muhrRestAloqa(d);
  for (const ob of obyektlar as Array<{ obyekt_id: unknown }>) {
    try {
      const s = await sovutMuhrBlokAloqa(a, r2, String(ob.obyekt_id), { kun: k, limit: qatorLimit });
      if (s.holat !== 'sovutildi') continue; // bu obyektda hozir sovutiladigan qator yo'q (o'zgargan) - keyingisiga
      n.partiya = 1; n.qator = s.qator_soni; n.bayt = s.r2_bayt; n.qoldi = true;
      return n;
    } catch (e) { n.xato = 'MUHR_' + (e instanceof Error ? e.message.slice(0, 60) : 'XATO'); return n; }
  }
  return n; // nomzod yo'q yoki hammasi bo'sh: qoldi=false
}

/**
 * snapshot.bolak_mazmun: R2 nusxasi ALLAQACHON tasdiqlangan (r2_tasdiqlangan), lekin mazmun bazada issiq turgan bloklar (snapshot.sovuq_tikla yoki
 * to'liqsiz sovutishdan keyin) - snapshot.sovuq_nomzod bilan bir xil sovuqlik qoidasi bo'yicha tanlanadi. R2 ga YANGI yozuv YO'Q:
 * har blok uchun R2 HEAD (hajm = r2_bayt) + qayta o'qish + gunzip + sha256 = r2_sha256 tekshiriladi, keyin DB (sha256 ni yana tekshirib) NULL qiladi.
 * Migratsiya (20270204000400) qo'llanmagan bo'lsa RPC 404 beradi - jim o'tkazib yuboriladi.
 */
export async function snapshotQaytaSovut(d: ArxivDeps, o: { kun?: number; limit?: number; songgiHam?: boolean } = {}): Promise<IshNatija> {
  const n: IshNatija = { jadval: 'snapshot.bolak_mazmun/qayta', partiya: 0, qator: 0, bayt: 0, xato: null, qoldi: false };
  const kun = o.kun ?? SNAP_SAQLASH_KUN; const limit = o.limit ?? SNAP_QAYTA_LIMIT; const songgi = o.songgiHam === true;
  let nomzod: unknown;
  try { nomzod = await d.rpc('t2_arxiv_tozalash_snap_tasdiqli_v1', { p_kun: kun, p_limit: limit, p_songgi_ham: songgi }); }
  catch (e) { if (e instanceof Error && /_404$/.test(e.message)) return n; n.xato = 'QAYTA_' + (e instanceof Error ? e.message.slice(0, 60) : 'XATO'); return n; }
  if (!Array.isArray(nomzod)) { n.xato = 'QAYTA_NOMZOD_XATO'; return n; }
  for (const c of nomzod as Array<{ xesh: string; r2_key: string; r2_sha256: string; r2_bayt: number | string }>) {
    try {
      const bosh = await d.r2.boshHajm(c.r2_key);
      if (bosh === null) { n.xato = 'QAYTA_R2_OBYEKT_YOQ'; return n; }
      if (bosh !== Number(c.r2_bayt)) { n.xato = 'QAYTA_R2_HAJM_MOS_EMAS'; return n; }
      const q = await d.r2.get(c.r2_key);
      if (!q) { n.xato = 'QAYTA_R2_OQILMADI'; return n; }
      let sha: string;
      try { sha = await sha256Hex(gunzipSync(q)); } catch { n.xato = 'QAYTA_R2_GUNZIP_XATO'; return n; }
      if (sha !== c.r2_sha256) { n.xato = 'QAYTA_R2_SHA256_MOS_EMAS'; return n; }
      const j = await d.rpc('t2_arxiv_tozalash_snap_sovut_v1', { p_xesh: c.xesh, p_r2_bosh_bayt: bosh, p_kun: kun, p_songgi_ham: songgi });
      if (j?.ok !== true) { n.xato = 'QAYTA_' + String(j?.code ?? 'XATO'); return n; }
      n.partiya++; n.qator++;
    } catch (e) { n.xato = 'QAYTA_' + (e instanceof Error ? e.message.slice(0, 60) : 'XATO'); return n; }
  }
  n.qoldi = nomzod.length >= limit;
  return n;
}

export type TickOpsiya = { majbur?: boolean; pauzaMs?: number; faqatSnapshot?: boolean; faqatMuhr?: boolean; snapKun?: number; songgiHam?: boolean };

export async function arxivTickIsh(d: ArxivDeps, env: Pick<Env, 'DB_LIMIT_MB' | 'ARXIV_OGOH_MB' | 'R2_CANONICAL' | 'JARVIS_ARCHIVE_YOQILGAN'>, hozir: Date, o: TickOpsiya = {}) {
  if (!o.majbur && !oynadaMi(hozir)) return { ok: true, oyna: false, ishlar: [] as IshNatija[], qoldi: false };
  const ishlar: IshNatija[] = [];
  const xatolar: string[] = [];
  // CPU byudjeti (Cloudflare 1102, 2026-11-18): bitta chaqiruvda faqat BITTA kichik partiya; workflow qoldi:true bo'lsa qayta chaqiradi.
  // MUHIM (BAZA_TOZALASH_REJA §2): XATOLI jadval navbatni to'smaydi - keyingi jadvalga o'tiladi va snapshot sovutish baribir yuradi.
  // Ilgari xato ham ishBor qilib sikl to'xtardi: birinchi jadval (onboarding_command_log) har chaqiruvda yiqilsa, boshqalar va snapshot sovutish HECH QACHON ishlamasdi.
  let ishBor = false;
  if (o.faqatMuhr) {
    ishlar.push(await muhrSovut(d, o.snapKun ?? MUHR_MIN_KUN).catch((e): IshNatija => ({ jadval: 't2_qator_muhr', partiya: 0, qator: 0, bayt: 0, xato: 'MUHR_' + String(e?.message ?? '').slice(0, 40), qoldi: false })));
    ishBor = true; // muhr chaqiruvida boshqa ish yo'q (CPU byudjeti)
  } else if (!o.faqatSnapshot) {
    for (const s of qatorArxivRoyxati()) {
      const lim = jadvalLimit(s.jadval);
      let n = await jadvalArxivla(d, s, { maxPartiya: 1, pauzaMs: o.pauzaMs ?? 1500, limit: lim });
      if (n.xato?.startsWith('BATCH_') && lim > 2) n = await jadvalArxivla(d, s, { maxPartiya: 1, pauzaMs: o.pauzaMs ?? 1500, limit: Math.max(1, Math.floor(lim / 4)) });
      ishlar.push(n);
      if (n.partiya > 0) { ishBor = true; n.qoldi = true; break; }
    }
  }
  if (!ishBor) {
    ishlar.push(await snapshotSovut(d, SNAP_CHAQIRUV_LIMIT, o.snapKun ?? SNAP_SAQLASH_KUN).catch((e): IshNatija => ({ jadval: 'snapshot.bolak_mazmun', partiya: 0, qator: 0, bayt: 0, xato: 'SNAP_' + String(e?.message ?? '').slice(0, 40), qoldi: false })));
    // Tasdiqlangan, lekin issiq turgan bloklar (R2 ga yozmaydi). So'nggi snapshotni ham: body.songgi_ham yoki baza >= ARXIV_SONGGI_MB.
    let songgi = o.songgiHam === true;
    if (o.songgiHam === undefined) {
      try { const h = await d.rpc('t2_arxiv_holat_v1', {}); songgi = Number(h?.db_bytes) / MB >= ARXIV_SONGGI_MB; } catch { songgi = false; }
    }
    ishlar.push(await snapshotQaytaSovut(d, { kun: o.snapKun, songgiHam: songgi }).catch((e): IshNatija => ({ jadval: 'snapshot.bolak_mazmun/qayta', partiya: 0, qator: 0, bayt: 0, xato: 'QAYTA_' + String(e?.message ?? '').slice(0, 40), qoldi: false })));
  }
  // Jarvis arxivi ham CPU byudjetiga bo'ysunadi: ish bor chaqiruvda ishga tushmaydi.
  if (!ishBor && env.JARVIS_ARCHIVE_YOQILGAN === '1' && env.R2_CANONICAL) {
    ishlar.push(await jarvisArchivePurge(d, env.R2_CANONICAL));
    ishlar.push(await jarvisArchiveBatch(d, env.R2_CANONICAL));
  }
  for (const n of ishlar) {
    await d.rpc('t2_arxiv_jurnal_yoz_v1', { p_jadval: n.jadval, p_rejim: n.jadval.startsWith('snapshot.') ? 'snapshot-sovuq' : n.jadval === 't2_qator_muhr' ? 'muhr-sovuq' : 'qator-arxiv', p_qator: n.qator, p_r2_bayt: n.bayt, p_xato: n.xato }).catch(() => null);
    if (n.xato) xatolar.push(`${n.jadval}:${n.xato}`);
  }
  let hajmMb: number | null = null;
  try {
    const h = await d.rpc('t2_arxiv_holat_v1', {});
    hajmMb = Math.round(Number(h?.db_bytes) / MB);
    const chegara = Number(env.ARXIV_OGOH_MB) > 0 ? Number(env.ARXIV_OGOH_MB) : ARXIV_OGOH_STANDART_MB;
    if (Number.isFinite(hajmMb) && hajmMb > chegara) await d.rpc('t2_arxiv_ogohlantir_v1', { p_sabab: 'hajm', p_tafsilot: { db_mb: hajmMb, chegara_mb: chegara } });
  } catch { /* monitoring arxivni to'xtatmaydi */ }
  if (xatolar.length) await d.rpc('t2_arxiv_ogohlantir_v1', { p_sabab: 'xato', p_tafsilot: { soni: xatolar.length, birinchi: xatolar[0].slice(0, 120) } }).catch(() => null);
  return { ok: xatolar.length === 0, oyna: true, ishlar, xatolar: xatolar.length, db_mb: hajmMb, qoldi: ishlar.some((x) => x.qoldi) };
}

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const env = ctx.env;
  const k = cronKalitTekshir(ctx.request, env.BILDIRISHNOMA_CRON_KALIT);
  if (k === 'sozlanmagan') return javob({ ok: false, code: 'SOZLANMAGAN' }, 503);
  if (k === 'rad') return javob({ ok: false, code: 'RAD' }, 403);
  if (!env.SUPABASE_URL || !env.SUPABASE_KEY || !env.R2_CANONICAL) return javob({ ok: false, code: 'SERVER_SOZLANMAGAN' }, 503);
  let b: { amal?: unknown; majbur?: unknown; jadval?: unknown; r2_key?: unknown; sha256?: unknown; kun?: unknown; songgi_ham?: unknown } = {};
  try { b = await ctx.request.json(); } catch { b = {}; }
  const d = depsYarat(env);
  if (b.amal === 'tikla') {
    const s = typeof b.jadval === 'string' ? siyosatOl(b.jadval) : undefined;
    if (!s || s.rejim !== 'qator-arxiv' || typeof b.r2_key !== 'string' || !/^arxiv\/[a-z0-9_]+\//.test(b.r2_key) || typeof b.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(b.sha256)) return javob({ ok: false, code: 'SOROV_NOTOGRI' }, 400);
    return javob(await partiyaTikla(d, s.jadval, b.r2_key, b.sha256));
  }
  if (b.amal === 'korzinka') {
    /* Korzinka avto-tozalash (F4): 30 kundan eski arxiv yozuvlari; oyna kerak emas (partiya <= 30: DB ichida FK-bola tekshiruvi bor, Worker CPU ~0 (bitta RPC)). */
    try {
      const r = await d.rpc('t2_korzinka_tozala_v1', { p_kun: 30, p_limit: 30, p_kompaniya_id: null }) as { ok?: boolean; tozalandi?: number; bogliq_qoldi?: number; xato?: number } | null;
      return javob({ ok: r?.ok === true, tozalandi: r?.tozalandi ?? 0, bogliq_qoldi: r?.bogliq_qoldi ?? 0, xato: r?.xato ?? 0 });
    } catch { return javob({ ok: false, code: 'KORZINKA_XATO' }, 500); }
  }
  try {
    const kun = typeof b.kun === 'number' && Number.isInteger(b.kun) && b.kun >= 1 && b.kun <= 365 ? b.kun : undefined;
    return javob(await arxivTickIsh(d, env, new Date(), { majbur: b.majbur === true, faqatSnapshot: b.amal === 'snapshot', faqatMuhr: b.amal === 'muhr', snapKun: kun, songgiHam: typeof b.songgi_ham === 'boolean' ? b.songgi_ham : undefined }));
  } catch {
    await d.rpc('t2_arxiv_ogohlantir_v1', { p_sabab: 'xato', p_tafsilot: { kod: 'TICK_ISTISNO' } }).catch(() => null);
    return javob({ ok: false, code: 'ISH_XATO' }, 500);
  }
};
