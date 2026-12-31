import { describe, expect, it } from 'vitest';
import { gunzipSync } from 'fflate';
import { arxivTickIsh, depsYarat, MUHR_BLOK_QATOR, muhrSovut } from './arxiv-tick';
import { sha256Hex } from '../_shared/r2-saqlash';
import type { ArxivDeps } from '../_shared/arxiv';

/** Soxta PostgREST: t2_qator_muhr_sovuq_* oqimi (DB tekshiruvlari: yoz/tasdiq/sovut sha256 ni solishtiradi). */
function soxta(o: { obyektlar?: number[]; bosh?: Set<number>; buzR2?: boolean; xatoRpc?: string } = {}) {
  const chaqiruv: Array<{ nom: string; args: Record<string, unknown> }> = [];
  const r2 = new Map<string, Uint8Array>();
  let blokSha = '';
  const qatorlar = [{ id: 1, nom: 'a' }, { id: 2, nom: 'b' }, { id: 3, nom: 'c' }];
  const matn = JSON.stringify(qatorlar);
  const d: ArxivDeps = {
    async rpc(nom, args) {
      chaqiruv.push({ nom, args });
      if (nom === o.xatoRpc) throw new Error('RPC_' + nom + '_500');
      if (nom === 't2_qator_muhr_sovuq_nomzod_v2') return (o.obyektlar ?? [7]).map((obyekt_id) => ({ obyekt_id, qator_soni: 3 }));
      if (nom === 't2_qator_muhr_sovuq_oqi_v1') return o.bosh?.has(Number(args.p_obyekt_id)) ? [] : [{ idlar: [1, 2, 3], qator_soni: 3, bayt: matn.length, matn }];
      if (nom === 't2_qator_muhr_sovuq_yoz_v1') { blokSha = String(args.p_sha256); return 42; }
      if (nom === 't2_qator_muhr_sovuq_tasdiq_v1') { if (args.p_sha256 !== blokSha) throw new Error('RPC_tasdiq_400'); return null; }
      if (nom === 't2_qator_muhr_sovuq_sovut_v1') return args.p_sha256 === blokSha ? 900 : 0;
      return { ok: true, db_bytes: 1 };
    },
    r2: {
      async put(k, b) { r2.set(k, o.buzR2 ? new Uint8Array([1, 2, 3]) : b); },
      async get(k) { return r2.get(k) ?? null; },
      async boshHajm(k) { return r2.get(k)?.length ?? null; },
    },
    async kut() {},
  };
  return { d, chaqiruv, r2, matn };
}

describe('muhrSovut (Pages arxiv yo\'li, bitta kichik blok)', () => {
  it('bitta blok: R2 ga yozadi, qayta o\'qib tekshiradi, keyin DB yoz->tasdiq->sovut; qoldi:true', async () => {
    const s = soxta();
    const n = await muhrSovut(s.d);
    expect(n).toMatchObject({ jadval: 't2_qator_muhr', partiya: 1, qator: 3, xato: null, qoldi: true });
    const nomlar = s.chaqiruv.map((c) => c.nom);
    expect(nomlar).toEqual(['t2_qator_muhr_sovuq_nomzod_v2', 't2_qator_muhr_sovuq_oqi_v1', 't2_qator_muhr_sovuq_yoz_v1', 't2_qator_muhr_sovuq_tasdiq_v1', 't2_qator_muhr_sovuq_sovut_v1']);
    const oqi = s.chaqiruv.find((c) => c.nom === 't2_qator_muhr_sovuq_oqi_v1')!.args;
    expect(oqi).toEqual({ p_obyekt_id: 7, p_kun: 2, p_limit: MUHR_BLOK_QATOR });
    expect(MUHR_BLOK_QATOR).toBeLessThanOrEqual(500);
    const yoz = s.chaqiruv.find((c) => c.nom === 't2_qator_muhr_sovuq_yoz_v1')!.args;
    expect(yoz.p_idlar).toEqual([1, 2, 3]);
    const [kalit, bayt] = [...s.r2.entries()][0];
    expect(kalit).toBe(yoz.p_r2_key);
    expect(await sha256Hex(gunzipSync(bayt))).toBe(yoz.p_sha256);
    expect(new TextDecoder().decode(gunzipSync(bayt))).toBe(s.matn);
  });
  it('kun 2 dan past berilsa 2 ga ko\'tariladi', async () => {
    const s = soxta();
    await muhrSovut(s.d, 0);
    expect(s.chaqiruv[0].args).toEqual({ p_kun: 2, p_limit: 5 });
  });
  it('bo\'sh blok beradigan obyekt o\'tkazib yuboriladi, keyingisi sovutiladi', async () => {
    const s = soxta({ obyektlar: [5, 7], bosh: new Set([5]) });
    const n = await muhrSovut(s.d);
    expect(n.partiya).toBe(1);
    expect(s.chaqiruv.filter((c) => c.nom === 't2_qator_muhr_sovuq_oqi_v1').map((c) => c.args.p_obyekt_id)).toEqual([5, 7]);
  });
  it('nomzod yo\'q: qoldi:false, xato yo\'q', async () => {
    const n = await muhrSovut(soxta({ obyektlar: [] }).d);
    expect(n).toMatchObject({ partiya: 0, xato: null, qoldi: false });
  });
  it('R2 nusxasi buzilsa DB ga yozilmaydi (yoz/sovut chaqirilmaydi), xato qaytadi', async () => {
    const s = soxta({ buzR2: true });
    const n = await muhrSovut(s.d);
    expect(n.xato).toMatch(/^MUHR_R2_GUNZIP_XATO/);
    expect(s.chaqiruv.map((c) => c.nom)).not.toContain('t2_qator_muhr_sovuq_yoz_v1');
    expect(s.chaqiruv.map((c) => c.nom)).not.toContain('t2_qator_muhr_sovuq_sovut_v1');
  });
  it('RPC xatosi xato sifatida qaytadi (tashlamaydi)', async () => {
    const n = await muhrSovut(soxta({ xatoRpc: 't2_qator_muhr_sovuq_oqi_v1' }).d);
    expect(n.xato).toMatch(/^MUHR_RPC_t2_qator_muhr_sovuq_oqi_v1_500/);
  });
});

describe('arxivTickIsh faqatMuhr', () => {
  it('faqat muhr ishlaydi: jadval arxivi va snapshot chaqirilmaydi; jurnalga muhr-sovuq', async () => {
    const s = soxta();
    const r = await arxivTickIsh(s.d, {}, new Date('2026-11-15T22:00:00Z'), { faqatMuhr: true });
    const nomlar = s.chaqiruv.map((c) => c.nom);
    expect(nomlar).not.toContain('t2_arxiv_batch_v1');
    expect(nomlar).not.toContain('t2_arxiv_snap_nomzod_v1');
    expect(r.qoldi).toBe(true);
    expect(s.chaqiruv.find((c) => c.nom === 't2_arxiv_jurnal_yoz_v1')!.args).toMatchObject({ p_jadval: 't2_qator_muhr', p_rejim: 'muhr-sovuq', p_qator: 3 });
  });
  it('oynadan tashqarida majbursiz ishlamaydi', async () => {
    const s = soxta();
    const r = await arxivTickIsh(s.d, {}, new Date('2026-11-15T12:00:00Z'), { faqatMuhr: true });
    expect(r.oyna).toBe(false); expect(s.chaqiruv).toEqual([]);
  });
});

describe('depsYarat.rpc: `returns void` RPC bo‘sh tana qaytaradi', () => {
  const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'k', R2_CANONICAL: {} } as unknown as Parameters<typeof depsYarat>[0];
  const bilan = (javob: () => Response) => depsYarat(env, (async () => javob()) as unknown as typeof fetch);

  it('204 / bo‘sh tana -> null (avval «Unexpected end of JSON input» bilan muhr sovutish to‘xtardi)', async () => {
    await expect(bilan(() => new Response(null, { status: 204 })).rpc('t2_qator_muhr_sovuq_tasdiq_v1', {})).resolves.toBeNull();
    await expect(bilan(() => new Response('', { status: 200 })).rpc('t2_qator_muhr_sovuq_tasdiq_v1', {})).resolves.toBeNull();
  });
  it('JSON tana o‘zgarishsiz o‘qiladi; xato holati avvalgidek', async () => {
    await expect(bilan(() => new Response('[{"a":1}]')).rpc('x', {})).resolves.toEqual([{ a: 1 }]);
    await expect(bilan(() => new Response('42')).rpc('x', {})).resolves.toBe(42);
    await expect(bilan(() => new Response('{}', { status: 500 })).rpc('x', {})).rejects.toThrow('RPC_x_500');
  });
});
