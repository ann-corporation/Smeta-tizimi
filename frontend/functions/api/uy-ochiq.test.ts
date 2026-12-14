import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestGet } from './uy-ochiq';
import { onRequestPost } from './uy-ochiq-lid';
import { snapshotBer, uyKalit, uyOchiqYangila, slugOl, lidYuk, UY_TEKSHIR_S } from '../_shared/uy-ochiq';

const base = { SUPABASE_URL: 'https://fixture.supabase.co', SUPABASE_KEY: 'synthetic' };
const SNAP = { ok: true, muhr: 7, loyiha: { slug: 'jk-test', nom: 'JK' }, birliklar: [{ i: 1, r: '1', h: 'b', m: 50 }], hisob: { jami: 1 } };
const OP = '11111111-1111-4111-8111-111111111111';
afterEach(() => { vi.unstubAllGlobals(); });

/** Xotiradagi R2 o'xshatmasi: get/put/head/delete chaqiruvlari yoziladi. */
function bucket(boshlang?: { slug: string; tana: string; muhr: string; yoshS?: number }) {
  const store = new Map<string, { tana: string; muhr: string; uploaded: Date }>();
  if (boshlang) store.set(uyKalit(boshlang.slug), { tana: boshlang.tana, muhr: boshlang.muhr, uploaded: new Date(Date.now() - (boshlang.yoshS ?? 0) * 1000) });
  const get = vi.fn(async (k: string) => { const v = store.get(k); return v ? { customMetadata: { muhr: v.muhr }, uploaded: v.uploaded, body: new Response(v.tana).body } : null; });
  const head = vi.fn(async (k: string) => { const v = store.get(k); return v ? { customMetadata: { muhr: v.muhr } } : null; });
  const put = vi.fn(async (k: string, v: ArrayBuffer, o: { customMetadata?: Record<string, string> }) => {
    store.set(k, { tana: new TextDecoder().decode(v), muhr: o.customMetadata?.muhr ?? '', uploaded: new Date() }); return {};
  });
  const del = vi.fn(async (k: string) => { store.delete(k); });
  return { store, get, head, put, del, b: { get, head, put, delete: del } as unknown as R2Bucket };
}

function baza(opts: { muhr?: number; topilmadi?: boolean; lid?: unknown; lidStatus?: number } = {}) {
  const calls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (raw: string, init?: RequestInit) => {
    const u = new URL(String(raw)); calls.push(u.pathname.split('/').pop()!);
    if (opts.topilmadi) return Response.json({ ok: false, code: 'TOPILMADI' });
    if (u.pathname.endsWith('/t2_sotuv_ochiq_snapshot_v1')) return Response.json({ ...SNAP, muhr: opts.muhr ?? 7 });
    if (u.pathname.endsWith('/t2_sotuv_ochiq_muhr_v1')) return Response.json({ ok: true, muhr: opts.muhr ?? 7 });
    if (u.pathname.endsWith('/t2_sotuv_ochiq_slug_royxat_v1')) return Response.json({ ok: true, sahifalar: [{ slug: 'jk-test', muhr: opts.muhr ?? 7 }] });
    if (u.pathname.endsWith('/t2_sotuv_ochiq_lid_v1')) return Response.json(opts.lid ?? { ok: true, takror: false, birlik_band: false }, { status: opts.lidStatus ?? 200 });
    void init; throw new Error('Kutilmagan so\'rov ' + u.pathname);
  }));
  return calls;
}

async function ol(env: Record<string, unknown>, slug = 'jk-test', sarlavha: Record<string, string> = {}) {
  const kutish: Promise<unknown>[] = [];
  const r = await onRequestGet({ request: new Request('https://fixture/api/uy-ochiq?slug=' + slug, { headers: sarlavha }), env: { ...base, ...env },
    waitUntil: (p: Promise<unknown>) => { kutish.push(p); } } as unknown as Parameters<typeof onRequestGet>[0]);
  await Promise.all(kutish);
  return r;
}

describe('uy-ochiq: ochiq sahifa bazaga har ko\'rishda kirmaydi', () => {
  it('slug: kichik harf, qat\'iy shakl; kalit R2 prefiksi ostida', () => {
    expect(slugOl(' JK-Test ')).toBe('jk-test');
    expect(slugOl('a')).toBeNull(); expect(slugOl('../x')).toBeNull(); expect(slugOl('Bad Slug')).toBeNull(); expect(slugOl(null)).toBeNull();
    expect(uyKalit('jk-test')).toBe('kesh/uy-ochiq/v1/jk-test.json');
  });

  it('R2 da bor (yangi): bazaga 0 so\'rov, 200 + ETag + kesh sarlavhasi', async () => {
    const r2 = bucket({ slug: 'jk-test', tana: JSON.stringify(SNAP), muhr: '7' });
    const calls = baza();
    const j = await ol({ PAKET_KESH_R2: r2.b });
    expect(j.status).toBe(200);
    expect(calls).toEqual([]);
    expect(r2.put).not.toHaveBeenCalled();
    expect(j.headers.get('ETag')).toBe('"7"');
    expect(j.headers.get('Cache-Control')).toMatch(/s-maxage=60/);
    expect((await j.json() as typeof SNAP).birliklar[0].r).toBe('1');
  });

  it('If-None-Match mos: 304, tanasiz', async () => {
    const r2 = bucket({ slug: 'jk-test', tana: JSON.stringify(SNAP), muhr: '7' });
    baza();
    const j = await ol({ PAKET_KESH_R2: r2.b }, 'jk-test', { 'If-None-Match': '"7"' });
    expect(j.status).toBe(304);
    expect(await j.text()).toBe('');
  });

  it('R2 da yo\'q: bazadan BITTA snapshot so\'rovi, R2 ga yoziladi; ikkinchi ko\'rish bazasiz', async () => {
    const r2 = bucket();
    const calls = baza();
    const j1 = await ol({ PAKET_KESH_R2: r2.b });
    expect(j1.status).toBe(200);
    expect(calls).toEqual(['t2_sotuv_ochiq_snapshot_v1']);
    expect(r2.put).toHaveBeenCalledTimes(1);
    expect(r2.store.get(uyKalit('jk-test'))?.muhr).toBe('7');
    const j2 = await ol({ PAKET_KESH_R2: r2.b });
    expect(j2.status).toBe(200);
    expect(calls).toEqual(['t2_sotuv_ochiq_snapshot_v1']); // yangi so'rov yo'q
  });

  it('50 ko\'rish = bazaga 0 so\'rov (R2 to\'la)', async () => {
    const r2 = bucket({ slug: 'jk-test', tana: JSON.stringify(SNAP), muhr: '7' });
    const calls = baza();
    for (let i = 0; i < 50; i++) expect((await ol({ PAKET_KESH_R2: r2.b })).status).toBe(200);
    expect(calls.length).toBe(0);
  });

  it('noma\'lum slug: 404 (bazadan bir marta), R2 ga yozilmaydi', async () => {
    const r2 = bucket(); baza({ topilmadi: true });
    const j = await ol({ PAKET_KESH_R2: r2.b }, 'yoq-slug');
    expect(j.status).toBe(404); expect(r2.put).not.toHaveBeenCalled();
  });

  it('noto\'g\'ri slug: 400, bazaga/R2 ga murojaat yo\'q', async () => {
    const r2 = bucket(); const calls = baza();
    const j = await ol({ PAKET_KESH_R2: r2.b }, '..%2Fx');
    expect(j.status).toBe(400); expect(calls).toEqual([]); expect(r2.get).not.toHaveBeenCalled();
  });

  it('UY_OCHIQ_R2=0: R2 ishlatilmaydi (har miss bazadan)', async () => {
    const r2 = bucket(); const calls = baza();
    await ol({ PAKET_KESH_R2: r2.b, UY_OCHIQ_R2: '0' });
    expect(r2.get).not.toHaveBeenCalled(); expect(calls).toEqual(['t2_sotuv_ochiq_snapshot_v1']);
  });

  it('eski nusxa (> 10 daq), muhr o\'zgarmagan: faqat yengil muhr so\'rovi, snapshot qurilmaydi', async () => {
    const r2 = bucket({ slug: 'jk-test', tana: JSON.stringify(SNAP), muhr: '7', yoshS: UY_TEKSHIR_S + 5 });
    const calls = baza({ muhr: 7 });
    const j = await ol({ PAKET_KESH_R2: r2.b });
    expect(j.status).toBe(200);
    expect(calls).toEqual(['t2_sotuv_ochiq_muhr_v1']);
    expect(r2.put).toHaveBeenCalledTimes(1); // yoshi yangilandi
  });

  it('eski nusxa, muhr o\'zgargan: fonda qayta quriladi; foydalanuvchi eski nusxani oladi', async () => {
    const r2 = bucket({ slug: 'jk-test', tana: JSON.stringify(SNAP), muhr: '7', yoshS: UY_TEKSHIR_S + 5 });
    const calls = baza({ muhr: 9 });
    const j = await ol({ PAKET_KESH_R2: r2.b });
    expect((await j.json() as typeof SNAP).muhr).toBe(7);
    expect(calls).toEqual(['t2_sotuv_ochiq_muhr_v1', 't2_sotuv_ochiq_snapshot_v1']);
    expect(r2.store.get(uyKalit('jk-test'))?.muhr).toBe('9');
  });

  it('eski nusxa, sahifa o\'chirilgan: R2 dan olib tashlanadi', async () => {
    const r2 = bucket({ slug: 'jk-test', tana: JSON.stringify(SNAP), muhr: '7', yoshS: UY_TEKSHIR_S + 5 });
    baza({ topilmadi: true });
    await ol({ PAKET_KESH_R2: r2.b });
    expect(r2.store.has(uyKalit('jk-test'))).toBe(false);
  });
});

describe('uyOchiqYangila: sotuvchi yozuvidan keyin', () => {
  it('muhr R2 dagiga teng: snapshot qurilmaydi (to\'lov/grafik kabi ahamiyatsiz yozuvlar bazani yuklamaydi)', async () => {
    const r2 = bucket({ slug: 'jk-test', tana: '{}', muhr: '7' });
    const calls = baza({ muhr: 7 });
    expect(await uyOchiqYangila({ ...base, PAKET_KESH_R2: r2.b } as never, 5)).toEqual({ qurildi: 0, ochirildi: 0 });
    expect(calls).toEqual(['t2_sotuv_ochiq_slug_royxat_v1']);
  });
  it('muhr farq qiladi: bitta snapshot quriladi va R2 ga yoziladi', async () => {
    const r2 = bucket({ slug: 'jk-test', tana: '{}', muhr: '6' });
    const calls = baza({ muhr: 7 });
    expect((await uyOchiqYangila({ ...base, PAKET_KESH_R2: r2.b } as never, 5)).qurildi).toBe(1);
    expect(calls).toEqual(['t2_sotuv_ochiq_slug_royxat_v1', 't2_sotuv_ochiq_snapshot_v1']);
    expect(r2.store.get(uyKalit('jk-test'))?.muhr).toBe('7');
  });
  it('slug almashdi/sahifa o\'chirildi: eski kalit R2 dan o\'chiriladi', async () => {
    const r2 = bucket({ slug: 'eski-slug', tana: '{}', muhr: '1' });
    baza({ muhr: 7 });
    const n = await uyOchiqYangila({ ...base, PAKET_KESH_R2: r2.b } as never, 5, 'eski-slug');
    expect(n.ochirildi).toBe(1); expect(r2.store.has(uyKalit('eski-slug'))).toBe(false);
  });
  it('binding yo\'q yoki kompaniya noto\'g\'ri: hech narsa qilmaydi', async () => {
    const calls = baza();
    expect(await uyOchiqYangila({ ...base } as never, 5)).toEqual({ qurildi: 0, ochirildi: 0 });
    expect(await uyOchiqYangila({ ...base, PAKET_KESH_R2: bucket().b } as never, 0)).toEqual({ qurildi: 0, ochirildi: 0 });
    expect(calls).toEqual([]);
  });
  it('snapshotBer: R2 yo\'q + binding yo\'q — bazadan, yozish yo\'q', async () => {
    const calls = baza();
    const n = await snapshotBer({ ...base } as never, 'jk-test', () => {});
    expect(n.ok).toBe(true); expect(calls).toEqual(['t2_sotuv_ochiq_snapshot_v1']);
  });
});

describe('uy-ochiq-lid: xaridor so\'rovi', () => {
  const post = async (tana: unknown, h: Record<string, string> = { 'Content-Type': 'application/json' }, env: Record<string, unknown> = {}) =>
    onRequestPost({ request: new Request('https://fixture/api/uy-ochiq-lid', { method: 'POST', headers: h, body: JSON.stringify(tana) }), env: { ...base, ...env },
      waitUntil: () => {} } as unknown as Parameters<typeof onRequestPost>[0]);
  const yaxshi = { slug: 'jk-test', ism: 'Ali Valiyev', telefon: '+998901234567', usul: 'qongiroq', rozilik: true, operation_id: OP, birlik_id: 12 };

  it('lidYuk: oq ro\'yxat, kesish, honeypot', () => {
    const y = lidYuk({ ...yaxshi, ism: 'x'.repeat(500), qoshimcha: 'chiqmaydi', birlik_id: -3 });
    expect(y.ok && (y.p.ism as string).length).toBe(100);
    expect(y.ok && 'qoshimcha' in y.p).toBe(false);
    expect(y.ok && 'birlik_id' in y.p).toBe(false);
    expect(lidYuk({ ...yaxshi, sayt: 'http://spam' })).toEqual({ ok: false, code: 'BOT' });
    expect(lidYuk({ ...yaxshi, operation_id: 'x' })).toEqual({ ok: false, code: 'OPERATION_ID' });
    expect(lidYuk({ ...yaxshi, slug: '../x' }).ok).toBe(false);
    const r = lidYuk({ ...yaxshi, rozilik: 'true' });
    expect(r.ok && r.p.rozilik).toBe(false);
  });

  it('muvaffaqiyat: RPC ga slug+yuk+operation_id; javobda ichki ID/telefon yo\'q', async () => {
    const calls = baza({ lid: { ok: true, takror: false, birlik_band: false, bitim_id: 99, mijoz_id: 5 } });
    const r = await post(yaxshi);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, birlik_band: false });
    expect(calls).toEqual(['t2_sotuv_ochiq_lid_v1']);
  });
  it('honeypot: jim ok, bazaga murojaat yo\'q', async () => {
    const calls = baza(); const r = await post({ ...yaxshi, sayt: 'bot' });
    expect(r.status).toBe(200); expect(calls).toEqual([]);
  });
  it('cross-site va JSON bo\'lmagan so\'rov rad', async () => {
    const calls = baza();
    expect((await post(yaxshi, { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403);
    expect((await post(yaxshi, { 'Content-Type': 'text/plain' })).status).toBe(400);
    expect(calls).toEqual([]);
  });
  it('RPC kodlari statusga: KOP_SOROV 429, ROZILIK_KERAK 400, TOPILMADI 404', async () => {
    for (const [code, status] of [['KOP_SOROV', 429], ['ROZILIK_KERAK', 400], ['TOPILMADI', 404]] as const) {
      baza({ lid: { ok: false, code } });
      const r = await post(yaxshi); expect(r.status).toBe(status); expect((await r.json() as { code: string }).code).toBe(code);
    }
  });
  it('RPC yo\'q (migratsiya qo\'llanmagan) 503; xom matn qaytmaydi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"code":"PGRST202","message":"secret detail"}', { status: 404 })));
    const r = await post(yaxshi); expect(r.status).toBe(503);
    expect(JSON.stringify(await r.json())).not.toMatch(/secret|PGRST/);
  });
  it('Turnstile yoqilgan va token yo\'q: rad, bazaga murojaat yo\'q', async () => {
    const calls = baza();
    const r = await post(yaxshi, { 'Content-Type': 'application/json' }, { TURNSTILE_SECRET: 's' });
    expect(r.status).toBe(400); expect(calls).toEqual([]);
  });
});
