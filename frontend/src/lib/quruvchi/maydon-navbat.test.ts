import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ davomatYoz: vi.fn(), davomatOl: vi.fn(), prostoyYoz: vi.fn(), talabnomaYoz: vi.fn(), fakt: vi.fn(), qoralama: vi.fn() }));
vi.mock('../../api/t2-maydon', async (o) => ({ ...(await o<typeof import('../../api/t2-maydon')>()), davomatYoz: api.davomatYoz, davomatOl: api.davomatOl, prostoyYoz: api.prostoyYoz, talabnomaYoz: api.talabnomaYoz }));
vi.mock('../../api/t2-usta', async (o) => ({ ...(await o<typeof import('../../api/t2-usta')>()), faktTogriYoz: api.fakt, navbatYozuviniYubor: api.qoralama }));
import { maydonHammasiniYubor, maydonNavbati, maydonOchir, maydonYoz, prorabFaktiniYubor, prorabOmbori, tabelAsosi } from './maydon-navbat';
import type { MDavomat } from './maydon';

const K = '2026-12-29';
const d = (kadr_id: number, soat: number, versiya = 1): MDavomat => ({ sana: K, kadr_id, ism: 'X' + kadr_id, brigada_id: null, soat, sabab: null, izoh: null, versiya });
const tabel = (qatorlar: Array<{ kadr_id: number; soat: number; sabab: null }>, server: MDavomat[] = []) =>
  ({ maydon: 'tabel' as const, yozuv: { kompaniyaId: 8, obyektId: 21, sana: K, qatorlar }, asos: tabelAsosi(qatorlar, server, K) });
const q = (kadr_id: number, soat: number) => ({ kadr_id, soat, sabab: null });
const UZILDI = { ok: false, code: 'NETWORK' };

beforeEach(() => { api.davomatOl.mockResolvedValue({ ok: true, qatorlar: [] }); api.davomatYoz.mockResolvedValue({ ok: true, yangi: 1 }); });
afterEach(async () => {
  for (const u of [7, 9]) for (const y of await maydonNavbati(u, 8)) await maydonOchir(y.id);
  for (const y of await prorabOmbori().hammasi()) await prorabOmbori().ochir(y.id);
  Object.values(api).forEach((f) => f.mockReset());
});

describe('maydon navbati: tabel, to‘xtalish, so‘rov aloqa uzilsa yo‘qolmaydi', () => {
  it('aloqa bor: darhol yoziladi, navbat bo‘sh', async () => {
    expect((await maydonYoz('a', 7, tabel([q(1, 8)]))).t).toBe('yozildi');
    expect(await maydonNavbati(7, 8)).toEqual([]);
  });
  it('aloqa yo‘q: telefonda qoladi, keyin AYNAN o‘sha operation_id bilan ketadi', async () => {
    api.prostoyYoz.mockResolvedValueOnce(UZILDI).mockResolvedValue({ ok: true, id: 1 });
    const yozuv = { kompaniyaId: 8, obyektId: 21, sana: K, soat: 2, sabab: 'svet' as never };
    expect((await maydonYoz('p1', 7, { maydon: 'prostoy', yozuv })).t).toBe('navbatda');
    expect(await maydonNavbati(7, 8)).toHaveLength(1);
    expect((await maydonHammasiniYubor(7)).yuborildi).toBe(1);
    expect(api.prostoyYoz.mock.calls.map((c) => c[0].operationId)).toEqual(['p1', 'p1']);
    expect(await maydonNavbati(7, 8)).toEqual([]);
  });
  it('server rad etsa navbatda qolmaydi, kodi shaklga qaytadi', async () => {
    api.talabnomaYoz.mockResolvedValue({ ok: false, code: 'ISH_BEGONA' });
    expect(await maydonYoz('t', 7, { maydon: 'talab', yozuv: { kompaniyaId: 8, obyektId: 21, ishQatorId: 1, resursQatorId: 2, miqdor: 1 } })).toEqual({ t: 'rad', code: 'ISH_BEGONA' });
    expect(await maydonNavbati(7, 8)).toEqual([]);
  });
  it('kechikkan tabel: orada boshqa odam o‘zgartirgan bo‘lsa ustidan YOZILMAYDI, sababi ko‘rinadi', async () => {
    api.davomatYoz.mockResolvedValueOnce(UZILDI);
    await maydonYoz('a', 7, tabel([q(1, 8)], [d(1, 4)]));
    api.davomatYoz.mockClear(); api.davomatOl.mockResolvedValue({ ok: true, qatorlar: [d(1, 10, 2)] });
    expect((await maydonHammasiniYubor(7)).rad).toBe(1);
    expect(api.davomatYoz).not.toHaveBeenCalled();
    expect((await maydonNavbati(7, 8))[0].xato).toMatch(/boshqa odam/);
  });
  it('javob yo‘qolgan bo‘lsa (serverda allaqachon bizning qiymat) — ziddiyat emas, takror xavfsiz ketadi', async () => {
    api.davomatYoz.mockResolvedValueOnce(UZILDI).mockResolvedValue({ ok: true, takror: true });
    await maydonYoz('a', 7, tabel([q(1, 8)], [d(1, 4)]));
    api.davomatOl.mockResolvedValue({ ok: true, qatorlar: [d(1, 8, 2)] });
    expect((await maydonHammasiniYubor(7)).yuborildi).toBe(1);
  });
  it('aloqasiz ikki marta tuzatish bitta tabelga birlashadi (oxirgi qiymat, boshqalari yo‘qolmaydi)', async () => {
    api.davomatYoz.mockResolvedValueOnce(UZILDI).mockResolvedValueOnce(UZILDI).mockResolvedValue({ ok: true });
    await maydonYoz('a', 7, tabel([q(1, 8), q(2, 8)])); await maydonYoz('b', 7, tabel([q(1, 6)]));
    expect(await maydonNavbati(7, 8)).toHaveLength(1);
    expect((await maydonHammasiniYubor(7)).yuborildi).toBe(1);
    expect(api.davomatYoz.mock.calls.at(-1)![0]).toMatchObject({ operationId: 'b', qatorlar: [q(2, 8), q(1, 6)] });
  });
  it('kunni o‘qib bo‘lmasa yozuv kutadi; obyekt doirasidan chiqqan bo‘lsa — rad', async () => {
    api.davomatYoz.mockResolvedValueOnce(UZILDI);
    await maydonYoz('a', 7, tabel([q(1, 8)]));
    api.davomatOl.mockResolvedValue({ ok: false, code: 'XATO' });
    expect(await maydonHammasiniYubor(7)).toMatchObject({ rad: 0, qoldi: 1 });
    api.davomatOl.mockResolvedValue({ ok: false, code: 'DOIRA_YOQ' });
    expect(await maydonHammasiniYubor(7)).toMatchObject({ rad: 1, qoldi: 0 });
  });
  it('umumiy telefon: boshqa odam kirsa uning nomidan yuborilmaydi', async () => {
    api.davomatYoz.mockResolvedValueOnce(UZILDI);
    await maydonYoz('a', 7, tabel([q(1, 8)])); api.davomatYoz.mockClear();
    expect(await maydonNavbati(9, 8)).toEqual([]);
    await maydonHammasiniYubor(9);
    expect(api.davomatYoz).not.toHaveBeenCalled();
    expect(await maydonNavbati(7, 8)).toHaveLength(1);
  });
});

describe('fakt navbati usta bilan umumiy: prorab faqat o‘zinikini yuboradi', () => {
  it('usta va boshqa prorab yozuvi tasdiqsiz faktga o‘tib ketmaydi', async () => {
    api.fakt.mockResolvedValue({ ok: true });
    const y = (id: string, payload: Record<string, unknown>) => prorabOmbori().qosh({ id, tur: 'fakt', kompaniyaId: 8, obyektId: 21, payload: { sana: K, qatorlar: [], ...payload }, yaratildi: 1, urinish: 0 });
    await y('usta', { izoh: null }); await y('boshqa', { izoh: '', aktorId: 9 }); await y('men', { izoh: '', aktorId: 7 }); await y('eski', { izoh: '' });
    expect((await prorabFaktiniYubor(7, true)).yuborildi).toBe(2);
    expect(api.fakt.mock.calls.map((c) => c[0].id).sort()).toEqual(['eski', 'men']);
    expect((await prorabOmbori().hammasi()).map((x) => x.id).sort()).toEqual(['boshqa', 'usta']);
  });
});
