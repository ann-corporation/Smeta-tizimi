import { describe, expect, it } from 'vitest';
import { dmId, guruhId, MATN_MAX } from '../src/kontrakt';
import { chatSxema, chatYarat, oqildi, tarix, xabarYoz } from '../src/chat-core';
import { nodeSql, Tarmoq, uuid } from './yordam';

const A = { u: 1, kompaniyalar: [10] };
const B = { u: 2, kompaniyalar: [10] };
const C = { u: 3, kompaniyalar: [20] };

async function dm(t: Tarmoq, a = A, b = B) {
  const id = dmId(a.u, b.u);
  const r = await t.chat(id).yarat({ id, turi: 'dm', nom: null, kompaniya_id: null, yaratuvchi: a.u, azolar: [b.u] });
  expect(r.ok).toBe(true);
  return id;
}

describe('1:1 suhbat oqimi', () => {
  it('yaratish idempotent, dublikat yo\'q (deterministik id)', async () => {
    const t = new Tarmoq();
    expect(dmId(2, 1)).toBe(dmId(1, 2));
    const id = await dm(t);
    const takror = await t.chat(id).yarat({ id, turi: 'dm', nom: null, kompaniya_id: null, yaratuvchi: B.u, azolar: [A.u] });
    expect(takror.ok && takror.yangi).toBe(false);
    expect(t.user(1).royxat(A)).toMatchObject({ ok: true, royxat: [{ suhbat: id, turi: 'dm', hamroh: 2, oqilmagan: 0 }] });
    expect(t.user(2).royxat(B)).toMatchObject({ ok: true, royxat: [{ suhbat: id, hamroh: 1 }] });
  });

  it('xabar → fan-out: ikkala ro\'yxat, real vaqt freymlari, o\'qilmaganlar', async () => {
    const t = new Tarmoq();
    const id = await dm(t);
    const wsB = t.ulan(2, [10]);
    const wsA2 = t.ulan(1, [10]); // A ning ikkinchi qurilmasi
    const r = await t.chat(id).yubor(A, { klient_id: uuid(), matn: '  Salom, beton keldimi?  ' });
    expect(r.ok && r.xabar).toMatchObject({ seq: 1, muallif: 1, matn: 'Salom, beton keldimi?', ochirildi: false });
    expect(wsB.kelgan.map(f => f.t)).toEqual(['xabar', 'royxat']);
    expect(wsA2.kelgan.map(f => f.t)).toEqual(['xabar', 'royxat']);
    const rb = t.user(2).royxat(B);
    expect(rb.ok && rb.royxat[0]).toMatchObject({ oxirgi_seq: 1, oqilmagan: 1, oxirgi_muallif: 1, oxirgi_korinish: 'Salom, beton keldimi?' });
    const ra = t.user(1).royxat(A);
    expect(ra.ok && ra.royxat[0]).toMatchObject({ oqilmagan: 0, oqilgan: 1 }); // o'z xabari o'qilgan
  });

  it('klient_id idempotent: takror yuborish yangi xabar yaratmaydi, zidd klient_id rad', async () => {
    const t = new Tarmoq();
    const id = await dm(t);
    const k = uuid();
    const r1 = await t.chat(id).yubor(A, { klient_id: k, matn: 'bir' });
    const r2 = await t.chat(id).yubor(A, { klient_id: k, matn: 'bir' });
    expect(r1.ok && r2.ok && r2.xabar.seq).toBe(1);
    const rb = t.user(2).royxat(B);
    expect(rb.ok && rb.royxat[0].oqilmagan).toBe(1); // ikki marta sanalmadi
    expect(await t.chat(id).yubor(A, { klient_id: k, matn: 'boshqa' })).toMatchObject({ ok: false, kod: 'KLIENT_ID_ZIDD' });
    expect(await t.chat(id).yubor(B, { klient_id: k, matn: 'bir' })).toMatchObject({ ok: false, kod: 'KLIENT_ID_ZIDD' });
  });

  it('a\'zo bo\'lmagan odam o\'qiy/yoza olmaydi', async () => {
    const t = new Tarmoq();
    const id = await dm(t);
    expect(await t.chat(id).yubor(C, { klient_id: uuid(), matn: 'x' })).toMatchObject({ ok: false, kod: 'AZO_EMAS', status: 403 });
    expect(t.chat(id).tarix(C, {})).toMatchObject({ ok: false, kod: 'AZO_EMAS' });
    expect(t.chat('dm-7-8').info(A)).toMatchObject({ ok: false, kod: 'SUHBAT_TOPILMADI', status: 404 });
  });

  it('o\'qildi: kursor faqat oldinga, o\'qilmaganlar qayta hisoblanadi, ro\'yxat freymi', async () => {
    const t = new Tarmoq();
    const id = await dm(t);
    for (let i = 0; i < 3; i++) await t.chat(id).yubor(A, { klient_id: uuid(), matn: 'x' + i });
    const ws = t.ulan(2, [10]);
    expect(await t.user(2).oqildi(B, id, 2)).toMatchObject({ ok: true, element: { oqilgan: 2, oqilmagan: 1 } });
    expect(await t.user(2).oqildi(B, id, 1)).toMatchObject({ ok: true, element: { oqilgan: 2, oqilmagan: 1 } }); // orqaga ketmaydi
    expect(await t.user(2).oqildi(B, id, 999)).toMatchObject({ ok: true, element: { oqilgan: 3, oqilmagan: 0 } }); // oxirgidan oshmaydi
    expect(ws.kelgan.filter(f => f.t === 'royxat')).toHaveLength(3);
  });

  it('fan-out xatosi xabarni bekor qilmaydi', async () => {
    const t = new Tarmoq();
    const id = await dm(t);
    t.buzuq.add(2);
    const r = await t.chat(id).yubor(A, { klient_id: uuid(), matn: 'baribir saqlanadi' });
    expect(r.ok).toBe(true);
    expect(t.chat(id).tarix(B, {})).toMatchObject({ ok: true, xabarlar: [{ seq: 1 }] });
  });
});

describe('guruh va egalik', () => {
  it('kompaniya guruhi: chiqqan a\'zo ko\'rmaydi, shaxsiy 1:1 esa unda qoladi', async () => {
    const t = new Tarmoq();
    const gid = guruhId(uuid());
    const r = await t.chat(gid).yarat({ id: gid, turi: 'guruh', nom: 'Obyekt-7', kompaniya_id: 10, yaratuvchi: 1, azolar: [2] });
    expect(r.ok && r.info.azolar.map(a => [a.u, a.rol])).toEqual([[1, 'egasi'], [2, 'azo']]);
    const id = await dm(t);
    await t.chat(gid).yubor(A, { klient_id: uuid(), matn: 'guruhga' });
    const Bchiqdi = { u: 2, kompaniyalar: [] };
    const ro = t.user(2).royxat(Bchiqdi);
    expect(ro.ok && ro.royxat.map(e => e.suhbat)).toEqual([id]);
    expect(t.chat(gid).tarix(Bchiqdi, {})).toMatchObject({ ok: false, kod: 'KOMPANIYA_YOPIQ' });
    expect(await t.chat(gid).yubor(Bchiqdi, { klient_id: uuid(), matn: 'x' })).toMatchObject({ ok: false, kod: 'KOMPANIYA_YOPIQ' });
    // Chiqqan kompaniya ulanishiga guruh freymi bormaydi
    const ws = t.ulan(2, []);
    await t.chat(gid).yubor(A, { klient_id: uuid(), matn: 'yana' });
    expect(ws.kelgan).toHaveLength(0);
  });

  it('turi yoki kompaniyasi boshqa suhbat bilan id ziddiyati — TURI_ZIDD', async () => {
    const t = new Tarmoq();
    const gid = guruhId(uuid());
    await t.chat(gid).yarat({ id: gid, turi: 'guruh', nom: 'a', kompaniya_id: 10, yaratuvchi: 1, azolar: [] });
    expect(await t.chat(gid).yarat({ id: gid, turi: 'guruh', nom: 'a', kompaniya_id: 20, yaratuvchi: 1, azolar: [] }))
      .toMatchObject({ ok: false, kod: 'TURI_ZIDD', status: 409 });
  });

  it('guruh a\'zolari chegarasi', async () => {
    const t = new Tarmoq();
    const gid = guruhId(uuid());
    const azolar = Array.from({ length: 200 }, (_, i) => i + 2);
    expect(await t.chat(gid).yarat({ id: gid, turi: 'guruh', nom: 'katta', kompaniya_id: null, yaratuvchi: 1, azolar }))
      .toMatchObject({ ok: false, kod: 'AZO_KOP' });
  });
});

describe('tarix, javob, WebSocket freymlari', () => {
  it('tarix sahifalari: eski → yangi, `yana` belgisi, kursor bilan', async () => {
    const t = new Tarmoq();
    const id = await dm(t);
    for (let i = 1; i <= 5; i++) await t.chat(id).yubor(A, { klient_id: uuid(), matn: 'm' + i });
    const s1 = t.chat(id).tarix(B, { limit: 2 });
    expect(s1.ok && [s1.xabarlar.map(x => x.seq), s1.yana]).toEqual([[4, 5], true]);
    const s2 = t.chat(id).tarix(B, { oldin: 4, limit: 3 });
    expect(s2.ok && [s2.xabarlar.map(x => x.seq), s2.yana]).toEqual([[1, 2, 3], false]);
  });

  it('javob (reply) faqat mavjud xabarga', async () => {
    const t = new Tarmoq();
    const id = await dm(t);
    await t.chat(id).yubor(A, { klient_id: uuid(), matn: 'savol' });
    expect(await t.chat(id).yubor(B, { klient_id: uuid(), matn: 'javob', javob_seq: 1 })).toMatchObject({ ok: true, xabar: { javob_seq: 1 } });
    expect(await t.chat(id).yubor(B, { klient_id: uuid(), matn: 'x', javob_seq: 99 })).toMatchObject({ ok: false, kod: 'NOTOGRI_SOROV' });
  });

  it('WS: yubor → ack + xabar; noto\'g\'ri freym → xato', async () => {
    const t = new Tarmoq();
    const id = await dm(t);
    const ws = t.ulan(1, [10]);
    const k = uuid();
    await t.user(1).freym(ws.ulanish, JSON.stringify({ t: 'yubor', suhbat: id, klient_id: k, matn: 'ws orqali' }));
    expect(ws.kelgan.map(f => f.t)).toEqual(['xabar', 'royxat', 'ack']);
    expect(ws.kelgan[2]).toEqual({ t: 'ack', klient_id: k, suhbat: id, seq: 1 });
    await t.user(1).freym(ws.ulanish, '{bu json emas');
    await t.user(1).freym(ws.ulanish, JSON.stringify({ t: 'yubor', suhbat: id, klient_id: uuid(), matn: 'x'.repeat(MATN_MAX + 1) }));
    await t.user(1).freym(ws.ulanish, JSON.stringify({ t: 'yubor', suhbat: 'dm-1-3', klient_id: uuid(), matn: 'x' }));
    expect(ws.kelgan.slice(3)).toMatchObject([
      { t: 'xato', kod: 'NOTOGRI_SOROV' }, { t: 'xato', kod: 'MATN_UZUN' }, { t: 'xato', kod: 'SUHBAT_TOPILMADI' },
    ]);
  });

  it('WS: oqildi freymi', async () => {
    const t = new Tarmoq();
    const id = await dm(t);
    await t.chat(id).yubor(A, { klient_id: uuid(), matn: 'x' });
    const ws = t.ulan(2, [10]);
    await t.user(2).freym(ws.ulanish, JSON.stringify({ t: 'oqildi', suhbat: id, seq: 1 }));
    expect(ws.kelgan).toMatchObject([{ t: 'royxat', element: { oqilgan: 1, oqilmagan: 0 } }]);
  });
});

describe('qator yozish byudjeti (ADR §2)', () => {
  it('bitta xabar suhbat bazasida ≤ 2 qator yozadi (xabar + yuboruvchi kursori)', () => {
    const sql = nodeSql();
    chatSxema(sql);
    chatYarat(sql, { id: 'dm-1-2', turi: 'dm', nom: null, kompaniya_id: null, yaratuvchi: 1, azolar: [2], hozir: 1 });
    const oldin = sql.yozildi();
    xabarYoz(sql, A, { klient_id: uuid(), matn: 'x', hozir: 2 });
    expect(sql.yozildi() - oldin).toBeLessThanOrEqual(2);
    const o2 = sql.yozildi();
    oqildi(sql, B, 1);
    oqildi(sql, B, 1); // takror o'qildi — yozuv yo'q
    expect(sql.yozildi() - o2).toBe(1);
    expect(tarix(sql, B, {}).xabarlar).toHaveLength(1);
  });

  it("taklif havolasi: qosh - begona guruhga a'zo bo'ladi, idempotent, DM va kompaniya guruhiga yo'q", async () => {
    const t = new Tarmoq();
    const id = guruhId(uuid());
    await t.chat(id).yarat({ id, turi: 'guruh', nom: 'G', kompaniya_id: null, yaratuvchi: A.u, azolar: [B.u] });
    expect(await t.chat(id).yubor(C, { klient_id: uuid(), matn: 'x' })).toMatchObject({ ok: false, kod: 'AZO_EMAS' });
    expect(await t.chat(id).qosh(C)).toMatchObject({ ok: true, yangi: true });
    expect(await t.chat(id).yubor(C, { klient_id: uuid(), matn: 'salom' })).toMatchObject({ ok: true });
    expect(await t.chat(id).qosh(C)).toMatchObject({ ok: true, yangi: false });
    const rc = t.user(3).royxat(C);
    expect(rc.ok && rc.royxat.map(e => e.suhbat)).toEqual([id]);
    const d = await dm(t);
    expect(await t.chat(d).qosh(C)).toMatchObject({ ok: false, kod: 'KOMPANIYA_YOPIQ' });
    const kid = guruhId(uuid());
    await t.chat(kid).yarat({ id: kid, turi: 'guruh', nom: 'K', kompaniya_id: 10, yaratuvchi: A.u, azolar: [B.u] });
    expect(await t.chat(kid).qosh(C)).toMatchObject({ ok: false, kod: 'KOMPANIYA_YOPIQ' });
    expect(await t.chat(guruhId(uuid())).qosh(C)).toMatchObject({ ok: false, kod: 'SUHBAT_TOPILMADI' });
  });
});
