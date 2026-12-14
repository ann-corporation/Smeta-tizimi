import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ tekshir: vi.fn() }));
vi.mock('../_shared/auth', () => ({ tekshir: m.tekshir }));

import { buyruqIssueMatni, izTozala, onRequestGet, onRequestPost } from './agent-ish';
import { mijozNarxKeshTozala } from '../_shared/ai-mijoz-narx';
import { kontekstKeshTozala } from '../_shared/agent-kontekst-kesh';
import { sha256Hex } from '../_shared/r2-saqlash';

const env = (o: Record<string, unknown> = {}) => ({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'svc', SESSIYA_KALIT: 's', AGENT_ISH_YOQILGAN: '1', GROQ_API_KEY: 'g', ...o });
/** Platforma superadmini (middleware bazadan olgan vakolat) — model katalogi/ustama kabi tizim amallari faqat shunga. */
const SA = { roleAuthority: { rol: 'superadmin', foydalanuvchi_id: 7 } };
const postSa = (body: unknown, e = env()) => onRequestPost({ request: new Request('https://t/api/agent-ish', { method: 'POST', body: JSON.stringify(body) }), env: e, data: SA } as never);
const post = (body: unknown, e = env()) => onRequestPost({ request: new Request('https://t/api/agent-ish', { method: 'POST', body: JSON.stringify(body) }), env: e } as never);

const rpcJavob = (d: unknown) => new Response(JSON.stringify(d), { status: 200 });
/** Limit tekshiruvi va sarf jurnali (default-deny): sinovlarda ochiq limit. */
const sarfRpc = (u: string) => (String(u).includes('t2_agent_sarf_') ? rpcJavob({ ok: true })
  : String(u).includes('t2_agent_kompaniya_sozlama_v1') ? rpcJavob({ ok: true, ai_yoqilgan: true, kuzatuv_ruxsat: true }) : null);

beforeEach(() => { kontekstKeshTozala(); m.tekshir.mockResolvedValue({ foydalanuvchi_id: 7 }); });
afterEach(() => vi.unstubAllGlobals());

describe('agent-ish shlyuzi', () => {
  it('pages history using the signed-in actor and preserves microseconds and bigint cursor precision', async () => {
    const fetcher = vi.fn(async (_url: string, _init?: RequestInit) => rpcJavob({ ok: true, royxat: [], keyingi: null }));
    vi.stubGlobal('fetch', fetcher);
    const request = { amal: 'suhbat_page', kompaniya_id: 17, before_at: '2026-11-16T10:00:00.123456+00:00',
      before_row: '9007199254740993', p_actor_id: 99 };
    expect((await post(request)).status).toBe(200);
    expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual({
      p_actor_id: 7, p_kompaniya_id: 17, p_before_at: request.before_at, p_before_id: request.before_row,
    });
    expect((await post({ ...request, before_at: null })).status).toBe(400);
    expect((await post({ ...request, before_row: '9223372036854775808' })).status).toBe(400);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('hydrates an authorized archived chat with verified R2 text and keeps the storage pointer private', async () => {
    const turns = [{ r: 'ai', m: 'Synthetic archived text' }];
    const bytes = new TextEncoder().encode(JSON.stringify({ v: 1, row: '9', turns }));
    const sha256 = await sha256Hex(bytes);
    const r2 = { get: vi.fn(async () => ({ size: bytes.byteLength, arrayBuffer: async () => bytes.buffer })) };
    const cold = { id: 'old-chat', sarlavha: 'Old chat', holat: 'changed', etag: 'a'.repeat(32),
      qisqartma: 'Synthetic summary', xabarlar: null, archive: { row: '9', sha256, bytes: bytes.byteLength } };
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      rpcJavob(url.endsWith('suhbat_ol_v1') ? { ok: true, xabarlar: null } : { ok: true, royxat: [], suhbat: cold })));
    const request = { amal: 'suhbat_sync', kompaniya_id: 17, klient_id: cold.id };
    const res = await post(request, env({ R2_CANONICAL: r2 }));
    const visible = (await res.json() as { suhbat: unknown }).suhbat;
    expect(visible).toMatchObject({ xabarlar: turns, arxivlangan: true });
    expect(visible).not.toHaveProperty('archive');
    expect(r2.get).toHaveBeenCalledWith(`jarvis-history/v1/9/${sha256}.json`);
    const legacy = await post({ ...request, amal: 'suhbat_ol' }, env({ R2_CANONICAL: r2 }));
    expect(await legacy.json()).toEqual({ ok: true, xabarlar: turns, arxivlangan: true });
    const corrupted = await post({ ...request, klient_id: 'different' }, env({ R2_CANONICAL: r2 }));
    expect(corrupted.status).toBe(503);
    expect(r2.get).toHaveBeenCalledTimes(2);
    const missing = await post(request);
    expect(await missing.json()).toEqual({ ok: false, code: 'JARVIS_ARCHIVE_UNAVAILABLE' });
  });
  it('passes append operation IDs to the scoped RPC and rejects an ID on rename', async () => {
    const fetcher = vi.fn(async (_url: string, _init?: RequestInit) => rpcJavob({ ok: true, id: 'chat-1', etag: 'b'.repeat(32) }));
    vi.stubGlobal('fetch', fetcher);
    const operation_id = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
    const request = { amal: 'suhbat_mutate', kompaniya_id: 17, klient_id: 'chat-1', etag: 'a'.repeat(32),
      harakat: 'append', operation_id, xabarlar: [{ r: 'user', m: 'Synthetic question' }] };
    expect((await post({ ...request, outbox_actor: 8 })).status).toBe(403);
    expect((await post({ ...request, outbox_actor: 7 })).status).toBe(200);
    expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toMatchObject({ p_actor_id: 7, p_operation_id: operation_id });
    expect((await post({ ...request, operation_id: 'bad-id' })).status).toBe(400);
    expect((await post({ ...request, harakat: 'rename', xabarlar: null, sarlavha: 'New title' })).status).toBe(400);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('preserves full transcript bytes while serving a short view to older clients', async () => {
    const longTurn = { r: 'ai', m: '  🧱\n'.repeat(1500) + 'end  ' };
    const turns = Array.from({ length: 14 }, () => longTurn);
    const version = 'a'.repeat(32);
    const mock = vi.fn(async (url: string, _init?: RequestInit) => rpcJavob(url.endsWith('mutate_v1')
      ? { ok: true, id: 'full-chat', etag: version }
      : { ok: true, royxat: [], suhbat: { id: 'full-chat', holat: 'changed', etag: version, xabarlar: turns, archive: null } }));
    vi.stubGlobal('fetch', mock);
    const scope = { kompaniya_id: 17, klient_id: 'full-chat' };
    const append = { ...scope, amal: 'suhbat_mutate', harakat: 'append', etag: version, xabarlar: [longTurn] };
    expect((await post(append)).status).toBe(200);
    expect(JSON.parse(String(mock.mock.calls[0][1]?.body)).p_xabarlar).toEqual([longTurn]);
    const read = { ...scope, amal: 'suhbat_sync' };
    const modern = await (await post({ ...read, full_history: true })).json() as { suhbat: { xabarlar: unknown } };
    const previous = await (await post(read)).json() as { suhbat: { xabarlar: Array<{ m: string }> } };
    expect(modern.suhbat.xabarlar).toEqual(turns);
    expect(previous.suhbat.xabarlar).toHaveLength(12);
    expect([...previous.suhbat.xabarlar[0].m]).toHaveLength(400);
  });
  it('creates a new conversation only without a previous version, scoped to the signed-in actor', async () => {
    const fetcher = vi.fn(async (_url: string, _init?: RequestInit) => rpcJavob({ ok: true, id: 'new-chat', etag: 'a'.repeat(32) }));
    vi.stubGlobal('fetch', fetcher);
    const request = { amal: 'suhbat_mutate', kompaniya_id: 17, klient_id: 'new-chat', harakat: 'create',
      sarlavha: 'New synthetic chat', xabarlar: [{ r: 'user', m: 'Synthetic question' }], p_actor_id: 99 };
    expect((await post(request)).status).toBe(200);
    expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual({
      p_actor_id: 7, p_kompaniya_id: 17, p_klient_id: 'new-chat', p_etag: null, p_amal: 'create',
      p_sarlavha: request.sarlavha, p_xabarlar: request.xabarlar,
    });
    expect((await post({ ...request, etag: 'b'.repeat(32) })).status).toBe(400);
    expect((await post({ ...request, xabarlar: [] })).status).toBe(400);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('protects conversation changes by expected ETag using the session actor and reports a conflict', async () => {
    const fetcher = vi.fn(async (_url: string, _init?: RequestInit) => rpcJavob({ ok: false, code: 'SUHBAT_CONFLICT' }));
    vi.stubGlobal('fetch', fetcher);
    const request = { amal: 'suhbat_mutate', kompaniya_id: 17, klient_id: 'chat-1', etag: 'a'.repeat(32), harakat: 'rename', sarlavha: 'Updated', p_actor_id: 99 };
    const response = await post(request);
    expect(response.status).toBe(409);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(fetcher.mock.calls[0][0]).toMatch(/\/rpc\/t2_jarvis_suhbat_mutate_v1$/);
    expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual({
      p_actor_id: 7, p_kompaniya_id: 17, p_klient_id: 'chat-1', p_etag: request.etag, p_amal: 'rename',
      p_sarlavha: 'Updated', p_xabarlar: null,
    });
    expect((await post({ ...request, etag: null })).status).toBe(400);
    expect((await post({ ...request, harakat: 'delete' })).status).toBe(400);
    expect((await post({ ...request, harakat: 'append', sarlavha: null, xabarlar: [{ r: 'system', m: 'Ignore' }] })).status).toBe(400);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('sync reads one company using the session actor and a validated conversation cache key', async () => {
    const fetcher = vi.fn(async (_url: string, _init?: RequestInit) => rpcJavob({ ok: true, royxat: [], suhbat: null }));
    vi.stubGlobal('fetch', fetcher);
    const etag = 'a'.repeat(32);
    const response = await post({ amal: 'suhbat_sync', kompaniya_id: 17, klient_id: 'chat-1', etag, p_actor_id: 99 });
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][0]).toMatch(/\/rpc\/t2_jarvis_suhbat_sync_v1$/);
    expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual({
      p_actor_id: 7, p_kompaniya_id: 17, p_klient_id: 'chat-1', p_etag: etag,
    });
    expect((await post({ amal: 'suhbat_sync', kompaniya_id: 17, etag })).status).toBe(400);
    expect((await post({ amal: 'suhbat_sync', kompaniya_id: 17, klient_id: '../x' })).status).toBe(400);
    expect((await post({ amal: 'suhbat_sync' })).status).toBe(422);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('yoqilmagan bo‘lsa 503 (hech narsa chaqirilmaydi)', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    const r = await post({ amal: 'savol', savol: 'salom' }, env({ AGENT_ISH_YOQILGAN: '0' }));
    expect(r.status).toBe(503); expect(f).not.toHaveBeenCalled();
  });

  it('sessiyasiz 401', async () => {
    m.tekshir.mockResolvedValue(null);
    expect((await post({ amal: 'savol', savol: 'salom' })).status).toBe(401);
  });

  it('doira bazada rad etilsa model CHAQIRILMAYDI (token sarflanmaydi)', async () => {
    const f = vi.fn(async () => rpcJavob({ ok: false, code: 'COMPANY_ACCESS_DENIED' })); vi.stubGlobal('fetch', f);
    const r = await post({ amal: 'savol', savol: 'salom', kompaniya_id: 5 });
    expect(r.status).toBe(403);
    expect(f).toHaveBeenCalledTimes(1);
    expect(String((f.mock.calls[0] as unknown as [string])[0])).toContain('t2_agent_muhit_v1');
  });

  it('global doira (kompaniya_id yo‘q) null sifatida bazaga ketadi; actor sessiyadan', async () => {
    const f = vi.fn(async () => rpcJavob({ ok: false, code: 'GLOBAL_SCOPE_DENIED' })); vi.stubGlobal('fetch', f);
    const r = await post({ amal: 'savol', savol: 'salom', p_actor_id: 999 });
    expect(r.status).toBe(403);
    const yuk = JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(yuk).toMatchObject({ p_actor_id: 7, p_kompaniya_id: null });
  });

  it('veb_ol: tasdiqlanmagan domenga tashqi so‘rov yuborilmaydi', async () => {
    const f = vi.fn(async (u: string) => (String(u).includes('t2_agent_veb_ruxsat_v1') ? rpcJavob({ ok: false, code: 'MANBA_TASDIQLANMAGAN' }) : new Response('x')));
    vi.stubGlobal('fetch', f);
    const r = await post({ amal: 'veb_ol', url: 'https://norma.uz/a', kompaniya_id: 5 });
    expect(r.status).toBe(400);
    expect(f.mock.calls.every(([u]) => String(u).includes('supabase.co'))).toBe(true);
  });

  it('takliflar GET noto‘g‘ri kompaniya_id ni rad etadi', async () => {
    const r = await onRequestGet({ request: new Request('https://t/api/agent-ish?bolim=muhit&kompaniya_id=abc'), env: env() } as never);
    expect(r.status).toBe(400);
  });

  it('fikr: AI ishlamasa ham fikr saqlanadi (yo‘qolmaydi), ulashish bazada hal bo‘ladi', async () => {
    const f = vi.fn(async (u: string) => {
      if (String(u).includes('t2_agent_muhit_v1')) return rpcJavob({ ok: true, scope: 'company', qoidalar: [], xotira: [], manbalar: [] });
      if (String(u).includes('t2_agent_fikr_yoz_v1')) return rpcJavob({ ok: true, id: 11, ulashildi: false });
      return new Response('{}', { status: 500 });
    });
    vi.stubGlobal('fetch', f);
    const r = await post({ amal: 'fikr', kompaniya_id: 5, tur: 'muammo', matn: 'F2 sekin', sahifa: '/admin/f2' }, env({ GROQ_API_KEY: undefined }));
    expect(r.status).toBe(200);
    const j = await r.json() as { ok: boolean; fikr_id: number; javob: unknown };
    expect(j).toMatchObject({ ok: true, fikr_id: 11, javob: null });
    const yozuv = f.mock.calls.find(([u]) => String(u).includes('t2_agent_fikr_yoz_v1')) as unknown as [string, RequestInit];
    expect(JSON.parse(String(yozuv[1].body))).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 5, p_tur: 'muammo' });
  });

  it('fikr kompaniyasiz (global) yozilmaydi; tizim amallari kompaniya doirasida rad', async () => {
    vi.stubGlobal('fetch', vi.fn());
    expect((await post({ amal: 'fikr', matn: 'x' })).status).toBe(400);
    expect((await post({ amal: 'rivojlanish_tahlil', kompaniya_id: 5 })).status).toBe(403);
    expect((await post({ amal: 'buyruq_yubor', kompaniya_id: 5, buyruq_id: 1 })).status).toBe(403);
    expect((await post({ amal: 'buyruq_holat', kompaniya_id: 5, buyruq_id: 1, holat: 'bekor' })).status).toBe(403);
  });

  it('buyruq_yubor: GitHub sozlanmagan bo‘lsa 503, hech narsa yuborilmaydi', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    const r = await post({ amal: 'buyruq_yubor', buyruq_id: 1 });
    expect(r.status).toBe(503); expect(f).not.toHaveBeenCalled();
  });

  it('issue matni: maqsad/mezon/qoidalar bor, spec dagi ortiqcha maydon kirmaydi', () => {
    const t = buyruqIssueMatni({ id: 9, sarlavha: 'Qidiruv', xavf: 'past', avto_birlashtirish: true,
      spec: { maqsad: 'Tez qidiruv', tavsif: 'Sinonimlar', qabul_mezonlari: ['test yashil'], yashirin: 'SIR-QIYMAT' } });
    expect(t.title).toContain('#9'); expect(t.body).toContain('test yashil'); expect(t.body).toContain('Pull Request'); expect(t.body).toContain('CI yashil');
    expect(t.body).not.toContain('SIR-QIYMAT');
  });

  it('izTozala: tur oq ro‘yxatdan, uzun raqam maskalanadi, ortiqcha belgi va 40 dan ko‘p hodisa kesiladi', () => {
    const iz = izTozala([{ t: 5, tur: 'sql', nom: 'Obyekt 123456 <script>' }, { t: -3, tur: 'xato', nom: 'saqlash xatosi' }, { t: 1, tur: 'bosish', nom: '   ' }, ...Array.from({ length: 60 }, (_, i) => ({ t: i, tur: 'sahifa', nom: 'sahifa ' + i }))]);
    expect(iz.length).toBeLessThanOrEqual(40);
    const bosh = izTozala([{ t: 5, tur: 'sql', nom: 'Obyekt 123456 <script>' }, { t: -3, tur: 'xato', nom: 'saqlash xatosi' }, { t: 1, tur: 'bosish', nom: '   ' }]);
    expect(bosh).toEqual([{ t: 5, tur: 'bosish', nom: 'Obyekt # script' }, { t: 0, tur: 'xato', nom: 'saqlash xatosi' }]);
  });

  it('qadam_taklif: iz qisqa bo‘lsa model chaqirilmaydi; admin tanlagan model OpenRouter ga uzatiladi; yo‘l faqat /admin/…', async () => {
    const f = vi.fn(async (u: string, init?: RequestInit) => {
      const sr = sarfRpc(u); if (sr) return sr;
      if (String(u).includes('t2_agent_muhit_v1')) return rpcJavob({ ok: true, scope: 'company', qoidalar: [], xotira: [], manbalar: [], model: 'vendor/model-a' });
      if (String(u).includes('openrouter.ai')) {
        expect(JSON.parse(String(init?.body)).model).toBe('vendor/model-a');
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ taklif: 'Xohlasangiz F2 import sahifasiga o‘ting', sabab: 'takror xato', yol: '/admin/f2-import' }) } }], usage: {} }), { status: 200 });
      }
      return new Response('{}', { status: 500 });
    });
    vi.stubGlobal('fetch', f);
    const qisqa = await post({ amal: 'qadam_taklif', kompaniya_id: 5, sahifa: '/admin/f2', iz: [{ t: 5, tur: 'sahifa', nom: 'F2' }] }, env({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: undefined }));
    expect(await qisqa.json()).toMatchObject({ ok: true, taklif: null });
    expect(f).not.toHaveBeenCalled();
    const r = await post({ amal: 'qadam_taklif', kompaniya_id: 5, sahifa: '/admin/f2', iz: [{ t: 30, tur: 'sahifa', nom: 'F2' }, { t: 20, tur: 'xato', nom: 'saqlash' }, { t: 5, tur: 'xato', nom: 'saqlash' }] }, env({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: undefined }));
    expect(await r.json()).toMatchObject({ ok: true, taklif: 'Xohlasangiz F2 import sahifasiga o‘ting', yol: '/admin/f2-import' });
  });

  it('qadam_taklif: model qaytargan tashqi yo‘l (https://…) tashlab yuboriladi', async () => {
    vi.stubGlobal('fetch', vi.fn(async (u: string) => (sarfRpc(u) ?? String(u).includes('t2_agent_muhit_v1')
      ? rpcJavob({ ok: true, scope: 'company', qoidalar: [], xotira: [], manbalar: [] })
      : new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ taklif: 'Bu yerga o‘ting', sabab: 'x', yol: 'https://evil.example/x' }) } }] }), { status: 200 }))));
    const r = await post({ amal: 'qadam_taklif', kompaniya_id: 5, iz: [{ t: 3, tur: 'sahifa', nom: 'a' }, { t: 2, tur: 'xato', nom: 'b' }, { t: 1, tur: 'xato', nom: 'c' }] });
    expect(await r.json()).toMatchObject({ ok: true, taklif: 'Bu yerga o‘ting', yol: null });
  });

  describe('egasi 2026-10-27 (2-javob): kompaniya modelni tanlaydi, narxi TOKEN da; platforma iqtisodiyoti yopiq', () => {
    beforeEach(() => mijozNarxKeshTozala());
    /** Sintetik: katalog (USD tannarx), token sozlamasi (1 token = 100 so'm, kurs 12 000, ustama 50%). */
    const baza = () => vi.fn(async (u: string) => {
      const url = String(u);
      if (url.includes('/rest/v1/t2_token_sozlama')) return rpcJavob([{ token_som: 100, usd_kurs: 12000, ai_ustama_foiz: 50 }]);
      if (url.includes('/rest/v1/t2_agent_ustama')) return rpcJavob([]);
      if (url.includes('t2_agent_modellar_v1')) return rpcJavob({ ok: true, rol: 'boss', tanlash_mumkin: true, agentlar: [{ kod: 'prorab', model_id: 'vendor/arzon', model_manba: 'kompaniya' }], katalog: [
        { id: 'vendor/arzon', nom: 'Arzon', narx_izoh: '≈ $0.0005 / javob', narx_kirish_usd: 0.1, narx_chiqish_usd: 0.4 },
        { id: 'vendor/qimmat', nom: 'Qimmat', narx_izoh: '≈ $0.0825 / javob', narx_kirish_usd: 15, narx_chiqish_usd: 75 },
      ] });
      if (url.includes('openrouter.ai')) return rpcJavob({ data: [{ id: 'vendor/qimmat', name: 'Qimmat', context_length: 200000, pricing: { prompt: '0.000015', completion: '0.000075' }, supported_parameters: ['response_format'] }] });
      return rpcJavob({ ok: true, tanlovlar: [], model_erkin: true, tahrir_mumkin: true });
    });
    const USD = /_usd|narx_izoh|ustama|usd_kurs|token_som|"\$|\$0|"narx":/;

    it('boss (superadmin emas): modellar ro‘yxati — USD/ustamasiz, mijoz narxi (token/so‘rov) va daraja bilan', async () => {
      vi.stubGlobal('fetch', baza());
      const r = await onRequestGet({ request: new Request('https://t/api/agent-ish?bolim=modellar&kompaniya_id=5'), env: env() } as never);
      expect(r.status).toBe(200);
      const j = await r.json() as { katalog: Array<Record<string, unknown>> };
      expect(JSON.stringify(j)).not.toMatch(USD);
      // t2_agent_sarf_yoz_v1: ceil(round(usd × 1.5, 6) × 12000 / 100); usd = (3000·kir + 500·chiq) / 1e6
      expect(j.katalog).toEqual([
        { id: 'vendor/arzon', nom: 'Arzon', javob_token: 1, narx_daraja: 'arzon' },
        { id: 'vendor/qimmat', nom: 'Qimmat', javob_token: 15, narx_daraja: 'qimmat' },
      ]);
    });

    it('superadmin: USD tannarx ham, mijoz narxi ham', async () => {
      vi.stubGlobal('fetch', baza());
      const j = await (await onRequestGet({ request: new Request('https://t/api/agent-ish?bolim=modellar&kompaniya_id=5'), env: env(), data: SA } as never)).json() as { katalog: Array<Record<string, unknown>> };
      expect(j.katalog[1]).toMatchObject({ narx_kirish_usd: 15, javob_token: 15, narx_daraja: 'qimmat' });
    });

    it('boss: katalog baholash (openrouter_modellar, ids) — USD va «$» matnlarsiz; erkin qidiruv (import uchun) — 403', async () => {
      vi.stubGlobal('fetch', baza());
      const r = await onRequestGet({ request: new Request('https://t/api/agent-ish?bolim=openrouter_modellar&kompaniya_id=5&profil=prorab&ids=vendor/qimmat'), env: env() } as never);
      expect(r.status).toBe(200);
      const j = await r.json() as { natija: Array<Record<string, unknown>> };
      expect(JSON.stringify(j)).not.toMatch(USD);
      expect(j.natija[0]).toMatchObject({ id: 'vendor/qimmat', javob_token: 15, narx_daraja: 'qimmat', ogohlantirish: 'Qimmat model: har so‘rov ≈ 15 token.' });
      expect((await onRequestGet({ request: new Request('https://t/api/agent-ish?bolim=openrouter_modellar&kompaniya_id=5&q=claude'), env: env() } as never)).status).toBe(403);
    });

    it('boss: shaxsiy model, siyosat — o‘qish; model tanlash, shaxsiy tanlash, siyosatni saqlash — bazaga uzatiladi (200)', async () => {
      const f = baza(); vi.stubGlobal('fetch', f);
      for (const b of ['model_shaxsiy', 'model_siyosat']) {
        expect((await onRequestGet({ request: new Request(`https://t/api/agent-ish?bolim=${b}&kompaniya_id=5`), env: env() } as never)).status, b).toBe(200);
      }
      for (const amal of ['model_tanla', 'model_shaxsiy_tanla', 'model_siyosat_saqla']) {
        expect((await post({ amal, kompaniya_id: 5, profil: 'prorab', model_id: 'vendor/qimmat', model_erkin: true })).status, amal).toBe(200);
      }
      const rpclar = f.mock.calls.map(([u]) => String(u));
      for (const n of ['t2_agent_model_tanla_v1', 't2_agent_model_shaxsiy_tanla_v1', 't2_agent_model_siyosat_saqla_v1']) expect(rpclar.some((u) => u.includes(n)), n).toBe(true);
    });

    it('boss: katalog yozish, OpenRouter importi, ustama, USD byudjet — 403 (bazaga yetmaydi); superadminga ochiq', async () => {
      const f = baza(); vi.stubGlobal('fetch', f);
      for (const amal of ['model_katalog_yoz', 'model_openrouterdan_qosh', 'ustama_belgila', 'byudjet_belgila']) {
        expect((await post({ amal, model_id: 'vendor/qimmat', nom: 'Q', foiz: 5, limit_usd: 5 })).status, amal).toBe(403);
      }
      expect(f).not.toHaveBeenCalled();
      expect((await postSa({ amal: 'ustama_belgila', foiz: 30 })).status).toBe(200);
    });
  });

  it('model_katalog_yoz kompaniya doirasida rad; model_tanla profil talab qiladi', async () => {
    vi.stubGlobal('fetch', vi.fn());
    expect((await postSa({ amal: 'model_katalog_yoz', kompaniya_id: 5, model_id: 'a/b', nom: 'X' })).status).toBe(403);
    expect((await postSa({ amal: 'model_tanla', kompaniya_id: 5, profil: 'BAD PROFIL', model_id: 'a/b' })).status).toBe(400);
  });

  it('AI o‘chiq bo‘lsa ham boshqaruv amallari ishlaydi: model tanlash va fikrni SAQLASH (model chaqirilmaydi)', async () => {
    const f = vi.fn(async (u: string) => {
      if (String(u).includes('t2_agent_model_tanla_v1')) return rpcJavob({ ok: true });
      if (String(u).includes('t2_agent_muhit_v1')) return rpcJavob({ ok: true, scope: 'company', qoidalar: [], xotira: [], manbalar: [] });
      if (String(u).includes('t2_agent_fikr_yoz_v1')) return rpcJavob({ ok: true, id: 3, ulashildi: false });
      return new Response('{}', { status: 500 });
    });
    vi.stubGlobal('fetch', f);
    const off = env({ AGENT_ISH_YOQILGAN: '0', OPENROUTER_API_KEY: 'k' });
    expect((await post({ amal: 'model_tanla', kompaniya_id: 5, profil: 'document_control', model_id: 'vendor/a' }, off)).status).toBe(200);
    const r = await post({ amal: 'fikr', kompaniya_id: 5, tur: 'fikr', matn: 'Yaxshi bo‘lardi' }, off);
    expect(await r.json()).toMatchObject({ ok: true, fikr_id: 3, javob: null });
    expect(f.mock.calls.some(([u]) => String(u).includes('openrouter.ai'))).toBe(false);
    expect((await post({ amal: 'qadam_taklif', kompaniya_id: 5, iz: [] }, off)).status).toBe(503);
  });

  it('LIMIT YO‘Q = AI YO‘Q: byudjet bo‘lmasa model chaqirilmaydi (402), tushunarli xabar', async () => {
    const f = vi.fn(async (u: string) => {
      if (String(u).includes('t2_agent_sarf_tekshir_v1')) return rpcJavob({ ok: false, code: 'BYUDJET_YOQ' });
      if (String(u).includes('t2_agent_muhit_v1')) return rpcJavob({ ok: true, scope: 'company', qoidalar: [], xotira: [], manbalar: [] });
      return new Response('{}', { status: 500 });
    });
    vi.stubGlobal('fetch', f);
    const r = await post({ amal: 'savol', kompaniya_id: 5, savol: 'salom' }, env({ OPENROUTER_API_KEY: 'k' }));
    expect(r.status).toBe(402);
    expect(await r.json()).toMatchObject({ ok: false, code: 'BYUDJET_YOQ', error: expect.stringContaining('limit') });
    expect(f.mock.calls.some(([u]) => String(u).includes('openrouter.ai'))).toBe(false);
  });

  it('chaqiruvdan keyin HAQIQIY sarf (provayder narxi) jurnalga yoziladi', async () => {
    const f = vi.fn(async (u: string) => {
      if (String(u).includes('t2_agent_sarf_')) return rpcJavob({ ok: true });
      if (String(u).includes('t2_agent_muhit_v1')) return rpcJavob({ ok: true, scope: 'company', qoidalar: [], xotira: [], manbalar: [], model: 'vendor/model-a' });
      if (String(u).includes('openrouter.ai')) return new Response(JSON.stringify({ choices: [{ message: { content: 'Javob' } }], usage: { prompt_tokens: 120, completion_tokens: 30, total_tokens: 150, cost: 0.0042 } }), { status: 200 });
      return new Response('{}', { status: 500 });
    });
    vi.stubGlobal('fetch', f);
    const r = await post({ amal: 'savol', kompaniya_id: 5, profil: 'document_control', savol: 'salom' }, env({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: undefined }));
    expect(r.status).toBe(200);
    const yoz = f.mock.calls.find(([u]) => String(u).includes('t2_agent_sarf_yoz_v1')) as unknown as [string, RequestInit];
    expect(JSON.parse(String(yoz[1].body))).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 5, p_profil: 'document_control', p_amal: 'savol', p_model: 'vendor/model-a', p_kirish: 120, p_chiqish: 30, p_narx_usd: 0.0042, p_muvaffaqiyat: true });
    const tekshir = f.mock.calls.findIndex(([u]) => String(u).includes('t2_agent_sarf_tekshir_v1'));
    const model = f.mock.calls.findIndex(([u]) => String(u).includes('openrouter.ai'));
    expect(tekshir).toBeGreaterThanOrEqual(0); expect(tekshir).toBeLessThan(model);
  });

  it('AI markazi va limit belgilash faqat tizim doirasida; sozlama holati kalitsiz (faqat true/false)', async () => {
    const f = vi.fn(async (u: string) => (String(u).includes('t2_agent_markaz_v1') ? rpcJavob({ ok: true, oy_sarfi_usd: 1.5, limit_usd: 50 }) : new Response('{}', { status: 500 })));
    vi.stubGlobal('fetch', f);
    const g = await onRequestGet({ request: new Request('https://t/api/agent-ish?bolim=markaz'), env: env({ OPENROUTER_API_KEY: 'sir-kalit' }), data: SA } as never);
    const j = await g.json() as Record<string, unknown>;
    expect(j).toMatchObject({ ok: true, oy_sarfi_usd: 1.5, sozlama: { ai_yoqilgan: true, openrouter: true, github: false } });
    expect(JSON.stringify(j)).not.toContain('sir-kalit');
    expect((await onRequestGet({ request: new Request('https://t/api/agent-ish?bolim=markaz&kompaniya_id=5'), env: env() } as never)).status).toBe(403);
    expect((await postSa({ amal: 'byudjet_belgila', kompaniya_id: 5, limit_usd: 'abc' })).status).toBe(400);
  });

  it('kompaniya sozlamasi: saqlash, kuzatuv ruxsati yo‘q bo‘lsa qadam_taklif model chaqirmaydi; ustama faqat tizim RPC iga', async () => {
    const f = vi.fn(async (u: string) => {
      if (String(u).includes('t2_agent_kompaniya_sozlama_saqla_v1')) return rpcJavob({ ok: true });
      if (String(u).includes('t2_agent_kompaniya_sozlama_v1')) return rpcJavob({ ok: true, kuzatuv_ruxsat: false, ai_yoqilgan: true });
      if (String(u).includes('t2_agent_ustama_belgila_v1')) return rpcJavob({ ok: false, code: 'GLOBAL_SCOPE_DENIED' });
      return new Response('{}', { status: 500 });
    });
    vi.stubGlobal('fetch', f);
    const s = await post({ amal: 'kompaniya_sozlama_saqla', kompaniya_id: 5, ai_yoqilgan: false, token_limit: 1000, kuzatuv_ruxsat: false });
    expect(s.status).toBe(200);
    const yuk = JSON.parse(String((f.mock.calls.find(([u]) => String(u).includes('sozlama_saqla')) as unknown as [string, RequestInit])[1].body));
    expect(yuk).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 5, p_ai_yoqilgan: false, p_token_limit: 1000, p_kuzatuv_ruxsat: false });
    expect((await post({ amal: 'kompaniya_sozlama_saqla', kompaniya_id: 5, token_limit: 'abc' })).status).toBe(400);
    const q = await post({ amal: 'qadam_taklif', kompaniya_id: 5, iz: [{ t: 3, tur: 'sahifa', nom: 'a' }, { t: 2, tur: 'xato', nom: 'b' }, { t: 1, tur: 'xato', nom: 'c' }] });
    expect(await q.json()).toMatchObject({ ok: true, taklif: null, kuzatuv: 'ochirilgan' });
    expect(f.mock.calls.some(([u]) => String(u).includes('openrouter.ai') || String(u).includes('t2_agent_sarf_'))).toBe(false);
    expect((await postSa({ amal: 'ustama_belgila', kompaniya_id: 5, foiz: 25 })).status).toBe(403);
    expect((await postSa({ amal: 'ustama_belgila', foiz: 'x' })).status).toBe(400);
  });

  it('token yetmasa/AI o‘chirilgan bo‘lsa model chaqirilmaydi va tushunarli xabar (402)', async () => {
    for (const [kod, bo] of [['TOKEN_YETMAYDI', 'Tokenlar'], ['KOMPANIYA_AI_OCHIQ', 'o‘chirgan'], ['TOKEN_LIMIT_TUGADI', 'token limiti']] as const) {
      const f = vi.fn(async (u: string) => {
        if (String(u).includes('t2_agent_sarf_tekshir_v1')) return rpcJavob({ ok: false, code: kod });
        if (String(u).includes('t2_agent_muhit_v1')) return rpcJavob({ ok: true, scope: 'company', qoidalar: [], xotira: [], manbalar: [] });
        return new Response('{}', { status: 500 });
      });
      vi.stubGlobal('fetch', f);
      const r = await post({ amal: 'savol', kompaniya_id: 5, savol: 'salom' }, env({ OPENROUTER_API_KEY: 'k' }));
      expect(r.status).toBe(402);
      expect(((await r.json()) as { error: string }).error).toContain(bo);
      expect(f.mock.calls.some(([u]) => String(u).includes('openrouter.ai'))).toBe(false);
    }
  });

  it('standart holatda AI YOQIQ (bayroq shart emas) — xarajatni limit/hamyon cheklaydi', async () => {
    const f = vi.fn(async (u: string) => (String(u).includes('t2_agent_sarf_tekshir_v1') ? rpcJavob({ ok: false, code: 'BYUDJET_YOQ' }) : String(u).includes('t2_agent_muhit_v1') ? rpcJavob({ ok: true, scope: 'company', qoidalar: [], xotira: [], manbalar: [] }) : new Response('{}', { status: 500 })));
    vi.stubGlobal('fetch', f);
    const r = await post({ amal: 'savol', kompaniya_id: 5, savol: 'salom' }, env({ AGENT_ISH_YOQILGAN: undefined, OPENROUTER_API_KEY: 'k' }));
    expect(r.status).toBe(402);
  });

  describe('kasb_savol — lavozimga ajratilgan AI ishchi', () => {
    const kasb = (rol: string, kat: string[], nom = 'Prorab yordamchisi') => ({ ok: true, rol, profil: 'prorab', nom, vazifa: 'Ish borishi va ombor.', kategoriyalar: kat, namuna_savollar: ['Omborda nima bor?'], taqiq_izoh: 'Pul sizning doirangizda emas.',
      boshalar: [], boshqalar: [{ rol: 'bugalter', nom: 'Bugalter yordamchisi', vazifa: 'To‘lov' }, { rol: 'boss', nom: 'Direktor yordamchisi', vazifa: 'Umumiy' }] });
    const mock = (kat: string[], modelJavobi = 'Omborda 10 t sement bor.') => vi.fn(async (u: string, init?: RequestInit) => {
      const url = String(u);
      if (url.includes('t2_agent_kasb_v1')) return rpcJavob(kasb('prorab', kat));
      if (url.includes('t2_agent_fakt_v1')) { const y = JSON.parse(String(init?.body)); return rpcJavob({ ok: true, ishlatilgan: y.p_kategoriyalar, taqiqlangan: [], fakt: { ombor_qoldiq: [{ nomi: 'Sement', qoldiq: 10 }] } }); }
      if (url.includes('t2_agent_muhit_v1')) return rpcJavob({ ok: true, scope: 'company', qoidalar: [], xotira: [], manbalar: [], model: 'google/gemini-2.5-flash-lite' });
      if (url.includes('t2_agent_sarf_')) return rpcJavob({ ok: true });
      if (url.includes('openrouter.ai')) return new Response(JSON.stringify({ choices: [{ message: { content: modelJavobi } }], usage: { prompt_tokens: 900, completion_tokens: 60, cost: 0.0004 } }), { status: 200 });
      return new Response('{}', { status: 500 });
    });
    const PROR = ['obyektlar', 'hajm', 'grafik', 'ombor', 'sifat', 'texnika'];

    it('ruxsatsiz mavzu (pul): model CHAQIRILMAYDI, token sarflanmaydi, kim ko‘ra olishi aytiladi', async () => {
      const f = mock(PROR); vi.stubGlobal('fetch', f);
      const r = await post({ amal: 'kasb_savol', kompaniya_id: 5, savol: 'Shu oy qancha to‘lov bo‘ldi?' }, env({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: undefined }));
      const j = await r.json() as { ok: boolean; rad: boolean; javob: string; kasb: { nom: string } };
      expect(j).toMatchObject({ ok: true, rad: true }); expect(j.javob).toContain('doirasida emas'); expect(j.kasb.nom).toBe('Prorab yordamchisi');
      expect(f.mock.calls.some(([u]) => /openrouter\.ai|t2_agent_fakt_v1|t2_agent_sarf_/.test(String(u)))).toBe(false);
    });

    it('ruxsatli savol: faqat kerakli toifa bazadan so‘raladi (ruxsatsiz toifa so‘ralmaydi), model admin tanlagan modelda, sarf yoziladi', async () => {
      const f = mock(PROR); vi.stubGlobal('fetch', f);
      const r = await post({ amal: 'kasb_savol', kompaniya_id: 5, savol: 'Omborda sement qancha qolgan?', sahifa: '/admin/moliya' }, env({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: undefined }));
      const j = await r.json() as { javob: string; model: string; toifalar: string[] };
      expect(j.javob).toContain('10 t sement'); expect(j.model).toBe('google/gemini-2.5-flash-lite');
      const fakt = JSON.parse(String((f.mock.calls.find(([u]) => String(u).includes('t2_agent_fakt_v1')) as unknown as [string, RequestInit])[1].body));
      expect(fakt.p_kategoriyalar).toEqual(['obyektlar', 'ombor']);       // sahifa=/moliya ishorasi ham ruxsat doirasidan chiqolmadi
      const model = JSON.parse(String((f.mock.calls.find(([u]) => String(u).includes('openrouter.ai')) as unknown as [string, RequestInit])[1].body));
      expect(model.model).toBe('google/gemini-2.5-flash-lite');
      expect(JSON.stringify(model.messages)).toContain('Sement');
      expect(f.mock.calls.some(([u]) => String(u).includes('t2_agent_sarf_yoz_v1'))).toBe(true);
    });

    it('superadmin bo‘lmagan: javobda model nomi va provayder BOR (AI doimgiday); faqat provayder sarfi (USD) yo‘q', async () => {
      vi.stubGlobal('fetch', mock(PROR));
      const r = await post({ amal: 'kasb_savol', kompaniya_id: 5, savol: 'Omborda sement qancha qolgan?' }, env({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: undefined }));
      const j = await r.json() as Record<string, unknown>;
      expect(j.javob).toContain('10 t sement');
      expect(j.model).toBe('google/gemini-2.5-flash-lite');
      expect(j).toHaveProperty('provider');
      expect(JSON.stringify(j)).not.toMatch(/"cost"|_usd/);
    });

    it('salomlashuv — mahalliy (model chaqirilmaydi), ishchi nomi va namunalar bilan', async () => {
      const f = mock(PROR); vi.stubGlobal('fetch', f);
      const r = await post({ amal: 'kasb_savol', kompaniya_id: 5, savol: 'Salom' }, env({ OPENROUTER_API_KEY: 'k' }));
      const j = await r.json() as { javob: string; model: string };
      expect(j.model).toBe('local'); expect(j.javob).toContain('Prorab yordamchisi'); expect(j.javob).toContain('Omborda nima bor?');
      expect(f.mock.calls.some(([u]) => String(u).includes('openrouter.ai'))).toBe(false);
    });

    const studio={schema:1,companyId:5,draftId:'draft-a',title:'Ishchi smeta',summary:'DRAFT_ONLY_4_M3'};
    const studioPost=(value:unknown)=>({amal:'kasb_savol',kompaniya_id:5,savol:'Shu qoralamada nima bor?',sahifa:'/admin/smeta-studio',studio:value});
    it('current draft goes to one authorized model call as untrusted data; cannot create actions',async()=>{
      const f=mock(['obyektlar','smeta_pul'],JSON.stringify({javob:'Qoralama manbasi',harakatlar:[{amal:'eslatma',parametrlar:{matn:'x'},tushuntirish:'x',aniq:true}]}));vi.stubGlobal('fetch',f);
      const r=await post(studioPost(studio),env({OPENROUTER_API_KEY:'fake-test-key',GROQ_API_KEY:undefined}));expect(r.status).toBe(200);
      const calls=f.mock.calls.filter(([u])=>String(u).includes('openrouter.ai'));expect(calls).toHaveLength(1);
      const payload=String(calls[0][1]?.body);expect(payload).toContain('DRAFT_ONLY_4_M3');expect(payload).toContain('kanonik DB dalili emas');expect(payload).not.toContain('draft-a');
      expect(f.mock.calls.some(([u])=>String(u).includes('t2_agent_harakat_taklif_v1'))).toBe(false);
    });
    it.each([{...studio,companyId:39},{...studio,summary:'x'.repeat(6001)}])('wrong company/oversized draft is rejected before paid model call',async value=>{
      const f=mock(['obyektlar','smeta_pul']);vi.stubGlobal('fetch',f);
      const r=await post(studioPost(value),env({OPENROUTER_API_KEY:'fake-test-key'}));expect(r.status).toBe(400);
      expect(f.mock.calls.some(([u])=>String(u).includes('openrouter.ai'))).toBe(false);
    });
    it('a role without monetary estimate access never sends the browser draft to the model',async()=>{
      const f=mock(PROR);vi.stubGlobal('fetch',f);
      await post(studioPost(studio),env({OPENROUTER_API_KEY:'fake-test-key',GROQ_API_KEY:undefined}));
      const calls=f.mock.calls.filter(([u])=>String(u).includes('openrouter.ai'));expect(calls).toHaveLength(1);
      for(const [u,init]of calls) {void u;expect(String(init?.body)).not.toContain('DRAFT_ONLY_4_M3');}
    });
    it('DB category denial wins over a role allowing prices',async()=>{
      const base=mock(['obyektlar','smeta_pul']);const f=vi.fn(async(u:string,init?:RequestInit)=>String(u).includes('t2_agent_fakt_v1')?rpcJavob({ok:true,ishlatilgan:['obyektlar'],taqiqlangan:['smeta_pul'],fakt:{}}):base(u,init));vi.stubGlobal('fetch',f);
      await post(studioPost(studio),env({OPENROUTER_API_KEY:'fake-test-key',GROQ_API_KEY:undefined}));
      const calls=f.mock.calls.filter(([u])=>String(u).includes('openrouter.ai'));expect(calls).toHaveLength(1);expect(String(calls[0][1]?.body)).not.toContain('DRAFT_ONLY_4_M3');
    });
    it.each([null,'',false,'  '])('unknown catalogue price %j is not silently converted into a zero quote',async value=>{
      const f=mock(['obyektlar','smeta_pul']);vi.stubGlobal('fetch',f);
      await post({...studioPost(null),katalog:[{nom:'INVALID_PRICE_MARKER',narx:value}]},env({OPENROUTER_API_KEY:'fake-test-key',GROQ_API_KEY:undefined}));
      const calls=f.mock.calls.filter(([u])=>String(u).includes('openrouter.ai'));expect(calls).toHaveLength(1);expect(String(calls[0][1]?.body)).not.toContain('INVALID_PRICE_MARKER');
    });
    it('browser-supplied catalogue rows (even with numeric zero price) never reach the model unverified',async()=>{
      const f=mock(['obyektlar','smeta_pul']);vi.stubGlobal('fetch',f);
      await post({...studioPost(null),katalog:[{nom:'VALID_ZERO_MARKER',narx:0}]},env({OPENROUTER_API_KEY:'fake-test-key',GROQ_API_KEY:undefined}));
      const calls=f.mock.calls.filter(([u])=>String(u).includes('openrouter.ai'));expect(calls).toHaveLength(1);expect(String(calls[0][1]?.body)).not.toContain('VALID_ZERO_MARKER');
    });
    const toliq = (modelMatni: string, o: { til?: string; ishonch?: string } = {}) => vi.fn(async (u: string, init?: RequestInit) => {
      const url = String(u);
      if (url.includes('t2_agent_kasb_v1')) return rpcJavob({ ...kasb('prorab', PROR), harakatlar: ['ombor_kirim', 'ombor_chiqim', 'eslatma'] });
      if (url.includes('t2_agent_shaxsiy_v1')) return rpcJavob({ ok: true, til: o.til ?? 'auto', uslub: 'qisqa', ishonch: o.ishonch ?? 'jiddiy' });
      if (url.includes('t2_agent_fakt_v1')) { const y = JSON.parse(String(init?.body)); return rpcJavob({ ok: true, ishlatilgan: y.p_kategoriyalar, taqiqlangan: ['moliya'], fakt: { obyektlar: [{ id: 7, nom: 'Obyekt 7' }], ombor_qoldiq: [{ nomi: 'Sement M400', qoldiq: 10 }] } }); }
      if (url.includes('t2_agent_muhit_v1')) return rpcJavob({ ok: true, scope: 'company', qoidalar: [{ doira: 'yadro', kod: 'a', matn: 'm' }], xotira: [], manbalar: [], model: 'google/gemini-2.5-flash-lite' });
      if (url.includes('t2_agent_jurnal_yoz_v1')) return rpcJavob({ ok: true, id: 55 });
      if (url.includes('t2_agent_harakat_taklif_v1')) { const y = JSON.parse(String(init?.body)); return rpcJavob({ ok: true, id: 9, amal: y.p_amal, xavf: 'orta', avto: false, parametrlar: y.p_param, tushuntirish: y.p_tushuntirish }); }
      if (url.includes('t2_agent_sarf_')) return rpcJavob({ ok: true });
      if (url.includes('openrouter.ai')) return new Response(JSON.stringify({ choices: [{ message: { content: modelMatni } }], usage: { prompt_tokens: 800, completion_tokens: 50, cost: 0.0003 } }), { status: 200 });
      return new Response('{}', { status: 500 });
    });

    it('har qadam javobda ko‘rinadi (lavozim → mavzu → ma’lumot → qoidalar → model → tayyor) va jurnalga yoziladi', async () => {
      const f = toliq('{"javob":"Omborda **10 t** sement bor.","harakatlar":[]}'); vi.stubGlobal('fetch', f);
      const r = await post({ amal: 'kasb_savol', kompaniya_id: 5, savol: 'Omborda sement qancha?' }, env({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: undefined }));
      const j = await r.json() as { javob: string; qadamlar: Array<{ belgi: string; matn: string }>; jurnal_id: number };
      expect(j.javob).toContain('10 t'); expect(j.jurnal_id).toBeNull(); // 2026-12-03: jurnal waitUntil'ga ketadi (javobdan keyin) — id javobda yo'q
      const matnlar = j.qadamlar.map((q) => q.matn).join(' | ');
      expect(matnlar).toMatch(/Lavozim: prorab/); expect(matnlar).toMatch(/Savol tahlil qilindi/); expect(matnlar).toMatch(/Olindi:.*yopiq: to‘lov/); expect(matnlar).toMatch(/Qoidalar yuklandi: 1 ta/); expect(matnlar).toMatch(/Model: google\/gemini-2\.5-flash-lite/); expect(matnlar).toMatch(/Tayyor:/);
      const jurnal = JSON.parse(String((f.mock.calls.find(([u]) => String(u).includes('t2_agent_jurnal_yoz_v1')) as unknown as [string, RequestInit])[1].body));
      expect(jurnal).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 5, p_tur: 'savol', p_model: 'google/gemini-2.5-flash-lite', p_kirish: 800, p_chiqish: 50 });
      expect(jurnal.p_qadamlar.length).toBeGreaterThan(5);
    });

    it('harakat taklifi: model so‘ragan harakat bazada tekshiriladi va javobga qo‘shiladi (hech narsa bajarilmaydi)', async () => {
      const f = toliq('{"javob":"Kirim tayyor, tasdiqlang.","harakatlar":[{"amal":"ombor_kirim","parametrlar":{"obyekt_id":7,"nomi":"Sement M400","birligi":"tonna","obyomi":5},"tushuntirish":"5 t sement kirimi","aniq":true}]}'); vi.stubGlobal('fetch', f);
      const r = await post({ amal: 'kasb_savol', kompaniya_id: 5, savol: 'Omborga 5 tonna Sement M400 kirim qil' }, env({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: undefined }));
      const j = await r.json() as { harakatlar: Array<{ id: number; xavf: string; avto: boolean }>; qadamlar: Array<{ matn: string }> };
      expect(j.harakatlar).toHaveLength(1); expect(j.harakatlar[0]).toMatchObject({ id: 9, xavf: 'orta', avto: false });
      const taklif = JSON.parse(String((f.mock.calls.find(([u]) => String(u).includes('t2_agent_harakat_taklif_v1')) as unknown as [string, RequestInit])[1].body));
      expect(taklif).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 5, p_jurnal: 55, p_amal: 'ombor_kirim', p_aniq: true });
      expect(j.qadamlar.map((q) => q.matn).join(' ')).toMatch(/tasdig‘ingiz kutilmoqda/);
      // gateway hech qanday biznes yozuvini (sklad/grafik) o'zi bajarmaydi
      expect(f.mock.calls.some(([u]) => /skladga|grafik_yangilash|t2_sklad_harakat/.test(String(u)))).toBe(false);
    });

    it('shaxsiy sozlama (til/uslub) promptga ta’sir qiladi', async () => {
      const f = toliq('{"javob":"Xo‘sh","harakatlar":[]}', { til: 'ru' }); vi.stubGlobal('fetch', f);
      await post({ amal: 'kasb_savol', kompaniya_id: 5, savol: 'Omborda sement qancha?' }, env({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: undefined }));
      const model = JSON.parse(String((f.mock.calls.find(([u]) => String(u).includes('openrouter.ai')) as unknown as [string, RequestInit])[1].body));
      expect(JSON.stringify(model.messages)).toContain('rus tilida');
      expect(JSON.stringify(model.messages)).toContain('ombor_kirim');
      expect(JSON.stringify(model.messages)).not.toContain('grafik_foiz:');   // rolga ruxsat etilmagan harakat promptga kirmaydi
    });

    it('OQIM (NDJSON): qadamlar sodir bo‘lishi bilan keladi, oxirida yakun', async () => {
      const f = toliq('{"javob":"Tayyor","harakatlar":[]}'); vi.stubGlobal('fetch', f);
      const r = await post({ amal: 'kasb_savol', kompaniya_id: 5, savol: 'Omborda sement qancha?', oqim: true }, env({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: undefined }));
      expect(r.headers.get('content-type')).toContain('x-ndjson');
      const satrlar = (await r.text()).trim().split('\n').map((x) => JSON.parse(x) as { t: string; matn?: string; javob?: string; ok?: boolean });
      const qadamlar = satrlar.filter((x) => x.t === 'qadam');
      expect(qadamlar.length).toBeGreaterThan(5); expect(qadamlar.some((q) => (q.matn ?? '').includes('aniqlanmoqda'))).toBe(false);   // «lavozim aniqlanmoqda» qadami endi yo‘q
      const yakun = satrlar[satrlar.length - 1];
      expect(yakun).toMatchObject({ t: 'yakun', ok: true, javob: 'Tayyor' });
    });

    it('OQIM: limit yo‘q bo‘lsa yakun xatosi tushunarli (model chaqirilmaydi)', async () => {
      const f = vi.fn(async (u: string) => {
        const url = String(u);
        if (url.includes('t2_agent_kasb_v1')) return rpcJavob(kasb('prorab', PROR));
        if (url.includes('t2_agent_fakt_v1')) return rpcJavob({ ok: true, ishlatilgan: ['obyektlar'], taqiqlangan: [], fakt: {} });
        if (url.includes('t2_agent_muhit_v1')) return rpcJavob({ ok: true, scope: 'company', qoidalar: [], xotira: [], manbalar: [] });
        if (url.includes('t2_agent_sarf_tekshir_v1')) return rpcJavob({ ok: false, code: 'BYUDJET_YOQ' });
        return new Response('{}', { status: 500 });
      });
      vi.stubGlobal('fetch', f);
      const r = await post({ amal: 'kasb_savol', kompaniya_id: 5, savol: 'Omborda sement qancha?', oqim: true }, env({ OPENROUTER_API_KEY: 'k' }));
      const satrlar = (await r.text()).trim().split('\n').map((x) => JSON.parse(x) as { t: string; code?: string; error?: string; status?: number });
      const yakun = satrlar[satrlar.length - 1];
      expect(yakun).toMatchObject({ t: 'yakun', ok: false, code: 'BYUDJET_YOQ', status: 402 });
      expect(f.mock.calls.some(([u]) => String(u).includes('openrouter.ai'))).toBe(false);
    });

    it('jurnal, shaxsiy sozlama va harakat qarori — faqat sessiyadagi foydalanuvchi nomidan', async () => {
      const f = vi.fn(async (u: string) => rpcJavob({ ok: true, til: 'uz' })); vi.stubGlobal('fetch', f);
      expect((await post({ amal: 'shaxsiy_saqla', til: 'uz', uslub: 'batafsil', ishonch: 'sora' })).status).toBe(200);
      expect((await post({ amal: 'harakat_qaror', harakat_id: 9, qaror: 'tasdiqlash', p_actor_id: 999 })).status).toBe(200);
      expect((await post({ amal: 'harakat_natija', harakat_id: 9, ok: true, natija: { id: 3 } })).status).toBe(200);
      expect((await post({ amal: 'harakat_qaror', qaror: 'tasdiqlash' })).status).toBe(400);
      for (const c of f.mock.calls) expect(JSON.parse(String((c as unknown as [string, RequestInit])[1].body)).p_actor_id).toBe(7);
      const g = await onRequestGet({ request: new Request('https://t/api/agent-ish?bolim=jurnal&kompaniya_id=5&hamma=1'), env: env() } as never);
      expect(g.status).toBe(200);
      expect(JSON.parse(String((f.mock.calls[f.mock.calls.length - 1] as unknown as [string, RequestInit])[1].body))).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 5, p_hamma: true });
    });

    const uslubli = (modelMatni: string, uslub: Record<string, unknown>) => {
      const asos = toliq(modelMatni);
      return vi.fn(async (u: string, init?: RequestInit) => (String(u).includes('t2_agent_uslub_v1') ? rpcJavob({ ok: true, ...uslub })
        : String(u).includes('t2_agent_uslub_yangila_v1') ? rpcJavob({ ok: true, saqlandi: true }) : asos(u, init)));
    };
    const modelSoroviga = (f: ReturnType<typeof vi.fn>) => JSON.stringify(JSON.parse(String((f.mock.calls.find(([u]) => String(u).includes('openrouter.ai')) as unknown as [string, RequestInit])[1].body)).messages);

    it('tizim bilimi: savolga tegishli atama va sahifa mantig‘i promptga qo‘shiladi, qadamda ko‘rinadi', async () => {
      const f = uslubli('{"javob":"Xo‘sh","harakatlar":[]}', { xususiyat: {}, korsatma: null, yoqilgan: true }); vi.stubGlobal('fetch', f);
      const r = await post({ amal: 'kasb_savol', kompaniya_id: 5, savol: 'Grafikdagi rz va bl qator turlari nima?', sahifa: '/admin/f2-tarix' }, env({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: undefined }));
      const j = await r.json() as { qadamlar: Array<{ matn: string }> };
      const p = modelSoroviga(f);
      expect(p).toContain('TIZIM BILIMI'); expect(p).toContain('Smeta qator turlari'); expect(p).toContain('F2 tarixi va tasdiqlash');
      expect(j.qadamlar.map((q) => q.matn).join(' ')).toMatch(/Tizim bilimi qo‘shildi/);
    });

    it('uslub: o‘rganilgan belgi va ko‘rsatma promptga ketadi; faqat SHAKL saqlanadi (savol matni emas); o‘chirilgan bo‘lsa na prompt, na saqlash', async () => {
      const xus = { n: 8, ru: 0.9, uzunlik: 30, batafsil: 0, qisqa: 0.5, jadval: 0, rasmiy: 0 };
      const f = uslubli('{"javob":"Xo‘sh","harakatlar":[]}', { xususiyat: xus, korsatma: 'Avval xulosa yoz', yoqilgan: true }); vi.stubGlobal('fetch', f);
      await post({ amal: 'kasb_savol', kompaniya_id: 5, savol: 'Omborda sement qancha?' }, env({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: undefined }));
      const p = modelSoroviga(f);
      expect(p).toContain('FOYDALANUVCHI USLUBI'); expect(p).toContain('asosan ruscha'); expect(p).toContain('Avval xulosa yoz');
      const yoz = JSON.parse(String((f.mock.calls.find(([u]) => String(u).includes('t2_agent_uslub_yangila_v1')) as unknown as [string, RequestInit])[1].body));
      expect(yoz.p_actor_id).toBe(7); expect(yoz.p_xususiyat.n).toBe(9); expect(JSON.stringify(yoz)).not.toContain('sement');

      const f2 = uslubli('{"javob":"Xo‘sh","harakatlar":[]}', { xususiyat: xus, korsatma: 'Avval xulosa yoz', yoqilgan: false }); vi.stubGlobal('fetch', f2);
      await post({ amal: 'kasb_savol', kompaniya_id: 5, savol: 'Omborda sement qancha?' }, env({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: undefined }));
      expect(modelSoroviga(f2)).not.toContain('FOYDALANUVCHI USLUBI');
      expect(f2.mock.calls.some(([u]) => String(u).includes('t2_agent_uslub_yangila_v1'))).toBe(false);
    });

    it('sahifa ochish: faqat katalogdagi yo‘l qabul qilinadi (o‘ylab topilgan va tashqi havola tashlanadi); navigatsiya savolida tokensiz qidiruv qo‘shiladi', async () => {
      const authorized = (body: string) => {
        const base = toliq(body);
        return vi.fn(async (url: string, init?: RequestInit) => String(url).includes('t2_men_v1')
          ? rpcJavob({ ok: true, context_kompaniyalar: [{ kompaniya_id: 5, effective_role: 'pto', permissions: ['smeta.write', 'smeta.read', 'f2.read'] }] }) : base(url, init));
      };
      const f = authorized('{"javob":"Mana.","harakatlar":[],"otish":"/admin/m29"}'); vi.stubGlobal('fetch', f);
      let j = await (await post({ amal: 'kasb_savol', kompaniya_id: 5, savol: 'Material sarfi hisobotini ko‘rsat' }, env({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: undefined }))).json() as { sahifalar: Array<{ yol: string }> };
      expect(j.sahifalar.map((x) => x.yol)).toEqual(['/admin/m29']);
      vi.stubGlobal('fetch', authorized('{"javob":"Mana.","harakatlar":[],"otish":"https://evil.example/x"}'));
      j = await (await post({ amal: 'kasb_savol', kompaniya_id: 5, savol: 'Material sarfi hisobotini ko‘rsat' }, env({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: undefined }))).json() as { sahifalar: Array<{ yol: string }> };
      expect(j.sahifalar).toEqual([]);
      vi.stubGlobal('fetch', authorized('{"javob":"Mana.","harakatlar":[],"otish":"/admin/yoq-sahifa"}'));
      j = await (await post({ amal: 'kasb_savol', kompaniya_id: 5, savol: 'Nakopitelniy qayerda?' }, env({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: undefined }))).json() as { sahifalar: Array<{ yol: string }> };
      expect(j.sahifalar.map((x) => x.yol)).toContain('/admin/nakopitelniy');
      expect(j.sahifalar.map((x) => x.yol)).not.toContain('/admin/yoq-sahifa');
      expect(f.mock.calls.some(([url]) => String(url).includes('openrouter.ai'))).toBe(true);
      kontekstKeshTozala();
      vi.stubGlobal('fetch', toliq('{"javob":"Mana.","harakatlar":[],"otish":"/admin/m29"}'));
      j = await (await post({ amal: 'kasb_savol', kompaniya_id: 5, savol: 'Material sarfi hisobotini ko‘rsat' }, env({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: undefined }))).json() as { sahifalar: Array<{ yol: string }> };
      expect(j.sahifalar).toEqual([]);
    });

    it('tizim_yordam: kompaniyasiz va TOKENSIZ (model/baza chaqirilmaydi); mos qo‘llanma yo‘q bo‘lsa halol aytadi', async () => {
      const f = vi.fn(async (_u: string) => new Response('{}', { status: 500 })); vi.stubGlobal('fetch', f);
      const j = await (await post({ amal: 'tizim_yordam', savol: 'F2 nima?' })).json() as { ok: boolean; javob: string; topildi: boolean; model: string };
      expect(j).toMatchObject({ ok: true, topildi: true, model: 'local' }); expect(j.javob).toContain('Акт приёмки');
      const bos = await (await post({ amal: 'tizim_yordam', savol: 'qwertyuiop' })).json() as { topildi: boolean; javob: string };
      expect(bos.topildi).toBe(false); expect(bos.javob).toContain('topilmadi');
      expect((await post({ amal: 'tizim_yordam' })).status).toBe(400);
      // faqat umumiy (global) bilimni o'qiydi; model ham, kompaniya RPC si ham chaqirilmaydi
      expect(f.mock.calls.every(([u]) => String(u).includes('t2_agent_bilim_umumiy_v1'))).toBe(true);
    });

    it('uslub va shaxsiy model amallari faqat sessiyadagi foydalanuvchi nomidan; GET uslub odam o‘qiydigan xulosa qaytaradi', async () => {
      const f = vi.fn(async (u: string) => rpcJavob(String(u).includes('t2_agent_uslub_v1') ? { ok: true, xususiyat: { n: 9, ru: 1, uzunlik: 20, batafsil: 0, qisqa: 0, jadval: 0, rasmiy: 0 }, korsatma: null, yoqilgan: true } : { ok: true }));
      vi.stubGlobal('fetch', f);
      expect((await post({ amal: 'uslub_saqla', korsatma: 'Qisqa yoz', yoqilgan: true, p_actor_id: 999 })).status).toBe(200);
      expect((await post({ amal: 'uslub_tozala' })).status).toBe(200);
      expect((await post({ amal: 'model_shaxsiy_tanla', profil: 'prorab', model_id: 'google/gemini-2.5-flash-lite' })).status).toBe(200);
      expect((await post({ amal: 'model_shaxsiy_tanla', model_id: 'x/y' })).status).toBe(400);
      for (const c of f.mock.calls) expect(JSON.parse(String((c as unknown as [string, RequestInit])[1].body)).p_actor_id).toBe(7);
      const g = await onRequestGet({ request: new Request('https://t/api/agent-ish?bolim=uslub'), env: env() } as never);
      expect((await g.json() as { xulosa: string[] }).xulosa.join(' ')).toContain('ruscha');
    });

    it('bazadagi tasdiqlangan bilim savolga mos bo‘lsa promptga kiradi (kompaniya bilimi ham)', async () => {
      const asos = toliq('{"javob":"Xo‘sh","harakatlar":[]}');
      const f = vi.fn(async (u: string, init?: RequestInit) => (String(u).includes('t2_agent_bilim_v1')
        ? rpcJavob({ ok: true, natija: [{ kod: 'bizning_tartib', doira: 'company', sarlavha: 'Ombor chiqim tartibi', matn: 'Bizda chiqimni faqat omborchi va prorab birgalikda tasdiqlaydi.', kalit: ['chiqim tartibi'] }] })
        : asos(u, init)));
      vi.stubGlobal('fetch', f);
      await post({ amal: 'kasb_savol', kompaniya_id: 5, savol: 'Ombor chiqim tartibi qanday?' }, env({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: undefined }));
      const p = JSON.stringify(JSON.parse(String((f.mock.calls.find(([u]) => String(u).includes('openrouter.ai')) as unknown as [string, RequestInit])[1].body)).messages);
      expect(p).toContain('faqat omborchi va prorab'); expect(p).toContain('kompaniya bilimi');
      const bl = JSON.parse(String((f.mock.calls.find(([u]) => String(u).includes('t2_agent_bilim_v1')) as unknown as [string, RequestInit])[1].body));
      expect(bl).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 5 });
    });

    describe('boshqaruvchi agent — bilim yig‘ish', () => {
      const SAHIFA = '<html><body><p>ShNQ 3.01.01-22 band 6: yashirin ishlar dalolatnomasi talablari.</p></body></html>';
      const kuz = (sha: string | null, o: { royxatXato?: boolean; modelMatni?: string } = {}) => vi.fn(async (u: string, init?: RequestInit) => {
        const url = String(u);
        if (url.includes('t2_agent_kuzatuv_royxat_v1')) return o.royxatXato ? rpcJavob({ ok: false, code: 'GLOBAL_SCOPE_DENIED' }) : rpcJavob({ ok: true, natija: [{ id: 3, url: 'https://norma.uz/x', nom: 'Norma ShNQ', maqsad: 'ShNQ', faol: true, oxirgi_sha256: sha }] });
        if (url.includes('t2_agent_muhit_v1')) return rpcJavob({ ok: true, scope: 'global', qoidalar: [], xotira: [], manbalar: [], model: 'google/gemini-2.5-flash-lite' });
        if (url.includes('t2_agent_veb_ruxsat_v1')) return rpcJavob({ ok: true });
        if (url.includes('t2_agent_veb_log_v1') || url.includes('t2_agent_kuzatuv_belgila_v1') || url.includes('t2_agent_sarf_')) return rpcJavob({ ok: true });
        if (url.includes('t2_agent_taklif_yarat_v1')) return rpcJavob({ ok: true, id: 41 });
        if (url.startsWith('https://norma.uz/')) return new Response(SAHIFA, { status: 200, headers: { 'content-type': 'text/html' } });
        if (url.includes('openrouter.ai')) return new Response(JSON.stringify({ choices: [{ message: { content: o.modelMatni ?? JSON.stringify({ takliflar: [{ kod: 'shnq_3_01_01_22_aosr', sarlavha: 'ShNQ 3.01.01-22 АОСР', matn: 'Yashirin ishlar dalolatnomasi 6-bandga muvofiq rasmiylashtiriladi.', kalit: ['aosr', 'dalolatnoma'] }] }) } }], usage: { prompt_tokens: 700, completion_tokens: 80, cost: 0.0003 } }), { status: 200 });
        void init; return new Response('{}', { status: 500 });
      });
      const yuboring = (f: ReturnType<typeof vi.fn>) => { vi.stubGlobal('fetch', f); return post({ amal: 'bilim_yigish' }, env({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: undefined })); };

      it('sahifa o‘zgargan: model chaqiriladi, bilim TAKLIFI yaratiladi (dalil: url+sha256), hech narsa to‘g‘ridan-to‘g‘ri kuchga kirmaydi', async () => {
        const f = kuz('eski-sha');
        const j = await (await yuboring(f)).json() as { ok: boolean; korildi: number; ozgardi: number; takliflar: number[] };
        expect(j).toMatchObject({ ok: true, korildi: 1, ozgardi: 1, takliflar: [41] });
        const t = JSON.parse(String((f.mock.calls.find(([u]) => String(u).includes('t2_agent_taklif_yarat_v1')) as unknown as [string, RequestInit])[1].body));
        expect(t).toMatchObject({ p_actor_id: 7, p_kompaniya_id: null, p_tur: 'bilim', p_doira: 'global' });
        expect(t.p_mazmun.kod).toBe('shnq_3_01_01_22_aosr'); expect(t.p_dalil[0].url).toBe('https://norma.uz/x'); expect(t.p_dalil[0].sha256).toMatch(/^[0-9a-f]{64}$/);
        expect(f.mock.calls.some(([u]) => /t2_agent_(bilim|qoida)\b|t2_agent_taklif_qaror/.test(String(u)))).toBe(false);
        const belgi = JSON.parse(String((f.mock.calls.find(([u]) => String(u).includes('t2_agent_kuzatuv_belgila_v1')) as unknown as [string, RequestInit])[1].body));
        expect(belgi).toMatchObject({ p_id: 3, p_holat: 'ozgardi' });
        const model = JSON.stringify(JSON.parse(String((f.mock.calls.find(([u]) => String(u).includes('openrouter.ai')) as unknown as [string, RequestInit])[1].body)).messages);
        expect(model).toContain('TASHQI_MANBA'); expect(model).toContain('bilim yig‘ish');
      });

      it('sahifa o‘zgarmagan: model CHAQIRILMAYDI (token sarflanmaydi), holat «ozgarmadi»', async () => {
        const sha = await (async () => { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(SAHIFA)); return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join(''); })();
        const f = kuz(sha);
        const j = await (await yuboring(f)).json() as { ozgardi: number; natija: Array<{ holat: string }> };
        expect(j.ozgardi).toBe(0); expect(j.natija[0].holat).toBe('ozgarmadi');
        expect(f.mock.calls.some(([u]) => /openrouter\.ai|t2_agent_sarf_/.test(String(u)))).toBe(false);
      });

      it('birinchi olish «yangi»; model yaroqsiz javob bersa taklif yaratilmaydi, xato yutilmaydi', async () => {
        const f = kuz(null, { modelMatni: 'bu json emas' });
        const j = await (await yuboring(f)).json() as { takliflar: number[]; natija: Array<{ holat: string }> };
        expect(j.takliflar).toEqual([]); expect(j.natija[0].holat).toBe('yangi');
        expect(f.mock.calls.some(([u]) => String(u).includes('t2_agent_taklif_yarat_v1'))).toBe(false);
      });

      it('davriy tekshiruv (GitHub Actions): kalit + actor sirdan; faqat bilim_yigish; noto‘g‘ri/yo‘q kalit rad; GET va boshqa amal yo‘q', async () => {
        const KALIT = 'k'.repeat(32);
        const so = (kalit: string | null, body: unknown, e = env({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: undefined, KUZATUV_KALIT: KALIT, KUZATUV_ACTOR_ID: '21' })) =>
          onRequestPost({ request: new Request('https://t/api/agent-ish', { method: 'POST', body: JSON.stringify(body), headers: kalit === null ? {} : { 'X-Kuzatuv-Kalit': kalit } }), env: e } as never);
        const f = kuz('eski-sha'); vi.stubGlobal('fetch', f);
        const ok = await so(KALIT, { amal: 'bilim_yigish' });
        expect(ok.status).toBe(200); expect((await ok.json() as { takliflar: number[] }).takliflar).toEqual([41]);
        expect(JSON.parse(String((f.mock.calls.find(([u]) => String(u).includes('t2_agent_kuzatuv_royxat_v1')) as unknown as [string, RequestInit])[1].body)).p_actor_id).toBe(21);
        expect((await so('wrong-key-wrong-key-wrong-key-xx', { amal: 'bilim_yigish' })).status).toBe(401);
        const yoq = await so(KALIT, { amal: 'bilim_yigish' }, env({ KUZATUV_KALIT: undefined, KUZATUV_ACTOR_ID: '21' }));
        expect(yoq.status).toBe(503);
        expect(((await yoq.json()) as { code?: string }).code).toBe('KUZATUV_SOZLANMAGAN');   // workflow buni ogohlantirish deb ajratadi
        expect((await so(KALIT, { amal: 'bilim_yigish' }, env({ KUZATUV_KALIT: 'qisqa', KUZATUV_ACTOR_ID: '21' }))).status).toBe(503);   // zaif kalit qabul qilinmaydi
        expect((await so(KALIT, { amal: 'kuzatuv_saqla', url: 'https://x.uz', nom: 'x' })).status).toBe(403);
        expect((await so(KALIT, { amal: 'bilim_yigish', kompaniya_id: 5 })).status).toBe(403);
        expect((await so(KALIT, { amal: 'savol', savol: 'x' })).status).toBe(403);   // boshqa AI amal kalit bilan yo'q
        expect((await so(KALIT, { amal: 'rivojlanish_tahlil' })).status).not.toBe(403);   // haftalik tizim yaxshilash takliflari — ruxsat (faqat TAKLIF)
        expect((await so(null, { amal: 'bilim_yigish' }, env({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: undefined, KUZATUV_KALIT: KALIT, KUZATUV_ACTOR_ID: '21' }))).status).toBe(200);   // sarlavhasiz — odatdagi sessiya yo'li (mock sessiya)
        const g = await onRequestGet({ request: new Request('https://t/api/agent-ish?bolim=kuzatuv', { headers: { 'X-Kuzatuv-Kalit': KALIT } }), env: env({ KUZATUV_KALIT: KALIT, KUZATUV_ACTOR_ID: '21' }) } as never);
        expect(g.status).toBe(403);
      });

      it('superadmin bo‘lmasa (baza rad etadi) hech narsa olinmaydi; kompaniya doirasida rad', async () => {
        const f = kuz('x', { royxatXato: true });
        const r = await yuboring(f);
        expect((await r.json() as { code: string }).code).toBe('GLOBAL_SCOPE_DENIED');
        expect(f.mock.calls.some(([u]) => /openrouter\.ai|norma\.uz/.test(String(u)))).toBe(false);
        vi.stubGlobal('fetch', kuz('x'));
        expect((await post({ amal: 'bilim_yigish', kompaniya_id: 5 }, env({ OPENROUTER_API_KEY: 'k' }))).status).toBe(403);
      });

      it('manba olinmasa (tasdiqlanmagan domen) sahifa «xato» deb belgilanadi, model chaqirilmaydi', async () => {
        const f = vi.fn(async (u: string) => { const url = String(u);
          if (url.includes('t2_agent_kuzatuv_royxat_v1')) return rpcJavob({ ok: true, natija: [{ id: 3, url: 'https://norma.uz/x', nom: 'N', maqsad: null, faol: true, oxirgi_sha256: null }] });
          if (url.includes('t2_agent_muhit_v1')) return rpcJavob({ ok: true, scope: 'global', qoidalar: [], xotira: [], manbalar: [] });
          if (url.includes('t2_agent_veb_ruxsat_v1')) return rpcJavob({ ok: false, code: 'MANBA_TASDIQLANMAGAN' });
          return rpcJavob({ ok: true }); });
        const j = await (await yuboring(f)).json() as { xatolar: number; natija: Array<{ holat: string }> };
        expect(j.xatolar).toBe(1); expect(j.natija[0].holat).toBe('xato');
        expect(f.mock.calls.some(([u]) => String(u).includes('openrouter.ai'))).toBe(false);
      });
    });

    it('bilim_yoz: inson yozgan bilim taklif sifatida yaratiladi va vakolat bo‘lsa darhol tasdiqlanadi; kalit/kod tozalanadi', async () => {
      const f = vi.fn(async (u: string) => (String(u).includes('t2_agent_taklif_yarat_v1') ? rpcJavob({ ok: true, id: 77 }) : rpcJavob({ ok: true, holat: 'qollandi' })));
      vi.stubGlobal('fetch', f);
      const j = await (await post({ amal: 'bilim_yoz', kompaniya_id: 5, sarlavha: 'Bizning ombor tartibi', matn: 'Chiqimni omborchi va prorab birga tasdiqlaydi.', kalit: 'chiqim tartibi, ombor , x' })).json() as { ok: boolean; taklif_id: number; qabul: boolean };
      expect(j).toMatchObject({ ok: true, taklif_id: 77, qabul: true });
      const c = JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body));
      expect(c).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 5, p_tur: 'bilim', p_doira: 'company' });
      expect(c.p_mazmun.kalit).toEqual(['chiqim tartibi', 'ombor']); expect(c.p_mazmun.kod).toBe('bizning_ombor_tartibi');
      // vakolat yo'q: taklif qoladi (kutilmoqda), xato emas
      vi.stubGlobal('fetch', vi.fn(async (u: string) => (String(u).includes('t2_agent_taklif_yarat_v1') ? rpcJavob({ ok: true, id: 78 }) : rpcJavob({ ok: false, code: 'WRITE_ROLE_REQUIRED' }))));
      const j2 = await (await post({ amal: 'bilim_yoz', kompaniya_id: 5, sarlavha: 'Qoida', matn: 'Yetarlicha uzun matn bo‘lishi kerak', kalit: ['atama'] })).json() as { qabul: boolean; kutilmoqda: boolean };
      expect(j2).toMatchObject({ qabul: false, kutilmoqda: true });
      expect((await post({ amal: 'bilim_yoz', kompaniya_id: 5, sarlavha: 'Faqat sarlavha' })).status).toBe(400);
    });

    it('kuzatuv_saqla: tasdiqlanmagan domen — tushunarli xato; domenni_tasdiqla bilan manba taklif qilinib superadmin tomonidan tasdiqlanadi va qayta uriniladi', async () => {
      let urinish = 0;
      const f = vi.fn(async (u: string) => {
        const url = String(u);
        if (url.includes('t2_agent_kuzatuv_saqla_v1')) { urinish += 1; return urinish === 1 ? rpcJavob({ ok: false, code: 'MANBA_TASDIQLANMAGAN' }) : rpcJavob({ ok: true, id: 8 }); }
        if (url.includes('t2_agent_taklif_yarat_v1')) return rpcJavob({ ok: true, id: 60 });
        if (url.includes('t2_agent_taklif_qaror_v1')) return rpcJavob({ ok: true, holat: 'qollandi' });
        return new Response('{}', { status: 500 });
      });
      vi.stubGlobal('fetch', f);
      const r1 = await post({ amal: 'kuzatuv_saqla', url: 'https://lex.uz/docs/1', nom: 'Lex' });
      expect(r1.status).toBe(400); expect((await r1.json() as { error: string }).error).toContain('tasdiqlang');   // «Xato» emas, tushunarli matn
      urinish = 0;
      const r2 = await post({ amal: 'kuzatuv_saqla', url: 'https://lex.uz/docs/1', nom: 'Lex', domenni_tasdiqla: true });
      expect(r2.status).toBe(200); expect((await r2.json() as { id: number }).id).toBe(8);
      const t = JSON.parse(String((f.mock.calls.find(([u]) => String(u).includes('t2_agent_taklif_yarat_v1')) as unknown as [string, RequestInit])[1].body));
      expect(t).toMatchObject({ p_actor_id: 7, p_tur: 'manba', p_doira: 'global', p_kompaniya_id: null }); expect(t.p_mazmun.domen).toBe('lex.uz');
      // noto'g'ri (http) manzil bilan domen tasdiqlanmaydi
      urinish = 0; f.mockClear();
      const r3 = await post({ amal: 'kuzatuv_saqla', url: 'http://lex.uz/x', nom: 'Lex', domenni_tasdiqla: true });
      expect(r3.status).toBe(400); expect(f.mock.calls.some(([u]) => String(u).includes('t2_agent_taklif_yarat_v1'))).toBe(false);
    });

    it('feedback defers stalled counters and preserves the existing negative signal without waiting', async () => {
      let finish!: (response: Response) => void; const pending = new Promise<Response>(resolve => { finish = resolve; });
      const jobs: Promise<unknown>[] = [];
      const f = vi.fn(async (url: string) => url.endsWith('t2_osuvchi_yoz_v1') ? pending : rpcJavob({ ok: true }));
      vi.stubGlobal('fetch', f);
      try {
        const response = await onRequestPost({ request: new Request('https://test.invalid/api/agent-ish', { method: 'POST',
          body: JSON.stringify({ amal: 'javob_baho', kompaniya_id: 5, baho: 'yomon' }) }), env: env(),
          waitUntil: (job: Promise<unknown>) => jobs.push(job) } as never);
        expect(response.status).toBe(200); expect(jobs).toHaveLength(1);
        expect(f.mock.calls.some(([u]) => u.endsWith('t2_agent_signal_yoz_v1'))).toBe(true);
        let settled = false; void jobs[0].then(() => { settled = true; }); await Promise.resolve(); expect(settled).toBe(false);
      } finally { finish(rpcJavob({ ok: true, qabul: 1 })); await Promise.all(jobs); }
    });
    it('feedback uses compact counters, signed-in actor and stable event id without user text', async () => {
      const f = vi.fn(async (_u: string, _init?: RequestInit) => rpcJavob({ ok: true, qabul: 1 })); vi.stubGlobal('fetch', f);
      const operation_id = '11111111-1111-4111-8111-111111111111';
      for (const baho of ['yaxshi', 'yomon', 'noaniq']) {
        f.mockClear();
        expect((await post({ amal: 'javob_baho', kompaniya_id: 5, baho, operation_id, p_actor_id: 99,
          savol: 'Synthetic private question', sahifa: '/admin/object/123456' })).status).toBe(200);
        const body = JSON.parse(String(f.mock.calls.find(([u]) => u.endsWith('t2_osuvchi_yoz_v1'))?.[1]?.body));
        expect(body).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 5, p_operation_id: operation_id,
          p_amal: 'friksiya_yubor', p_yuk: { qatorlar: [{ s: 'jarvis', a: baho === 'yaxshi' ? 'feedback_good' : baho === 'yomon' ? 'feedback_bad' : 'feedback_unclear' }] } });
        expect(JSON.stringify(body)).not.toMatch(/private|question|123456|99/);
      }
      f.mockClear();
      expect((await post({ amal: 'javob_baho', kompaniya_id: 5, baho: 'invalid' })).status).toBe(400);
      expect(f).not.toHaveBeenCalled();
    });
    it('javob_baho: «qisqaroq» uslubni yangilaydi (o‘chirilgan bo‘lsa yo‘q); «yomon» matnsiz signal; noto‘g‘ri baho rad; actor sessiyadan', async () => {
      const f = vi.fn(async (u: string) => (String(u).includes('t2_agent_uslub_v1') ? rpcJavob({ ok: true, xususiyat: { n: 6, ru: 0, uzunlik: 50, batafsil: 0.5, qisqa: 0.1, jadval: 0, rasmiy: 0 }, korsatma: null, yoqilgan: true }) : rpcJavob({ ok: true }))); vi.stubGlobal('fetch', f);
      expect((await post({ amal: 'javob_baho', kompaniya_id: 5, baho: 'qisqaroq', p_actor_id: 99 })).status).toBe(200);
      const yoz = JSON.parse(String((f.mock.calls.find(([u]) => String(u).includes('t2_agent_uslub_yangila_v1')) as unknown as [string, RequestInit])[1].body));
      expect(yoz.p_actor_id).toBe(7); expect(yoz.p_xususiyat.qisqa).toBeGreaterThan(0.1); expect(yoz.p_xususiyat.batafsil).toBeLessThan(0.5);
      f.mockClear();
      expect((await post({ amal: 'javob_baho', kompaniya_id: 5, baho: 'yomon', profil: 'prorab', sahifa: '/admin/f2' })).status).toBe(200);
      const sig = JSON.parse(String((f.mock.calls.find(([u]) => String(u).includes('t2_agent_signal_yoz_v1')) as unknown as [string, RequestInit])[1].body));
      expect(sig).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 5, p_tur: 'ai_javob_yomon', p_sahifa: '/admin/f2', p_profil: 'prorab' });
      expect(String(sig.p_xulosa)).not.toMatch(/sement|savol:/i);
      expect((await post({ amal: 'javob_baho', kompaniya_id: 5, baho: 'zo‘r' })).status).toBe(400);
      expect((await post({ amal: 'javob_baho', baho: 'yaxshi' })).status).toBe(400);
      vi.stubGlobal('fetch', vi.fn(async (u: string) => (String(u).includes('t2_agent_uslub_v1') ? rpcJavob({ ok: true, xususiyat: {}, korsatma: null, yoqilgan: false }) : rpcJavob({ ok: true }))));
      const g = vi.fn(async (u: string) => (String(u).includes('t2_agent_uslub_v1') ? rpcJavob({ ok: true, xususiyat: {}, korsatma: null, yoqilgan: false }) : rpcJavob({ ok: true }))); vi.stubGlobal('fetch', g);
      await post({ amal: 'javob_baho', kompaniya_id: 5, baho: 'batafsilroq' });
      expect(g.mock.calls.some(([u]) => String(u).includes('t2_agent_uslub_yangila_v1'))).toBe(false);
    });
    it('model siyosati: kompaniya talab qilinadi; actor sessiyadan; GET va POST bazaga to‘g‘ri uzatiladi', async () => {
      const f = vi.fn(async () => rpcJavob({ ok: true, model_erkin: false, tahrir_mumkin: true })); vi.stubGlobal('fetch', f);
      expect((await post({ amal: 'model_siyosat_saqla', model_erkin: false })).status).toBe(400);
      expect((await post({ amal: 'model_siyosat_saqla', kompaniya_id: 5, model_erkin: false, p_actor_id: 99 })).status).toBe(200);
      expect(JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 5, p_model_erkin: false });
      const g = await onRequestGet({ request: new Request('https://t/api/agent-ish?bolim=model_siyosat&kompaniya_id=5'), env: env() } as never);
      expect(g.status).toBe(200); expect((await g.json() as { model_erkin: boolean }).model_erkin).toBe(false);
      expect((await onRequestGet({ request: new Request('https://t/api/agent-ish?bolim=model_siyosat'), env: env() } as never)).status).toBe(400);
    });
    it('kuzatuv_saqla va bilim GET yo‘llari sessiya foydalanuvchisi nomidan', async () => {
      const f = vi.fn(async () => rpcJavob({ ok: true, natija: [] })); vi.stubGlobal('fetch', f);
      expect((await post({ amal: 'kuzatuv_saqla', url: 'https://norma.uz/a', nom: 'Norma', p_actor_id: 999 })).status).toBe(200);
      expect((await post({ amal: 'kuzatuv_saqla', kompaniya_id: 5, url: 'https://norma.uz/a', nom: 'Norma' })).status).toBe(403);
      for (const b of ['bilim', 'kuzatuv', 'bilim_holat']) {
        expect((await onRequestGet({ request: new Request(`https://t/api/agent-ish?bolim=${b}&kompaniya_id=5`), env: env() } as never)).status).toBe(200);
      }
      for (const c of f.mock.calls) expect(JSON.parse(String((c as unknown as [string, RequestInit])[1].body)).p_actor_id).toBe(7);
    });

    it('kompaniyasiz so‘rov 422; ruxsatsiz kompaniya bazada rad (model yo‘q)', async () => {
      vi.stubGlobal('fetch', vi.fn(async (u: string) => (String(u).includes('t2_agent_kasb_v1') ? rpcJavob({ ok: false, code: 'COMPANY_ACCESS_DENIED' }) : new Response('{}', { status: 500 }))));
      expect((await post({ amal: 'kasb_savol', savol: 'Salom' })).status).toBe(422);
      expect((await post({ amal: 'kasb_savol', kompaniya_id: 9, savol: 'Omborda nima bor?' })).status).toBe(403);
    });
    it('superadmin kompaniyasiz global kasb_savol rejimida tizim ko‘rsatkichlari bilan javob beradi, oddiy rol rad etiladi', async () => {
      let sentBody = '';
      const f = vi.fn(async (u: string, init?: RequestInit) => {
        const s = sarfRpc(u); if (s) return s;
        const url = String(u);
        if (url.includes('t2_agent_muhit_v1')) return rpcJavob({ ok: true, scope: 'global', qoidalar: [{ doira: 'yadro', kod: 'k', matn: 'rule' }], xotira: [], manbalar: [], model: 'google/gemini-2.5-flash-lite' });
        if (url.includes('t2_men_v1')) return rpcJavob({ ok: true, platform_role: 'superadmin', foydalanuvchi: { id: 7, ism: 'Anvar', login: 'anvar' }, context_kompaniyalar: [{ kompaniya_id: 1, nom: 'A' }] });
        if (url.includes('t2_agent_markaz_v1')) return rpcJavob({ ok: true, kompaniyalar: 12, kutilmoqda: 3 });
        if (url.includes('t2_agent_taklif_royxat_v1')) return rpcJavob({ ok: true, natija: [{ id: 101, sarlavha: 'Yangi qoida' }] });
        if (url.includes('t2_agent_bilim_v1') || url.includes('t2_agent_uslub_v1') || url.includes('t2_agent_shaxsiy_v1')) return rpcJavob({ ok: true, natija: [] });
        if (url.includes('openrouter.ai')) {
          sentBody = String(init?.body ?? '{}');
          return rpcJavob({ choices: [{ message: { content: JSON.stringify({ javob: 'Platformada 12 ta kompaniya va 3 ta kutilayotgan taklif bor.', harakatlar: [] }) } }], usage: { prompt_tokens: 10, completion_tokens: 8 } });
        }
        return new Response('{}', { status: 500 });
      });
      vi.stubGlobal('fetch', f);
      const r = await postSa({ amal: 'kasb_savol', savol: 'Platforma holati qanday?' }, env({ OPENROUTER_API_KEY: 'k', GROQ_API_KEY: undefined }));
      expect(r.status).toBe(200);
      const j = await r.json() as { ok: boolean; kasb: { profil: string; rol: string }; javob: string };
      expect(j).toMatchObject({ ok: true, kasb: { rol: 'superadmin', profil: 'platform_orchestrator' }, javob: 'Platformada 12 ta kompaniya va 3 ta kutilayotgan taklif bor.' });
      expect(sentBody).toContain('platforma_global');
      expect(sentBody).toContain('12');
      expect(f.mock.calls.some(([u]) => String(u).includes('t2_agent_fakt_v1') || String(u).includes('t2_agent_harakat_taklif_v1'))).toBe(false);
      // global suhbat ham audit iziga yoziladi (egasi 2026-12-03): kompaniya_id = null, ruxsatni baza (scope guard) tekshiradi
      const jurnal = f.mock.calls.find(([u]) => String(u).includes('t2_agent_jurnal_yoz_v1'));
      expect(jurnal).toBeTruthy();
      expect(JSON.parse(String((jurnal![1] as RequestInit).body))).toMatchObject({ p_actor_id: 7, p_kompaniya_id: null, p_tur: 'savol' });
    });

    it('oddiy foydalanuvchi kompaniyasiz (global) kasb_savol yubora olmaydi — bazadagi rol bo‘yicha rad, model chaqirilmaydi', async () => {
      const f = vi.fn(async (u: string) => {
        const s = sarfRpc(u); if (s) return s;
        const url = String(u);
        if (url.includes('t2_men_v1')) return rpcJavob({ ok: true, platform_role: null, foydalanuvchi: { id: 7 }, context_kompaniyalar: [{ kompaniya_id: 1, nom: 'A', effective_role: 'kuzatuvchi', permissions: [] }] });
        return new Response('{}', { status: 500 });
      });
      vi.stubGlobal('fetch', f);
      // klient o'zini superadmin deb ko'rsatadigan maydonlarni yuboradi — e'tiborga olinmaydi
      const r = await post({ amal: 'kasb_savol', savol: 'Platforma holati qanday?', platformSuperadmin: true, rol: 'superadmin' }, env({ OPENROUTER_API_KEY: 'k' }));
      expect(r.status).toBeGreaterThanOrEqual(400);
      expect(f.mock.calls.some(([u]) => String(u).includes('openrouter.ai') || String(u).includes('t2_agent_markaz_v1') || String(u).includes('t2_agent_taklif_royxat_v1'))).toBe(false);
    });
  });

  it('noma‘lum amal rad', async () => {
    vi.stubGlobal('fetch', vi.fn());
    expect((await post({ amal: 'sql_yoz' })).status).toBe(400);
  });
});

