/** Oyna imkoniyatlari: tahrir/o'chirish, reaksiya, media/karta/uzatish, qidiruv, qadash/ovozsiz/arxiv, o'qilganlik freymi, blok; begona odam va kompaniya. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import Ajv2020 from 'ajv/dist/2020.js';
import { dmId, guruhId, KURSOR_AZO_MAX, TAHRIR_MUDDAT_MS, type WsServer } from '../src/kontrakt';
import { chatSxema, chatYarat, tarix, xabarTahrir, xabarYoz } from '../src/chat-core';
import { marshrut } from '../src/marshrut';
import { nodeSql, Tarmoq, uuid } from './yordam';

const A = { u: 1, kompaniyalar: [10] }; const B = { u: 2, kompaniyalar: [10] }; const C = { u: 3, kompaniyalar: [20] };
const sxema = JSON.parse(readFileSync(new URL('../kontrakt/v1/suhbat.schema.json', import.meta.url), 'utf8'));
const ajv = new Ajv2020({ strict: false, allErrors: true });
ajv.addSchema(sxema);
const mos = (def: string, v: unknown) => { const f = ajv.getSchema(`${sxema.$id}#/$defs/${def}`)!; if (!f(v)) throw new Error(JSON.stringify(f.errors)); return true; };
const MEDIA = { kalit: 'hm/1', sha256: 'a'.repeat(64), bayt: 10, mime: 'image/png', nom: 'Beton surati.png', eskiz: null, davomiylik_ms: null, hisob: { turi: 'foydalanuvchi' as const, id: 1 } };

async function dm(t: Tarmoq) {
  const id = dmId(1, 2);
  await t.chat(id).yarat({ id, turi: 'dm', nom: null, kompaniya_id: null, yaratuvchi: 1, azolar: [2] });
  return id;
}
async function guruh(t: Tarmoq, kompaniya_id: number | null = 10, azolar = [2]) {
  const id = guruhId(uuid());
  await t.chat(id).yarat({ id, turi: 'guruh', nom: 'G', kompaniya_id, yaratuvchi: 1, azolar });
  return id;
}
const y = async (t: Tarmoq, id: string, a: typeof A, matn: string) => { const r = await t.chat(id).yubor(a, { klient_id: uuid(), matn }); if (!r.ok) throw new Error(r.kod); return r.xabar; };
const sorov = (t: Tarmoq, a: typeof A, yol: string, body?: unknown) => marshrut(new Request('https://x' + yol, {
  method: body === undefined ? 'GET' : 'POST', headers: { 'x-suhbat-u': String(a.u), 'x-suhbat-k': a.kompaniyalar.join(',') }, body: body === undefined ? undefined : JSON.stringify(body),
}), t.bogliqlik());

describe('tahrir va o‘chirish', () => {
  it('o‘z xabari tahrirlanadi: hammaga shu seq bilan keladi, ro‘yxat ko‘rinishi yangilanadi, o‘qilmagan soni oshmaydi', async () => {
    const t = new Tarmoq(); const id = await dm(t);
    const x = await y(t, id, A, 'Beton 5 kub');
    const ws = t.ulan(2, [10]);
    expect(await t.chat(id).tahrir(A, { seq: x.seq, matn: 'Beton 6 kub' })).toMatchObject({ ok: true, xabar: { seq: 1, matn: 'Beton 6 kub' } });
    expect(ws.kelgan.map(f => f.t)).toEqual(['xabar', 'royxat']);
    const r = t.user(2).royxat(B);
    expect(r.ok && r.royxat[0]).toMatchObject({ oxirgi_korinish: 'Beton 6 kub', oqilmagan: 1, oxirgi_seq: 1 });
    for (const f of ws.kelgan) mos('wsServer', f);
  });
  it('begonaning xabari tahrirlanmaydi/o‘chirilmaydi, 48 soatdan keyin o‘ziniki ham', async () => {
    const t = new Tarmoq(); const id = await dm(t);
    const x = await y(t, id, A, 'bir');
    expect(await t.chat(id).tahrir(B, { seq: x.seq, matn: 'x' })).toMatchObject({ ok: false, kod: 'RUXSAT_YOQ' });
    expect(await t.chat(id).ochir(B, x.seq)).toMatchObject({ ok: false, kod: 'RUXSAT_YOQ' });
    expect(await t.chat(id).ochir(C, x.seq)).toMatchObject({ ok: false, kod: 'AZO_EMAS' });
    t.soat += TAHRIR_MUDDAT_MS + 10;
    expect(await t.chat(id).tahrir(A, { seq: x.seq, matn: 'x' })).toMatchObject({ ok: false, kod: 'MUDDAT_OTDI' });
    expect(await t.chat(id).ochir(A, x.seq)).toMatchObject({ ok: false, kod: 'MUDDAT_OTDI' });
  });
  it('o‘chirilgan xabar: mazmuni bazadan ketadi, qidiruvda va media olishda chiqmaydi, izi qoladi', async () => {
    const t = new Tarmoq(); const id = await dm(t);
    const r = await t.chat(id).yubor(A, { klient_id: uuid(), matn: 'maxfiy izoh', media: MEDIA });
    expect(r.ok && r.xabar).toMatchObject({ turi: 'media', media: { nom: 'Beton surati.png' } });
    await t.chat(id).reaksiya(B, { seq: 1, e: '👍' });
    const o = await t.chat(id).ochir(A, 1);
    expect(o.ok && o.xabar).toEqual({ suhbat: id, seq: 1, klient_id: expect.any(String), muallif: 1, vaqt: expect.any(Number), turi: 'matn', matn: null, javob_seq: null, tahrirlandi: null, ochirildi: true });
    expect(t.chat(id).xabar(B, 1)).toMatchObject({ ok: false, kod: 'SUHBAT_TOPILMADI' });
    expect(t.chat(id).qidir(B, { soz: 'maxfiy' })).toMatchObject({ ok: true, xabarlar: [] });
    const ro = t.user(2).royxat(B);
    expect(ro.ok && ro.royxat[0].oxirgi_korinish).toBeNull();
    expect(await t.chat(id).tahrir(A, { seq: 1, matn: 'tiriltirish' })).toMatchObject({ ok: false, kod: 'SUHBAT_TOPILMADI' });
  });
  it('guruh egasi boshqaning xabarini o‘chira oladi, oddiy a’zo — yo‘q', async () => {
    const t = new Tarmoq(); const id = await guruh(t);
    await y(t, id, B, 'reklama'); await y(t, id, A, 'egasi');
    expect(await t.chat(id).ochir(B, 2)).toMatchObject({ ok: false, kod: 'RUXSAT_YOQ' });
    expect(await t.chat(id).ochir(A, 1)).toMatchObject({ ok: true, xabar: { ochirildi: true } });
  });
});

describe('media, hujjat kartasi, uzatish, reaksiya', () => {
  it('kartada hujjat raqami yo‘q: matn faqat turini aytadi; sxemaga mos', async () => {
    const t = new Tarmoq(); const id = await dm(t);
    const ws = t.ulan(2, [10]);
    const r = await sorov(t, A, `/v1/suhbat/${id}/maxsus`, { klient_id: uuid(), karta: { jadval: 't2_akt', id: 41 }, matn: 'Ko‘rib chiqing' });
    expect(await r.json()).toMatchObject({ ok: true, xabar: { turi: 'matn', matn: '📄 F-2\nKo‘rib chiqing', karta: { jadval: 't2_akt', id: 41 } } });
    await sorov(t, A, `/v1/suhbat/${id}/maxsus`, { klient_id: uuid(), media: MEDIA });
    await sorov(t, A, `/v1/suhbat/${id}/maxsus`, { klient_id: uuid(), matn: 'uzatildi', forward: { muallif: 9, vaqt: 5 } });
    await t.chat(id).reaksiya(B, { seq: 1, e: '✅' });
    for (const f of ws.kelgan) mos('wsServer', f);
    const ro = t.user(2).royxat(B);
    expect(ro.ok && ro.royxat[0].oxirgi_korinish).toBe('uzatildi');
    expect(await t.chat(id).tahrir(A, { seq: 1, matn: 'x' })).toMatchObject({ ok: false, kod: 'RUXSAT_YOQ' });
  });
  it('oddiy xabar yo‘li va WS orqali media/karta soxtalashtirib bo‘lmaydi', async () => {
    const t = new Tarmoq(); const id = await dm(t);
    const r = await (await sorov(t, A, `/v1/suhbat/${id}/xabar`, { klient_id: uuid(), matn: 'x', media: MEDIA, karta: { jadval: 't2_akt', id: 1 }, forward: { muallif: 2, vaqt: 1 } })).json() as { xabar: object };
    expect(r.xabar).not.toHaveProperty('media'); expect(r.xabar).not.toHaveProperty('karta'); expect(r.xabar).not.toHaveProperty('forward');
    const ws = t.ulan(1, [10]);
    await t.user(1).freym(ws.ulanish, JSON.stringify({ t: 'yubor', suhbat: id, klient_id: uuid(), matn: 'y', media: MEDIA }));
    expect((ws.kelgan[0] as Extract<WsServer, { t: 'xabar' }>).xabar).not.toHaveProperty('media');
    for (const yomon of [{ media: { ...MEDIA, eskiz: 'javascript:1' } }, { media: { ...MEDIA, sha256: 'x' } }, { karta: { jadval: 't2_shartnoma', id: 1 } }, { karta: { jadval: 't2_akt', id: 0 } }, {}]) {
      expect((await sorov(t, A, `/v1/suhbat/${id}/maxsus`, { klient_id: uuid(), ...yomon })).status).toBe(400);
    }
  });
  it('reaksiya: bitta odam — bitta; qayta bosish oladi; ruxsatsiz belgi rad', async () => {
    const t = new Tarmoq(); const id = await dm(t); await y(t, id, A, 'x');
    expect(await t.chat(id).reaksiya(B, { seq: 1, e: '👍' })).toMatchObject({ ok: true, xabar: { reaksiyalar: [{ e: '👍', u: [2] }] } });
    expect(await t.chat(id).reaksiya(B, { seq: 1, e: '✅' })).toMatchObject({ ok: true, xabar: { reaksiyalar: [{ e: '✅', u: [2] }] } });
    const r = await t.chat(id).reaksiya(B, { seq: 1, e: '✅' });
    expect(r.ok && r.xabar.reaksiyalar).toBeUndefined();
    expect(await t.chat(id).reaksiya(B, { seq: 1, e: '<b>' })).toMatchObject({ ok: false, kod: 'NOTOGRI_SOROV' });
    expect(await t.chat(id).reaksiya(C, { seq: 1, e: '👍' })).toMatchObject({ ok: false, kod: 'AZO_EMAS' });
  });
});

describe('qidiruv va begona (sizib chiqmaslik)', () => {
  it('bitta suhbatda: lotin/kirill farqisiz, % va ! oddiy belgi', async () => {
    const t = new Tarmoq(); const id = await dm(t);
    await y(t, id, A, 'Арматура келди'); await y(t, id, A, 'chegirma 10% bo‘ldi'); await y(t, id, A, 'oddiy');
    const s = (soz: string) => { const r = t.chat(id).qidir(B, { soz }); return r.ok ? r.xabarlar.map(x => x.seq) : r.kod; };
    expect(s('armatura')).toEqual([1]);
    expect(s('10%')).toEqual([2]);
    expect(s('%%')).not.toEqual([3, 2, 1]);
    expect(s('a')).toBe('NOTOGRI_SOROV');
  });
  it('barcha suhbatlar: begona odam va chiqib ketgan kompaniya xabari topilmaydi', async () => {
    const t = new Tarmoq(); const d = await dm(t); const g = await guruh(t);
    await y(t, d, A, 'armatura shaxsiy'); await y(t, g, A, 'armatura guruhda');
    const topildi = async (a: typeof A) => { const r = await t.user(a.u).qidir(a, 'armatura'); return r.ok ? r.xabarlar.map(x => x.suhbat).sort() : r.kod; };
    expect(await topildi(B)).toEqual([d, g].sort());
    expect(await topildi({ u: 2, kompaniyalar: [] })).toEqual([d]); // kompaniyadan chiqqan
    expect(await topildi(C)).toEqual([]);
  });
  it('begona odam va begona kompaniya: har yangi yo‘l yopiq', async () => {
    const t = new Tarmoq(); const g = await guruh(t); const x = await y(t, g, A, 'sir');
    for (const [kim, kod] of [[C, 'AZO_EMAS'], [{ u: 2, kompaniyalar: [20] }, 'KOMPANIYA_YOPIQ']] as const) {
      for (const [yol, tana] of [[`xabar/${x.seq}`, undefined], ['qidir', { soz: 'sir' }], ['tahrir', { seq: 1, matn: 'x' }], ['ochir', { seq: 1 }], ['reaksiya', { seq: 1, e: '👍' }],
        ['maxsus', { klient_id: uuid(), media: MEDIA }]] as const) {
        const r = await sorov(t, kim as typeof A, `/v1/suhbat/${g}/${yol}`, tana);
        expect([yol, r.status, await r.json()]).toEqual([yol, 403, { ok: false, kod }]);
      }
      expect(await (await sorov(t, kim as typeof A, `/v1/suhbat/${g}/sozla`, { qadalgan: true })).json()).toEqual({ ok: false, kod: 'SUHBAT_TOPILMADI' });
    }
  });
});

describe('qadash, ovozsiz, arxiv', () => {
  it('sozlama faqat o‘ziniki; ovozsiz nishonga kirmaydi; arxiv yangi xabarda qaytadi (ovozsizda qoladi)', async () => {
    const t = new Tarmoq(); const id = await dm(t); const ws = t.ulan(2, [10], true); const eski = t.ulan(2, [10]);
    expect(t.user(2).sozla(B, id, { qadalgan: true })).toMatchObject({ ok: true, sozlama: { qadalgan: true, ovozsiz: false, arxiv: false } });
    expect(ws.kelgan.map(f => f.t)).toEqual(['sozlama']); mos('wsServer', ws.kelgan[0]);
    expect(eski.kelgan).toHaveLength(0); // kengaytmani bilmaydigan ilovaga notanish freym bormaydi
    const ra = t.user(1).royxat(A); expect(ra.ok && ra.sozlamalar).toEqual({});
    expect(t.user(2).sozla(B, id, { arxiv: true })).toMatchObject({ sozlama: { qadalgan: false, arxiv: true } });
    await y(t, id, A, 'yangi');
    const rb = t.user(2).royxat(B); expect(rb.ok && rb.sozlamalar[id].arxiv).toBe(false);
    expect(t.user(2).oqilmaganlar(B)).toEqual({ [id]: 1 });
    t.user(2).sozla(B, id, { arxiv: true, ovozsiz: true });
    await y(t, id, A, 'yana');
    const r2 = t.user(2).royxat(B); expect(r2.ok && r2.sozlamalar[id]).toMatchObject({ arxiv: true, ovozsiz: true });
    expect(t.user(2).oqilmaganlar(B)).toEqual({});
    expect(t.user(2).ovozsizlar()).toEqual([id]);
  });
});

describe('o‘qilganlik va blok', () => {
  it('o‘qildi: suhbatdoshning kengaytmali ulanishiga kursor freymi; takrorda yuborilmaydi; katta guruhda yo‘q', async () => {
    const t = new Tarmoq(); const id = await dm(t); await y(t, id, A, 'x');
    const ws = t.ulan(1, [10], true); const eski = t.ulan(1, [10]);
    await t.user(2).oqildi(B, id, 1); await t.user(2).oqildi(B, id, 1);
    expect(ws.kelgan).toEqual([{ t: 'kursor', suhbat: id, u: 2, seq: 1 }]); mos('wsServer', ws.kelgan[0]);
    expect(eski.kelgan).toHaveLength(0);
    const g = await guruh(t, 10, Array.from({ length: KURSOR_AZO_MAX }, (_, i) => i + 2)); await y(t, g, A, 'x');
    const oldin = ws.kelgan.length;
    await t.user(2).oqildi(B, g, 1);
    expect(ws.kelgan.slice(oldin).filter(f => f.t === 'kursor')).toHaveLength(0);
  });
  it('blok WebSocket orqali ham ishlaydi (avval faqat HTTP tekshirardi) va olib tashlanadi', async () => {
    const t = new Tarmoq(); const id = await dm(t); const ws = t.ulan(1, [10]);
    const yoz = () => t.user(1).freym(ws.ulanish, JSON.stringify({ t: 'yubor', suhbat: id, klient_id: uuid(), matn: 'x' }));
    expect((await sorov(t, B, `/v1/suhbat/${id}/blok`, { yoq: true })).status).toBe(200);
    await yoz(); expect(ws.kelgan.at(-1)).toMatchObject({ t: 'xato', kod: 'RUXSAT_YOQ' });
    await sorov(t, A, `/v1/suhbat/${id}/blok`, { yoq: false }); // bloklangan odam blokni ocholmaydi
    await yoz(); expect(ws.kelgan.at(-1)).toMatchObject({ t: 'xato', kod: 'RUXSAT_YOQ' });
    await sorov(t, B, `/v1/suhbat/${id}/blok`, { yoq: false });
    await yoz(); expect(ws.kelgan.at(-1)).toMatchObject({ t: 'ack' });
  });
});

it('eski bazadagi (yangi ustunsiz yozilgan) xabarlar o‘zgarmay o‘qiladi, tahrir 1 qator yozadi', () => {
  const sql = nodeSql(); chatSxema(sql);
  chatYarat(sql, { id: 'dm-1-2', turi: 'dm', nom: null, kompaniya_id: null, yaratuvchi: 1, azolar: [2], hozir: 1 });
  sql.exec(`insert into xabar (seq, klient_id, muallif, vaqt, turi, matn, qidiruv, javob_seq) values (1, ?, 1, 5, 'matn', 'eski', 'eski', null)`, uuid());
  chatSxema(sql); // qayta ochilish: ma'lumotga tegmaydi
  expect(tarix(sql, B, {}).xabarlar[0]).toEqual({ suhbat: 'dm-1-2', seq: 1, klient_id: expect.any(String), muallif: 1, vaqt: 5, turi: 'matn', matn: 'eski', javob_seq: null, tahrirlandi: null, ochirildi: false });
  const oldin = sql.yozildi(); xabarTahrir(sql, A, { seq: 1, matn: 'yangi', hozir: 9 }); expect(sql.yozildi() - oldin).toBe(1);
  const o2 = sql.yozildi(); xabarYoz(sql, A, { klient_id: uuid(), matn: null, karta: { jadval: 't2_aosr', id: 3 }, hozir: 9 }); expect(sql.yozildi() - o2).toBeLessThanOrEqual(2);
});
