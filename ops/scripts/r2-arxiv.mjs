#!/usr/bin/env node
// Sovuq-arxiv (R2) qo'lda ishlatish: DRY-RUN reja, partiyalab arxivlash, R2 dan o'qish, tiklash. IDEMPOTENT, TO'XTATIB DAVOM ETTIRILADI.
// Mexanizm mavjud platformaniki (frontend/functions/_shared/arxiv.ts): batch -> gzip -> R2 -> HEAD+qayta o'qish+sha256 -> manifest -> o'chirish.
// Reja/siyosat: docs/ops/R2_ARXIV_REJA.md. Migratsiya 20270202000500 qo'llangan bo'lishi kerak (egasi qo'llaydi - bu skript migratsiya QO'LLAMAYDI).
//
//   node ops/scripts/r2-arxiv.mjs                                  # DRY-RUN (standart): nima ko'chadi, necha qator/MB. Hech narsa yozilmaydi.
//   node ops/scripts/r2-arxiv.mjs --snapshot-n 3 --snapshot-kun 14  # dry-run + snapshot nomzodlari (har obyektning so'nggi 3 snapshoti issiq)
//   node ops/scripts/r2-arxiv.mjs --apply --jadval t2_signal       # HAQIQIY: bitta jadval (tavsiya: avval kichik --max-partiya 1)
//   node ops/scripts/r2-arxiv.mjs --oqi t2_ozgarish --filtr qator_id=123 [--limit 200]   # R2 dan O'QISH (bazaga yozmaydi)
//   node ops/scripts/r2-arxiv.mjs --apply --tikla t2_signal <r2_key>   # partiyani R2 dan bazaga qaytarish (mavjud qatorlar o'tkaziladi)
//
// Bayroqlar: --apply (usiz hech narsa yozilmaydi) · --jadval <nom> · --max-partiya N (standart 1) · --partiya-limit N (standart 250, DB chegarasi 2000)
//            --pauza-ms N (partiyalar orasida, standart 1500).
// Muhit (qiymatlar hech qachon chop etilmaydi): SMETA_DB_URL; apply/oqi/tikla uchun R2: CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID
//   (yoki `wrangler login`). `pg` moduli: `cd ops/scripts && npm i --no-save pg` yoki PG_MODULE_DIR=<papka>. Node >= 22.6 (type stripping).
// Eslatma: DELETE diskni qaytarmaydi; hajm VACUUM FULL dan keyin kamayadi (docs/ops/R2_ARXIV_REJA.md §7) - skript uni ISHLATMAYDI.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { partiyaArxivla, partiyaTikla } from '../../frontend/functions/_shared/arxiv.ts';
import { arxivOqi, arxivReja } from '../../frontend/functions/_shared/arxiv-reja.ts';
import { qatorArxivRoyxati, siyosatOl } from '../../frontend/functions/_shared/arxiv-siyosat.ts';
import { cloudflareR2 } from '../../frontend/src/lib/snapshot-r2/sovuq.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const bayroq = (n) => argv.includes(n);
const qiymat = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const apply = bayroq('--apply');
const jadvalFiltr = qiymat('--jadval', null);
const maxPartiya = Number(qiymat('--max-partiya', '1'));
const partiyaLimit = Number(qiymat('--partiya-limit', '250'));
const pauzaMs = Number(qiymat('--pauza-ms', '1500'));
const chop = (s) => { console.info(s); };
const mb = (b) => (b / 1048576).toFixed(1) + ' MB';
const IDENT = /^[a-z_][a-z0-9_]{0,62}$/;

async function pgYukla() {
  const dir = process.env.PG_MODULE_DIR;
  try { return createRequire(dir ? join(resolve(dir), 'x.js') : join(__dirname, 'x.js'))('pg'); }
  catch { throw new Error('`pg` moduli topilmadi: `cd ops/scripts && npm i --no-save pg` yoki PG_MODULE_DIR=<papka> bering.'); }
}
function r2Muhit() {
  let token = process.env.CLOUDFLARE_API_TOKEN; let account = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (!token) {
    const toml = join(process.env.APPDATA ?? '', 'xdg.config/.wrangler/config/default.toml');
    if (!existsSync(toml)) throw new Error('CLOUDFLARE_API_TOKEN yo\'q va wrangler login topilmadi');
    const t = readFileSync(toml, 'utf8');
    token = t.match(/oauth_token = "([^"]+)"/)?.[1];
    const exp = t.match(/expiration_time = "([^"]+)"/)?.[1];
    if (exp && Date.parse(exp) < Date.now() + 60_000) throw new Error('TOKEN_EXPIRED: npx wrangler whoami');
  }
  if (!account) {
    const p = resolve(__dirname, '../../frontend/node_modules/.cache/wrangler/wrangler-account.json');
    if (existsSync(p)) account = JSON.parse(readFileSync(p, 'utf8')).account?.id;
  }
  if (!token || !account) throw new Error('R2 sozlamasi yetarli emas (CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID)');
  return { token, account };
}

const dbUrl = process.env.SMETA_DB_URL?.trim();
if (!dbUrl) throw new Error('SMETA_DB_URL muhit o\'zgaruvchisi o\'rnatilmagan');
const pg = await pgYukla();
const u = new URL(dbUrl);
for (const k of ['sslmode', 'sslrootcert', 'sslcert', 'sslkey', 'uselibpqcompat']) u.searchParams.delete(k);
const lokal = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(u.hostname);
const client = new pg.Client({ connectionString: u.toString(), ssl: lokal ? false : { rejectUnauthorized: false }, application_name: 'r2-arxiv' });
await client.connect();

/** ArxivDeps: RPC = `select public.<nom>(p_x => $1, ...)` (nomlar faqat identifikator regexidan o'tadi). R2 lazy (dry-run R2 ga tegmaydi). */
function deps(r2) {
  return {
    async rpc(nom, args) {
      if (!IDENT.test(nom)) throw new Error('RPC_NOM_NOTOGRI');
      const kalitlar = Object.keys(args);
      for (const k of kalitlar) if (!IDENT.test(k)) throw new Error('RPC_ARG_NOTOGRI');
      const qiym = kalitlar.map((k) => (args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k]));
      const q = `select public.${nom}(${kalitlar.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`;
      return (await client.query(q, qiym)).rows[0].r;
    },
    r2: {
      put: (k, b) => r2().put(k, b),
      get: (k) => r2().get(k),
      boshHajm: async (k) => (await r2().get(k))?.length ?? null, // HEAD o'rniga to'liq o'qish (kuchliroq tekshiruv)
    },
    kut: (ms) => new Promise((ok) => setTimeout(ok, ms)),
  };
}

try {
  if (bayroq('--oqi')) {
    const jadval = qiymat('--oqi', '');
    const f = qiymat('--filtr', null);
    const [fk, fv] = f ? f.split('=') : [];
    const r2 = cloudflareR2(r2Muhit());
    const o = await arxivOqi(deps(() => r2), jadval, { filtr: f ? (r) => String(r[fk]) === fv : undefined, limit: Number(qiymat('--limit', '200')) });
    for (const q of o.qatorlar) chop(JSON.stringify(q.r));
    chop(`# partiya: ${o.partiya}, ko'rilgan qator: ${o.korildi}, topildi: ${o.qatorlar.length}${o.tugadi ? '' : ' (chegaraga yetdi - --limit/--filtr ni o\'zgartiring)'}`);
  } else if (bayroq('--tikla')) {
    const i = argv.indexOf('--tikla'); const jadval = argv[i + 1]; const r2key = argv[i + 2];
    if (!siyosatOl(jadval ?? '') || !r2key?.startsWith('arxiv/')) throw new Error('Foydalanish: --tikla <jadval> <r2_key>');
    const man = await deps(() => null).rpc('t2_arxiv_manifest_v1', { p_jadval: jadval, p_limit: 1000, p_before: null });
    const m = man.find((x) => x.r2_key === r2key);
    if (!m) throw new Error('Manifestda bunday r2_key yo\'q (sha256 manifestdan olinadi)');
    chop(`tiklanadi: ${jadval} ${r2key} (${m.qator_soni} qator, sha256 ${m.sha256.slice(0, 12)}...)${apply ? '' : ' - DRY-RUN: --apply bilan bajariladi'}`);
    if (apply) { const r2 = cloudflareR2(r2Muhit()); chop(JSON.stringify(await partiyaTikla(deps(() => r2), jadval, r2key, m.sha256))); }
  } else if (!apply) {
    const snapN = qiymat('--snapshot-n', null);
    const reja = await arxivReja(deps(() => { throw new Error('dry-run R2 ga tegmaydi'); }), snapN ? { snapshot: { kun: Number(qiymat('--snapshot-kun', '30')), songgiN: Number(snapN) } } : {});
    chop('DRY-RUN (hech narsa yozilmadi). Bayt = siqilmagan JSON; DB diski (heap/TOAST/indeks) farq qiladi - bu TAXMIN:');
    for (const j of reja.jadvallar) chop(`  ${j.jadval.padEnd(30)} issiq ${String(j.saqlash_kun).padStart(3)} kun | ko'chadi ${String(j.qator).padStart(8)} qator | ${mb(j.json_bayt)}`);
    if (reja.snapshot) chop(`  snapshot.bolak_mazmun (so'nggi ${reja.snapshot.songgi_n} snapshot + ${reja.snapshot.kun} kun issiq) | ko'chadi ${reja.snapshot.blok} blok | ${mb(reja.snapshot.bayt)} (siqilgan) - ko'chirish: ops/scripts/snapshot-r2-sovut.mjs`);
    chop(`JAMI: ${reja.jami_qator} qator, ~${reja.jami_json_mb} MB JSON${reja.snapshot ? ` + ${reja.jami_snapshot_mb} MB snapshot` : ''}. Haqiqiy: --apply --jadval <nom> --max-partiya 1`);
  } else {
    const r2 = cloudflareR2(r2Muhit());
    const d = deps(() => r2);
    const royxat = qatorArxivRoyxati().filter((s) => !jadvalFiltr || s.jadval === jadvalFiltr);
    if (!royxat.length) throw new Error('Jadval qator-arxiv reyestrida yo\'q: ' + jadvalFiltr);
    for (const s of royxat) {
      let qator = 0, bayt = 0, p = 0;
      for (; p < maxPartiya; p++) {
        const r = await partiyaArxivla(d, s, { limit: partiyaLimit });
        if (r.holat === 'bosh') break;
        if (r.holat === 'xato') { chop(`  ${s.jadval}: XATO ${r.xato} (qayta yuring: idempotent)`); break; }
        qator += r.qator; bayt += r.bayt;
        if (!r.tola) break;
        await d.kut(pauzaMs);
      }
      chop(`  ${s.jadval}: ${p} partiya, ${qator} qator, R2 ga ${mb(bayt)}`);
    }
    chop('TAYYOR. Diskni qaytarish: jadval bo\'yicha VACUUM FULL (docs/ops/R2_ARXIV_REJA.md §7).');
  }
} finally {
  await client.end();
}
