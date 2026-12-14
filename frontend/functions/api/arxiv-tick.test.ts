import { describe, expect, it } from 'vitest';
import { gzipSync } from 'fflate';
import { ARXIV_OGOH_STANDART_MB, arxivTickIsh, onRequestPost, oynadaMi, snapshotQaytaSovut } from './arxiv-tick';
import { sha256Hex } from '../_shared/r2-saqlash';
import type { ArxivDeps } from '../_shared/arxiv';

const KALIT = 'k'.repeat(32);
const ctx = (headers: Record<string, string>, body: unknown, env: Record<string, unknown> = {}) => ({
  request: new Request('https://x.test/api/arxiv-tick', { method: 'POST', headers, body: JSON.stringify(body) }),
  env: { SUPABASE_URL: 'https://p.supabase.co', SUPABASE_KEY: 's', R2_CANONICAL: {}, BILDIRISHNOMA_CRON_KALIT: KALIT, ...env },
}) as unknown as Parameters<typeof onRequestPost>[0];

describe('POST /api/arxiv-tick', () => {
  it('kalit sozlanmagan 503, noto\'g\'ri 403, R2 binding yo\'q 503', async () => {
    expect((await onRequestPost(ctx({}, {}, { BILDIRISHNOMA_CRON_KALIT: '' }))).status).toBe(503);
    expect((await onRequestPost(ctx({ 'X-Cron-Kalit': 'x'.repeat(32) }, {}))).status).toBe(403);
    expect((await onRequestPost(ctx({ 'X-Cron-Kalit': KALIT }, {}, { R2_CANONICAL: undefined }))).status).toBe(503);
  });
  it('tikla: ruxsatsiz jadval va noto\'g\'ri sha256 rad etiladi', async () => {
    const r = await onRequestPost(ctx({ 'X-Cron-Kalit': KALIT }, { amal: 'tikla', jadval: 't2_qator', r2_key: 'arxiv/t2_qator/2026/01/a.ndjson.gz', sha256: 'a'.repeat(64) }));
    expect(r.status).toBe(400);
  });
  it('korzinka: t2_korzinka_tozala_v1 ni 30 kun / 100 partiya bilan chaqiradi', async () => {
    const chaqiruv: { url: string; body: unknown }[] = [];
    const asl = globalThis.fetch;
    globalThis.fetch = (async (url: string, init?: RequestInit) => { chaqiruv.push({ url: String(url), body: JSON.parse(String(init?.body)) }); return Response.json({ ok: true, tozalandi: 2, bogliq_qoldi: 1 }); }) as typeof fetch;
    try {
      const r = await onRequestPost(ctx({ 'X-Cron-Kalit': KALIT }, { amal: 'korzinka' }));
      expect(r.status).toBe(200);
      expect(await r.json()).toMatchObject({ ok: true, tozalandi: 2, bogliq_qoldi: 1 });
      expect(chaqiruv[0].url).toContain('/rpc/t2_korzinka_tozala_v1');
      expect(chaqiruv[0].body).toEqual({ p_kun: 30, p_limit: 100, p_kompaniya_id: null });
    } finally { globalThis.fetch = asl; }
  });
  it('oyna 17:00-06:00 UTC: GitHub cron kechikkan vaqtlari (01:16, 04:04, 18:24) oynaga tushadi', () => {
    for (const s of ['21:30', '23:59', '00:00', '01:16', '04:04', '05:59', '17:00', '18:24']) expect(oynadaMi(new Date(`2026-11-15T${s}:00Z`)), s).toBe(true);
    for (const s of ['06:00', '12:00', '14:00', '16:59']) expect(oynadaMi(new Date(`2026-11-15T${s}:00Z`)), s).toBe(false);
  });
  it('majbur:true oynadan tashqarida ham ishlaydi (workflow_dispatch)', async () => {
    const c: string[] = [];
    const d: ArxivDeps = { async rpc(nom) { c.push(nom); return nom === 't2_arxiv_batch_v1' || nom === 't2_arxiv_snap_nomzod_v1' ? [] : { ok: true, db_bytes: 1 }; }, r2: { async put() {}, async get() { return null; }, async boshHajm() { return null; } }, async kut() {} };
    const r = await arxivTickIsh(d, {}, new Date('2026-11-15T12:00:00Z'), { majbur: true, pauzaMs: 0 });
    expect(r.oyna).toBe(true); expect(c).toContain('t2_arxiv_batch_v1');
  });
  it('standart ogohlantirish chegarasi 380 MB', () => { expect(ARXIV_OGOH_STANDART_MB).toBe(380); });
});

describe('arxivTickIsh', () => {
  const bosh = (chaqiruv: string[], extra: Partial<Record<string, unknown>> = {}): ArxivDeps => ({
    async rpc(nom) {
      chaqiruv.push(nom);
      if (nom === 't2_arxiv_batch_v1' || nom === 't2_arxiv_snap_nomzod_v1' || nom === 't2_arxiv_tozalash_snap_tasdiqli_v1') return [];
      if (nom === 't2_arxiv_holat_v1') return { db_bytes: (extra.mb as number ?? 100) * 1048576 };
      return { ok: true };
    },
    r2: { async put() {}, async get() { return null; }, async boshHajm() { return null; } },
    async kut() {},
  });

  it('oynadan tashqarida hech narsa qilmaydi', async () => {
    const c: string[] = [];
    const r = await arxivTickIsh(bosh(c), {}, new Date('2026-11-15T12:00:00Z'));
    expect(r.oyna).toBe(false); expect(c).toEqual([]);
  });
  it('oynada barcha jadvallar yuritiladi, jurnal yoziladi, hajm chegaradan past - ogohlantirish yo\'q', async () => {
    const c: string[] = [];
    const r = await arxivTickIsh(bosh(c), {}, new Date('2026-11-15T22:00:00Z'));
    expect(r.ok).toBe(true);
    expect(c.filter((x) => x === 't2_arxiv_batch_v1')).toHaveLength(8); // +t2_akt_qator (20270208000100)
    expect(c).toContain('t2_arxiv_jurnal_yoz_v1');
    expect(c).not.toContain('t2_arxiv_ogohlantir_v1');
  });
  it('baza hajmi 380 MB dan oshsa superadminga ogohlantirish', async () => {
    const c: string[] = [];
    await arxivTickIsh(bosh(c, { mb: 400 }), {}, new Date('2026-11-15T22:00:00Z'));
    expect(c).toContain('t2_arxiv_ogohlantir_v1');
  });
  it('drains the Jarvis purge queue before staging new archives when enabled', async () => {
    const c: string[] = [];
    const d = bosh(c);
    const rpc = d.rpc;
    d.rpc = async (nom, args) => {
      if (nom.startsWith('t2_jarvis_') && nom.endsWith('_pick_v1')) { c.push(nom); return []; }
      return rpc(nom, args);
    };
    const bucket = { async put() {}, async get() {}, async head() {}, async delete() {} } as unknown as R2Bucket;
    const now = new Date('2026-11-15T22:00:00Z');
    await arxivTickIsh(d, { R2_CANONICAL: bucket }, now);
    expect(c.filter(nom => nom.startsWith('t2_jarvis_'))).toEqual([]);
    const result = await arxivTickIsh(d, { R2_CANONICAL: bucket, JARVIS_ARCHIVE_YOQILGAN: '1' }, now);
    expect(result.ok).toBe(true);
    expect(c.filter(nom => nom.startsWith('t2_jarvis_'))).toEqual([
      't2_jarvis_suhbat_archive_purge_pick_v1', 't2_jarvis_suhbat_archive_pick_v1',
    ]);
  });
  it('xato bo\'lsa ogohlantirish va ok:false', async () => {
    const c: string[] = [];
    const d = bosh(c); const rpc = d.rpc;
    d.rpc = async (nom, a) => { if (nom === 't2_arxiv_batch_v1') throw new Error('RPC_500'); return rpc(nom, a); };
    const r = await arxivTickIsh(d, {}, new Date('2026-11-15T22:00:00Z'));
    expect(r.ok).toBe(false);
    expect(c).toContain('t2_arxiv_ogohlantir_v1');
  });
});

describe('baza tozalash: navbat ochligi va qayta sovutish', () => {
  const mk = (hooks: { rpc?: (nom: string, a: Record<string, unknown>) => unknown; boshHajm?: (k: string) => number | null; get?: (k: string) => Uint8Array | null } = {}) => {
    const c: Array<{ nom: string; a: Record<string, unknown> }> = [];
    const d: ArxivDeps = {
      async rpc(nom, a) {
        c.push({ nom, a });
        const h = hooks.rpc?.(nom, a); if (h !== undefined) { if (h instanceof Error) throw h; return h; }
        if (nom === 't2_arxiv_batch_v1' || nom === 't2_arxiv_snap_nomzod_v1' || nom === 't2_arxiv_tozalash_snap_tasdiqli_v1') return [];
        if (nom === 't2_arxiv_holat_v1') return { db_bytes: 493 * 1048576 };
        return { ok: true };
      },
      r2: { async put() {}, async get(k) { return hooks.get?.(k) ?? null; }, async boshHajm(k) { return hooks.boshHajm?.(k) ?? null; } },
      async kut() {},
    };
    return { c, d };
  };
  const tun = new Date('2026-11-15T22:00:00Z');

  it('birinchi jadval (onboarding_command_log) har safar yiqilsa ham boshqa jadvallar va snapshot sovutish YURADI', async () => {
    const { c, d } = mk({ rpc: (nom, a) => (nom === 't2_arxiv_batch_v1' && a.p_jadval === 't2_onboarding_command_log' ? new Error('RPC_t2_arxiv_batch_v1_500') : undefined) });
    const r = await arxivTickIsh(d, {}, tun, { pauzaMs: 0 });
    const jadvallar = c.filter((x) => x.nom === 't2_arxiv_batch_v1').map((x) => x.a.p_jadval);
    expect(new Set(jadvallar).size).toBe(8); // +t2_akt_qator (20270208000100)
    expect(c.map((x) => x.nom)).toContain('t2_arxiv_snap_nomzod_v1');
    expect(c.map((x) => x.nom)).toContain('t2_arxiv_tozalash_snap_tasdiqli_v1');
    expect(r.ok).toBe(false);
  });
  it('og\'ir jadvallar kichik partiya bilan so\'raladi, BATCH_ xatosida 1/4 hajm bilan qayta uriniladi', async () => {
    const { c, d } = mk({ rpc: (nom, a) => (nom === 't2_arxiv_batch_v1' && a.p_jadval === 't2_onboarding_command_log' && a.p_limit === 8 ? new Error('RPC_x_500') : undefined) });
    await arxivTickIsh(d, {}, tun, { pauzaMs: 0 });
    const lim = c.filter((x) => x.nom === 't2_arxiv_batch_v1').reduce<Record<string, unknown[]>>((m, x) => { (m[String(x.a.p_jadval)] ??= []).push(x.a.p_limit); return m; }, {});
    expect(lim.t2_onboarding_command_log).toEqual([8, 2]);
    expect(lim.t2_audit_log).toEqual([250]);
  });
  it('ish bor chaqiruvda snapshot sovutish ishga tushmaydi, amal:snapshot esa jadval arxivini otkazib yuboradi', async () => {
    const put = new Map<string, Uint8Array>();
    const { c, d } = mk({ rpc: (nom) => (nom === 't2_arxiv_batch_v1' ? [{ k: '1', t: '2026-01-01T00:00:00Z', r: { id: 1 } }] : undefined) });
    d.r2 = { async put(k, b) { put.set(k, b); }, async get(k) { return put.get(k) ?? null; }, async boshHajm(k) { return put.get(k)?.length ?? null; } };
    const r = await arxivTickIsh(d, {}, tun, { pauzaMs: 0 });
    expect(r.ishlar[0].partiya).toBe(1);
    expect(c.map((x) => x.nom)).not.toContain('t2_arxiv_snap_nomzod_v1');
    const k = mk();
    await arxivTickIsh(k.d, {}, tun, { faqatSnapshot: true });
    expect(k.c.map((x) => x.nom)).not.toContain('t2_arxiv_batch_v1');
    expect(k.c.map((x) => x.nom)).toContain('t2_arxiv_snap_nomzod_v1');
  });


  it('onboarding jurnali: partiya 8 qator, ochir_v1 xulosalash javobi (ochirildi 0, xulosalandi N) xato emas, qator soni mos', async () => {
    const put = new Map<string, Uint8Array>();
    const idlar = Array.from({ length: 3 }, (_, i) => `0000000${i}-0000-0000-0000-000000000000`);
    const { c, d } = mk({ rpc: (nom, a) => {
      if (nom === 't2_arxiv_batch_v1') return a.p_jadval === 't2_onboarding_command_log' ? idlar.map((k) => ({ k, t: '2026-11-01T00:00:00Z', r: { operation_id: k, natija: { ok: true, obyekt_id: 5 } } })) : [];
      if (nom === 't2_arxiv_ochir_v1') return { ok: true, ochirildi: 0, xulosalandi: 3, rejim: 'xulosa' };
      return undefined;
    } });
    d.r2 = { async put(k, b) { put.set(k, b); }, async get(k) { return put.get(k) ?? null; }, async boshHajm(k) { return put.get(k)?.length ?? null; } };
    const r = await arxivTickIsh(d, {}, tun, { pauzaMs: 0 });
    expect(r.ishlar[0]).toMatchObject({ jadval: 't2_onboarding_command_log', partiya: 1, qator: 3, xato: null });
    expect(c.find((x) => x.nom === 't2_arxiv_batch_v1')?.a.p_limit).toBe(8);
    expect(c.find((x) => x.nom === 't2_arxiv_ochir_v1')?.a.p_idlar).toEqual(idlar);
  });

  const gz = gzipSync(new TextEncoder().encode('[1,2]'));
  const shaOk = async () => sha256Hex(new TextEncoder().encode('[1,2]'));
  it('qayta sovutish: R2 HEAD hajmi, gunzip+sha256 mos bo\'lsagina DB sovut chaqiriladi', async () => {
    const sha = await shaOk();
    const nomzod = [{ xesh: 'X', r2_key: 'snapshot-cold/v1/aa/x.json.gz', r2_sha256: sha, r2_bayt: gz.length, bayt: 10 }];
    const { c, d } = mk({ rpc: (nom) => (nom === 't2_arxiv_tozalash_snap_tasdiqli_v1' ? nomzod : nom === 't2_arxiv_tozalash_snap_sovut_v1' ? { ok: true, bosh_bayt: 10 } : undefined), boshHajm: () => gz.length, get: () => gz });
    const n = await snapshotQaytaSovut(d, { kun: 7, songgiHam: true });
    expect(n.xato).toBeNull(); expect(n.partiya).toBe(1);
    expect(c.find((x) => x.nom === 't2_arxiv_tozalash_snap_sovut_v1')?.a).toEqual({ p_xesh: 'X', p_r2_bosh_bayt: gz.length, p_kun: 7, p_songgi_ham: true });
  });
  it('qayta sovutish: R2 obyekt yo\'q / hajm mos emas / sha mos emas - DB sovut CHAQIRILMAYDI', async () => {
    const sha = await shaOk();
    const mkn = (o: { bosh: number | null; sha?: string; bayt?: number }) => mk({ rpc: (nom) => (nom === 't2_arxiv_tozalash_snap_tasdiqli_v1' ? [{ xesh: 'X', r2_key: 'k', r2_sha256: o.sha ?? sha, r2_bayt: o.bayt ?? gz.length }] : undefined), boshHajm: () => o.bosh, get: () => gz });
    for (const [o, kod] of [[{ bosh: null }, 'QAYTA_R2_OBYEKT_YOQ'], [{ bosh: gz.length + 1 }, 'QAYTA_R2_HAJM_MOS_EMAS'], [{ bosh: gz.length, sha: 'f'.repeat(64) }, 'QAYTA_R2_SHA256_MOS_EMAS']] as const) {
      const { c, d } = mkn(o);
      const n = await snapshotQaytaSovut(d);
      expect(n.xato).toBe(kod);
      expect(c.map((x) => x.nom)).not.toContain('t2_arxiv_tozalash_snap_sovut_v1');
    }
  });
  it('qayta sovutish: migratsiya qo\'llanmagan (RPC 404) - jim, xatosiz', async () => {
    const { d } = mk({ rpc: (nom) => (nom === 't2_arxiv_tozalash_snap_tasdiqli_v1' ? new Error('RPC_t2_arxiv_tozalash_snap_tasdiqli_v1_404') : undefined) });
    const n = await snapshotQaytaSovut(d);
    expect(n.xato).toBeNull(); expect(n.partiya).toBe(0);
  });
  it('so\'nggi snapshot faqat baza >= 450 MB bo\'lganda yoki songgi_ham bilan sovutiladi', async () => {
    for (const [mb, ov, kutilgan] of [[493, undefined, true], [300, undefined, false], [300, true, true], [493, false, false]] as const) {
      const { c, d } = mk({ rpc: (nom) => (nom === 't2_arxiv_holat_v1' ? { db_bytes: mb * 1048576 } : undefined) });
      await arxivTickIsh(d, {}, tun, { pauzaMs: 0, songgiHam: ov });
      expect(c.find((x) => x.nom === 't2_arxiv_tozalash_snap_tasdiqli_v1')?.a.p_songgi_ham, `${mb} ${ov}`).toBe(kutilgan);
    }
  });
  it('snapshot sovutish kun: standart 30, body kun (Worker siyosati 2) uzatiladi, 2 dan past qisiladi', async () => {
    for (const [kun, kutilgan] of [[undefined, 30], [2, 2], [1, 2], [7, 7]] as const) {
      const { c, d } = mk();
      await arxivTickIsh(d, {}, tun, { faqatSnapshot: true, snapKun: kun });
      expect(c.find((x) => x.nom === 't2_arxiv_snap_nomzod_v1')?.a.p_kun, String(kun)).toBe(kutilgan);
    }
  });
});
