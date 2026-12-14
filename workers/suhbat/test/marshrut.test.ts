import { describe, expect, it } from 'vitest';
import { aktorOl, marshrut } from '../src/marshrut';
import { dmId } from '../src/kontrakt';
import { Tarmoq, uuid } from './yordam';

const sorov = (yol: string, o: { u?: string | null; k?: string | null; method?: string; body?: unknown; h?: Record<string, string> } = {}) => {
  const h = new Headers(o.h);
  if (o.u !== null) h.set('x-suhbat-u', o.u ?? '1');
  if (o.k !== null) h.set('x-suhbat-k', o.k ?? '10');
  if (o.body !== undefined) h.set('Content-Type', 'application/json');
  return new Request('https://suhbat.ichki' + yol, { method: o.method ?? (o.body !== undefined ? 'POST' : 'GET'), headers: h, body: o.body === undefined ? undefined : JSON.stringify(o.body) });
};

describe('aktor sarlavhalari', () => {
  it('to\'g\'ri va noto\'g\'ri qiymatlar', () => {
    expect(aktorOl(new Headers({ 'x-suhbat-u': '5', 'x-suhbat-k': '10,20,10' }))).toEqual({ u: 5, kompaniyalar: [10, 20] });
    expect(aktorOl(new Headers({ 'x-suhbat-u': '5', 'x-suhbat-k': '' }))).toEqual({ u: 5, kompaniyalar: [] });
    for (const [u, k] of [['0', '1'], ['-1', '1'], ['1.5', '1'], ['abc', '1'], ['5', '1,x'], ['5', '1,,2']]) {
      expect(aktorOl(new Headers({ 'x-suhbat-u': u, 'x-suhbat-k': k }))).toBeNull();
    }
    expect(aktorOl(new Headers({ 'x-suhbat-u': '5' }))).toBeNull();
  });
});

describe('HTTP marshrut (BFF → Worker)', () => {
  it('aktorsiz — 401', async () => {
    const r = await marshrut(sorov('/v1/royxat', { u: null }), new Tarmoq().bogliqlik());
    expect([r.status, await r.json()]).toEqual([401, { ok: false, kod: 'AKTOR_YOQ' }]);
  });

  it('dm → xabar → tarix → ro\'yxat → o\'qildi', async () => {
    const d = new Tarmoq().bogliqlik();
    const r1 = await marshrut(sorov('/v1/dm', { body: { hamroh: 2 } }), d);
    expect(await r1.json()).toMatchObject({ ok: true, yangi: true, info: { id: 'dm-1-2', turi: 'dm' } });
    const k = uuid();
    const r2 = await marshrut(sorov('/v1/suhbat/dm-1-2/xabar', { body: { klient_id: k, matn: 'salom' } }), d);
    expect(await r2.json()).toMatchObject({ ok: true, xabar: { seq: 1, klient_id: k } });
    const r3 = await marshrut(sorov('/v1/suhbat/dm-1-2/xabarlar?limit=10', { u: '2' }), d);
    expect(await r3.json()).toMatchObject({ ok: true, yana: false, xabarlar: [{ matn: 'salom' }] });
    const r4 = await marshrut(sorov('/v1/royxat', { u: '2' }), d);
    expect(await r4.json()).toMatchObject({ ok: true, royxat: [{ suhbat: 'dm-1-2', oqilmagan: 1 }] });
    const r5 = await marshrut(sorov('/v1/suhbat/dm-1-2/oqildi', { u: '2', body: { seq: 1 } }), d);
    expect(await r5.json()).toMatchObject({ ok: true, element: { oqilmagan: 0 } });
    expect(r5.headers.get('Cache-Control')).toBe('no-store');
  });

  it('o\'zi bilan dm va noto\'g\'ri tana — 400', async () => {
    const d = new Tarmoq().bogliqlik();
    expect((await marshrut(sorov('/v1/dm', { body: { hamroh: 1 } }), d)).status).toBe(400);
    expect((await marshrut(sorov('/v1/dm', { body: [1] }), d)).status).toBe(400);
    expect((await marshrut(sorov('/v1/dm', { method: 'POST', body: undefined, h: { 'Content-Type': 'application/json' } }), d)).status).toBe(400);
  });

  it('guruh: begona kompaniyaga yaratib bo\'lmaydi', async () => {
    const d = new Tarmoq().bogliqlik();
    const klient_id = uuid();
    const r = await marshrut(sorov('/v1/guruh', { body: { klient_id, nom: 'X', azolar: [2], kompaniya_id: 99 } }), d);
    expect([r.status, await r.json()]).toEqual([403, { ok: false, kod: 'KOMPANIYA_YOPIQ' }]);
    const ok = await marshrut(sorov('/v1/guruh', { body: { klient_id, nom: '  Obyekt   7 ', azolar: [2, 3], kompaniya_id: 10 } }), d);
    expect(await ok.json()).toMatchObject({ ok: true, info: { id: 'g-' + klient_id, nom: 'Obyekt 7', kompaniya_id: 10 } });
    expect((await marshrut(sorov('/v1/guruh', { body: { klient_id: 'yomon', nom: 'X', azolar: [] } }), d)).status).toBe(400);
  });

  it('noto\'g\'ri yo\'l, id va so\'rov parametrlari', async () => {
    const d = new Tarmoq().bogliqlik();
    expect((await marshrut(sorov('/v2/royxat'), d)).status).toBe(404);
    expect((await marshrut(sorov('/v1/suhbat/../xabarlar'), d)).status).toBe(404);
    expect((await marshrut(sorov('/v1/suhbat/dm-1-2/xabarlar?oldin=abc'), d)).status).toBe(400);
    expect((await marshrut(sorov('/v1/suhbat/dm-1-2/xabar', { body: { klient_id: uuid(), matn: '   ' } }), d)).status).toBe(400);
  });

  it('ws: Upgrade sarlavhasisiz — 426', async () => {
    const d = new Tarmoq().bogliqlik();
    expect((await marshrut(sorov('/v1/ws'), d)).status).toBe(426);
    expect((await marshrut(sorov('/v1/ws', { h: { Upgrade: 'websocket' } }), d)).status).toBe(200);
  });

  it('qosh: havola orqali kirish marshruti', async () => {
    const d = new Tarmoq().bogliqlik();
    const kid = '00000000-0000-4000-8000-000000000009';
    await marshrut(sorov('/v1/guruh', { body: { klient_id: kid, nom: 'G', azolar: [2] } }), d);
    const r = await marshrut(sorov('/v1/suhbat/g-' + kid + '/qosh', { u: '3', k: '', method: 'POST' }), d);
    expect(await r.json()).toMatchObject({ ok: true, yangi: true });
    expect((await marshrut(sorov('/v1/suhbat/g-' + kid + '/qosh', { u: '3', k: '', method: 'GET' }), d)).status).toBe(404);
  });
});

describe('ichki signal (DB hodisasi -> WS)', () => {
  const signalSorov = (body: unknown) => new Request('https://suhbat.ichki/v1/signal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  it('signal faqat nishondagi foydalanuvchining qurilmalariga boradi (aktor sarlavhasiz)', async () => {
    const t = new Tarmoq();
    const a1 = t.ulan(5, [10]);
    const a2 = t.ulan(5, []);
    const b = t.ulan(6, [10]);
    const r = await marshrut(signalSorov({ users: [5], k: 'balans', kompaniya_id: 10 }), t.bogliqlik());
    expect([r.status, await r.json()]).toEqual([200, { ok: true }]);
    expect(a1.kelgan).toEqual([{ t: 'signal', k: 'balans', kompaniya_id: 10 }]);
    expect(a2.kelgan).toEqual([{ t: 'signal', k: 'balans', kompaniya_id: 10 }]);
    expect(b.kelgan).toEqual([]);
  });

  it('noto\'g\'ri turi, bo\'sh yoki ko\'p foydalanuvchi, noto\'g\'ri id — 400', async () => {
    const t = new Tarmoq();
    for (const body of [
      { users: [5], k: 'xabar' }, { users: [], k: 'balans' }, { users: Array.from({ length: 41 }, (_, i) => i + 1), k: 'balans' },
      { users: [0], k: 'balans' }, { users: [5], k: 'balans', kompaniya_id: 'x' }, { users: [5], k: 'versiya', v: 'x'.repeat(81) },
    ]) {
      expect((await marshrut(signalSorov(body), t.bogliqlik())).status).toBe(400);
    }
  });

  it('GET /v1/signal ochiq emas (aktorsiz 401)', async () => {
    const r = await marshrut(new Request('https://suhbat.ichki/v1/signal'), new Tarmoq().bogliqlik());
    expect(r.status).toBe(401);
  });

  it('salom uchun o\'qilmaganlar xaritasi DO ichidan (faqat > 0)', async () => {
    const t = new Tarmoq();
    const id = dmId(1, 2);
    await t.chat(id).yarat({ id, turi: 'dm', nom: null, kompaniya_id: null, yaratuvchi: 1, azolar: [2] });
    await t.chat(id).yubor({ u: 1, kompaniyalar: [] }, { klient_id: uuid(), matn: 'a' });
    expect(t.user(2).oqilmaganlar({ u: 2, kompaniyalar: [] })).toEqual({ [id]: 1 });
    expect(t.user(1).oqilmaganlar({ u: 1, kompaniyalar: [] })).toEqual({});
  });
});