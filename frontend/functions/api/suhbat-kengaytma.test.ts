// @vitest-environment node
/** Suhbat BFF kengaytmasi HAQIQIY Worker kodi bilan (xotirada): fayl, karta, uzatish, qidiruv — va begona kompaniya/tomonga sizib chiqmasligi. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { marshrut } from '../../../workers/suhbat/src/marshrut';
import { Tarmoq, uuid } from '../../../workers/suhbat/test/yordam';
import { suhbatAmal } from './suhbat';
import { mediaAmal, SUHBAT_FAYL_MAX } from './suhbat-media';

type R = Record<string, unknown>;
const A1 = { u: 1, k: [7] }, A2 = { u: 2, k: [7] }, TOMON = { u: 4, k: [9] }, BEGONA = { u: 3, k: [8] };
const G = 'g-11111111-1111-4111-8111-111111111111', DM = 'dm-1-4';
let t: Tarmoq; let r2: Map<string, Uint8Array>; let rpclar: { nom: string; b: R }[]; let rpc: Record<string, (b: R) => unknown>; let env: never;

beforeEach(async () => {
  t = new Tarmoq(); r2 = new Map(); rpclar = [];
  await t.chat(G).yarat({ id: G, turi: 'guruh', nom: 'Guruh', kompaniya_id: 7, yaratuvchi: 1, azolar: [2] });
  await t.chat(DM).yarat({ id: DM, turi: 'dm', nom: null, kompaniya_id: null, yaratuvchi: 1, azolar: [4] });
  const v = new Map<number, R>(); let n = 0;
  rpc = {
    t2_suhbat_yozish_mumkin_v1: () => ({ ok: true, mumkin: true }),
    t2_suhbat_profillar_v1: () => ({ ok: true, profillar: {} }),
    t2_suhbat_blok_v1: () => ({ ok: true }),
    t2_suhbat_hujjat_karta_v1: b => ({ ok: true, kartalar: (b.p_havolalar as R[]).map(h => (b.p_actor_id === 1 ? { ...h, ochiq: true, raqam: 'MAXFIY-12' } : { ...h, ochiq: false })) }),
    t2_hm_yuklash_reserve_v1: b => { v.set(++n, b); return { ok: true, fayl_id: n, raqam: 1, versiya_id: n, r2_kalit: 'hm/' + n }; },
    t2_hm_yuklash_tasdiq_v1: () => ({ ok: true }),
    t2_hm_yuklab_v1: b => ({ ok: true, kalit: 'hm/' + b.p_fayl_id, nom: 'x', mime: 'image/png', sha256: v.get(b.p_fayl_id as number)!.p_sha256 }),
  };
  vi.stubGlobal('fetch', vi.fn(async (u: string, i: RequestInit) => {
    const nom = String(u).split('/rpc/')[1]; const b = JSON.parse(String(i.body)) as R; rpclar.push({ nom, b });
    return rpc[nom] ? Response.json(rpc[nom](b)) : Response.json({ code: 'PGRST202' }, { status: 404 });
  }));
  env = { SUPABASE_URL: 'https://p.supabase.co', SUPABASE_KEY: 'k', SESSIYA_KALIT: 'x', SUHBAT: { fetch: (r: Request) => marshrut(r, t.bogliqlik()) },
    R2_CANONICAL: { put: async (k: string, b: Uint8Array) => { r2.set(k, new Uint8Array(b)); return {}; }, get: async (k: string) => (r2.has(k) ? { body: new Response(r2.get(k) as never).body } : null), head: async () => null, delete: async () => undefined } } as never;
});
afterEach(() => vi.unstubAllGlobals());

const amal = async (a: typeof A1, b: R) => { const r = await suhbatAmal(env, a, b); return { status: r.status, ...(await r.json() as R) } as R & { status: number; xabar: R; code: string }; };
const yoz = async (sid: string, a: typeof A1, matn: string) => (await amal(a, { amal: 'yubor', suhbat: sid, klient_id: uuid(), matn })).xabar;
function yukla(a: typeof A1, sid: string, o: { nom?: string; mime?: string; bayt?: Uint8Array; matn?: string; eskiz?: string; klient?: string } = {}) {
  const f = new FormData();
  f.set('fayl', new File([(o.bayt ?? new Uint8Array([1, 2, 3])) as never], o.nom ?? 'rasm.png', { type: o.mime ?? 'image/png' }));
  f.set('suhbat', sid); f.set('klient_id', o.klient ?? uuid());
  if (o.matn) f.set('matn', o.matn); if (o.eskiz) f.set('eskiz', o.eskiz);
  return mediaAmal(env, a, new Request('https://q.test/api/suhbat-media', { method: 'POST', body: f }));
}
const ol = (a: typeof A1, sid: string, seq: unknown, q = '') => mediaAmal(env, a, new Request(`https://q.test/api/suhbat-media?suhbat=${sid}&seq=${seq}${q}`));

describe('fayl va rasm', () => {
  it('a\'zo yuboradi, boshqa a\'zo oladi; kompaniya guruhida hajm kompaniya diskidan; diskda nom takrorlanmaydi', async () => {
    const klient = uuid();
    const x = (await (await yukla(A1, G, { matn: 'izoh', eskiz: 'data:image/png;base64,AAAA', klient })).json() as R).xabar as R;
    expect(x).toMatchObject({ turi: 'media', matn: 'izoh', media: { nom: 'rasm.png', mime: 'image/png', bayt: 3, eskiz: 'data:image/png;base64,AAAA', hisob: { turi: 'kompaniya', id: 7 } } });
    expect(rpclar.find(r => r.nom === 't2_hm_yuklash_reserve_v1')!.b).toMatchObject({ p_actor: 1, p_kompaniya: 7, p_nom: `Suhbat ${klient.slice(0, 8)} rasm.png`, p_operation_id: klient });
    const r = await ol(A2, G, x.seq, '&korish=1');
    expect([r.status, r.headers.get('Content-Type'), [...new Uint8Array(await r.arrayBuffer())]]).toEqual([200, 'image/png', [1, 2, 3]]);
    expect(r.headers.get('Content-Disposition')).toMatch(/^inline/);
  });
  it('BEGONA: na yuklay oladi (diskka ham tushmaydi), na ola oladi; kompaniyadan chiqqan a\'zo ham', async () => {
    const seq = ((await (await yukla(A1, G)).json() as R).xabar as R).seq;
    rpclar = []; r2.clear();
    for (const a of [BEGONA, TOMON, { u: 2, k: [] }]) {
      expect((await yukla(a, G)).status).toBe(403); expect((await ol(a, G, seq)).status).toBe(403);
    }
    expect([rpclar.length, r2.size]).toEqual([0, 0]);
  });
  it('kompaniya diskiga yozish huquqi yo\'q xodim: o\'z diskidan; kvota tugasa sababi bilan qaytadi va xabar yozilmaydi', async () => {
    const asl = rpc.t2_hm_yuklash_reserve_v1;
    rpc.t2_hm_yuklash_reserve_v1 = b => (b.p_kompaniya === 7 ? { ok: false, code: 'RUXSAT_YOQ' } : asl(b));
    expect(((await (await yukla(A2, G)).json() as R).xabar as R).media).toMatchObject({ hisob: { turi: 'foydalanuvchi', id: 2 } });
    rpc.t2_hm_yuklash_reserve_v1 = () => ({ ok: false, code: 'KVOTA_TUGADI', ishlatilgan: 5, limit: 4 });
    const r = await yukla(A1, G); expect([r.status, await r.json()]).toEqual([413, { ok: false, code: 'KVOTA_TUGADI', ishlatilgan: 5, limit: 4, kompaniya: true }]);
    expect(((await amal(A1, { amal: 'tarix', suhbat: G })).xabarlar as R[]).length).toBe(1);
  });
  it('server faqat {ok:true} bersa (kalitsiz) — xabar yozilmaydi; bajariladigan va juda katta fayl rad', async () => {
    rpc.t2_hm_yuklab_v1 = () => ({ ok: true }); expect((await yukla(A1, G)).status).toBe(502);
    expect((await yukla(A1, G, { nom: 'a.exe', mime: 'application/x-msdownload' })).status).toBe(415);
    expect((await yukla(A1, G, { bayt: new Uint8Array(SUHBAT_FAYL_MAX + 1) })).status).toBe(413);
    expect((await amal(A1, { amal: 'tarix', suhbat: G })).xabarlar).toEqual([]);
  });
  it('HTML/SVG hech qachon brauzerda ochilmaydi; o\'chirilgan xabar fayli berilmaydi; bloklangan 1:1 ga yuborilmaydi', async () => {
    const x = (await (await yukla(A1, DM, { nom: 'a.svg', mime: 'image/svg+xml' })).json() as R).xabar as R;
    expect(x.media).toMatchObject({ hisob: { turi: 'foydalanuvchi', id: 1 } });
    const r = await ol(TOMON, DM, x.seq, '&korish=1'); expect([r.headers.get('Content-Type'), r.headers.get('Content-Disposition')!.slice(0, 10)]).toEqual(['application/octet-stream', 'attachment']);
    expect((await amal(A1, { amal: 'ochir', suhbat: DM, seq: x.seq })).status).toBe(200); expect((await ol(TOMON, DM, x.seq)).status).toBe(404);
    rpc.t2_suhbat_yozish_mumkin_v1 = () => ({ ok: true, mumkin: false }); expect((await yukla(A1, DM)).status).toBe(403);
  });
});

describe('QURAI hujjati', () => {
  const karta = { jadval: 't2_akt', id: 41 };
  it('faqat hujjatni ko\'ra oladigan odam biriktiradi; suhbatga raqam yozilmaydi; begona tomon kartani yopiq oladi', async () => {
    expect((await amal(TOMON, { amal: 'karta_yubor', suhbat: DM, klient_id: uuid(), karta })).code).toBe('HUJJAT_YOPIQ');
    const x = (await amal(A1, { amal: 'karta_yubor', suhbat: DM, klient_id: uuid(), karta, matn: 'Qarang' })).xabar;
    expect(x).toMatchObject({ karta, matn: '📄 F-2\nQarang' });
    const tarix = await amal(TOMON, { amal: 'tarix', suhbat: DM }); const k = await amal(TOMON, { amal: 'kartalar', havolalar: [karta] });
    expect(k.kartalar).toEqual([{ ...karta, ochiq: false }]); expect(JSON.stringify([tarix, k])).not.toContain('MAXFIY');
    expect((await amal(BEGONA, { amal: 'tarix', suhbat: DM })).status).toBe(403);
  });
  it('server funksiyasi yo\'q yoki faqat {ok:true} — FUNKSIYA_YOQ, xabar yozilmaydi', async () => {
    delete rpc.t2_suhbat_hujjat_karta_v1;
    for (const b of [{ amal: 'kartalar', havolalar: [karta] }, { amal: 'karta_yubor', suhbat: DM, klient_id: uuid(), karta }, { amal: 'hujjat_tanla', kompaniya_id: 7, jadval: 't2_akt' }]) expect((await amal(A1, b)).code).toBe('FUNKSIYA_YOQ');
    rpc.t2_suhbat_hujjat_karta_v1 = rpc.t2_suhbat_hujjat_tanla_v1 = () => ({ ok: true });
    expect((await amal(A1, { amal: 'kartalar', havolalar: [karta] })).code).toBe('FUNKSIYA_YOQ');
    expect((await amal(A1, { amal: 'karta_yubor', suhbat: DM, klient_id: uuid(), karta })).code).toBe('HUJJAT_YOPIQ');
    expect((await amal(A1, { amal: 'hujjat_tanla', kompaniya_id: 7, jadval: 't2_akt' })).code).toBe('FUNKSIYA_YOQ');
  });
  it('tanlov faqat sessiyadagi o\'z kompaniyasi bo\'yicha; noto\'g\'ri havola rad', async () => {
    expect((await amal(A1, { amal: 'hujjat_tanla', kompaniya_id: 8, jadval: 't2_akt' })).code).toBe('RUXSAT_YOQ'); expect(rpclar).toHaveLength(0);
    for (const havolalar of [[], [{ jadval: 't2_tolov', id: 1 }], [{ jadval: 't2_akt', id: '1' }], Array(51).fill(karta), null]) expect((await amal(A1, { amal: 'kartalar', havolalar })).status).toBe(400);
  });
});

describe('uzatish, tahrir, qidiruv, blok', () => {
  it('uzatish: manba mazmuni serverdan olinadi, asl muallif saqlanadi; o\'qiy olmagan odam uzata olmaydi', async () => {
    const x = await yoz(G, A2, 'Asl gap');
    const u = (await amal(A1, { amal: 'uzat', suhbat: G, seq: x.seq, qayerga: DM, klient_id: uuid(), matn: 'soxta' })).xabar;
    expect(u).toMatchObject({ suhbat: DM, muallif: 1, matn: 'Asl gap', forward: { muallif: 2, vaqt: x.vaqt } });
    for (const a of [BEGONA, TOMON]) expect((await amal(a, { amal: 'uzat', suhbat: G, seq: x.seq, qayerga: DM, klient_id: uuid() })).status).toBe(403);
    expect((await amal(A1, { amal: 'uzat', suhbat: G, seq: x.seq, qayerga: 'dm-2-3', klient_id: uuid() })).status).toBeGreaterThanOrEqual(400);
    const f = ((await (await yukla(A1, G)).json() as R).xabar as R);
    const fu = (await amal(A1, { amal: 'uzat', suhbat: G, seq: f.seq, qayerga: DM, klient_id: uuid() })).xabar;
    expect((await ol(TOMON, DM, fu.seq)).status).toBe(200); expect((await ol(TOMON, G, f.seq)).status).toBe(403);
    await amal(A1, { amal: 'ochir', suhbat: G, seq: f.seq }); expect((await amal(A1, { amal: 'uzat', suhbat: G, seq: f.seq, qayerga: DM, klient_id: uuid() })).code).toBe('XABAR_OCHIRILGAN');
  });
  it('tahrir/o\'chirish faqat muallifga; reaksiya a\'zoga; begonaga hech biri', async () => {
    const x = await yoz(G, A1, 'birinchi');
    expect((await amal(A2, { amal: 'tahrir', suhbat: G, seq: x.seq, matn: 'boshqa' })).status).toBe(403);
    expect((await amal(A1, { amal: 'tahrir', suhbat: G, seq: x.seq, matn: 'ikkinchi' })).xabar).toMatchObject({ matn: 'ikkinchi' });
    expect((await amal(A2, { amal: 'reaksiya', suhbat: G, seq: x.seq, e: '👍' })).xabar.reaksiyalar).toEqual([{ e: '👍', u: [2] }]);
    for (const b of [{ amal: 'tahrir', matn: 'z' }, { amal: 'ochir' }, { amal: 'reaksiya', e: '👍' }, { amal: 'sozla', ovozsiz: true }]) expect((await amal(BEGONA, { ...b, suhbat: G, seq: x.seq })).status).toBeGreaterThanOrEqual(403);
  });
  it('qidiruv: faqat o\'z suhbatlari ichida', async () => {
    await yoz(G, A1, 'armatura keldi'); await yoz(DM, A1, 'armatura narxi');
    const top = async (a: typeof A1, q: R = {}) => (((await amal(a, { amal: 'xabar_qidir', soz: 'armatura', ...q })).xabarlar as R[] | undefined) ?? []).map(x => x.suhbat).sort();
    expect(await top(A1)).toEqual([DM, G]); expect(await top(A2)).toEqual([G]); expect(await top(TOMON)).toEqual([DM]); expect(await top(BEGONA)).toEqual([]);
    expect(await top(A2, { suhbat: G })).toEqual([G]); expect((await amal(BEGONA, { amal: 'xabar_qidir', soz: 'armatura', suhbat: G })).status).toBe(403);
  });
  it('blok suhbatning o\'ziga ham yoziladi (WebSocket yo\'li bazaga bormaydi); qadash/ovozsiz ro\'yxatda qaytadi', async () => {
    await amal(TOMON, { amal: 'blok', id: 1, yoq: true });
    expect((await t.chat(DM).yubor({ u: 1, kompaniyalar: [7] }, { klient_id: uuid(), matn: 'salom' })).ok).toBe(false);
    await amal(TOMON, { amal: 'blok', id: 1, yoq: false });
    expect((await t.chat(DM).yubor({ u: 1, kompaniyalar: [7] }, { klient_id: uuid(), matn: 'salom' })).ok).toBe(true);
    await amal(A1, { amal: 'sozla', suhbat: G, qadalgan: true, begona: 1 });
    rpc.t2_suhbat_faollik_yoz_v1 = () => ({ ok: true });
    expect(((await amal(A1, { amal: 'royxat' })).sozlamalar as R)[G]).toMatchObject({ qadalgan: true, ovozsiz: false, arxiv: false });
    expect((await amal(A1, { amal: 'sozla', suhbat: G })).status).toBe(400);
  });
});
