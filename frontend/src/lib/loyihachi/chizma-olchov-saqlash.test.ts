import { beforeEach, describe, expect, it, vi } from 'vitest';

const bazа = new Map<string, unknown>();
vi.mock('idb-keyval', () => ({
  get: async (k: string) => bazа.get(k),
  set: async (k: string, v: unknown) => { bazа.set(k, v); },
  update: async (k: string, f: (v: unknown) => unknown) => { bazа.set(k, f(bazа.get(k))); },
}));

import { emptyDoc } from '../smeta-studio/model';
import { readLibraryDraft, writeLibraryDraft } from '../smeta-studio/draft-library';
import { bosholchovTolami, type OlchovTolami } from './chizma-olchov';
import { obyektQoralamalari, olchovSaqla, olchovYukla, serverHujjati, smetagaYubor } from './chizma-olchov-saqlash';

const K = 5, OBYEKT = 77;
const m = { mmPt: 1000 / 72, manba: 'ikki_nuqta' as const, izoh: '' };
const tolam = (revizya: number): OlchovTolami => ({
  ...bosholchovTolami({ toplamId: 3, revizyaId: 30 + revizya, revizya }, '2026-12-22T00:00:00.000Z'), masshtablar: { 1: m },
  olchovlar: [
    { id: 'u1', tur: 'uzunlik', nom: 'Devor', birlik: 'm', sahifa: 1, nuqtalar: [{ x: 0, y: 0 }, { x: 72 * 8, y: 0 }] },
    { id: 'y1', tur: 'yuza', nom: 'Pol', birlik: 'm2', sahifa: 1, nuqtalar: [{ x: 0, y: 0 }, { x: 144, y: 0 }, { x: 144, y: 144 }, { x: 0, y: 144 }] },
  ],
});
async function qoralama(id: string, objectId = OBYEKT) {
  const d = emptyDoc(id); d.context = { ...d.context, companyId: K, objectId, title: 'Smeta ' + id };
  await writeLibraryDraft(K, d, 1, 0);
}
const javob = (body: unknown, status = 200) => ({ ok: status < 400, status, text: async () => JSON.stringify(body) });

beforeEach(() => { bazа.clear(); vi.stubGlobal('fetch', vi.fn(async () => javob({ ok: false, error: 'Amal ochiq emas' }, 400))); });

describe('smetaga yuborish', () => {
  it('manbali nomli hajm qo‘shiladi; qayta yuborilsa takrorlanmaydi', async () => {
    await qoralama('d1');
    expect((await obyektQoralamalari(K, OBYEKT)).map(x => x.draftId)).toEqual(['d1']);
    const p = { kompaniyaId: K, obyektId: OBYEKT, draftId: 'd1', tolam: tolam(2), tanlangan: new Set(['u1', 'y1']), joriyRevizya: 2, chizma: { marka: 'КЖ', varaq: '12' } };
    const r = await smetagaYubor(p);
    expect(r).toMatchObject({ qoshildi: 2, xato: null });
    const x = (await readLibraryDraft(K, 'd1'))!;
    expect(x.doc.volumes).toEqual([
      { name: 'Devor', formula: '8', source: { sxema: 'chizma-olchov-v1', toplamId: 3, revizyaId: 32, revizya: 2, sahifa: 1, olchovId: 'u1', marka: 'КЖ', varaq: '12' } },
      { name: 'Pol', formula: '4', source: { sxema: 'chizma-olchov-v1', toplamId: 3, revizyaId: 32, revizya: 2, sahifa: 1, olchovId: 'y1', marka: 'КЖ', varaq: '12' } },
    ]);
    const yana = await smetagaYubor(p);
    expect(yana).toMatchObject({ qoshildi: 0, allaqachon: ['u1', 'y1'] });
    expect((await readLibraryDraft(K, 'd1'))!.doc.volumes).toHaveLength(2);
  });
  it('eski revizya, boshqa obyekt va noma’lum qoralama — hech narsa yozilmaydi', async () => {
    await qoralama('d1'); await qoralama('d2', 999);
    const eski = await smetagaYubor({ kompaniyaId: K, obyektId: OBYEKT, draftId: 'd1', tolam: tolam(1), tanlangan: new Set(['u1']), joriyRevizya: 2 });
    expect(eski.qoshildi).toBe(0); expect(eski.otkazildi[0].sabab).toBe('eski_reviziya');
    expect((await readLibraryDraft(K, 'd1'))!.doc.volumes).toBeUndefined();
    expect((await smetagaYubor({ kompaniyaId: K, obyektId: OBYEKT, draftId: 'd2', tolam: tolam(2), tanlangan: new Set(['u1']), joriyRevizya: 2 })).xato).toBe('OBYEKT_BOSHQA');
    expect((await smetagaYubor({ kompaniyaId: K, obyektId: OBYEKT, draftId: 'yoq', tolam: tolam(2), tanlangan: new Set(['u1']), joriyRevizya: 2 })).xato).toBe('QORALAMA_YOQ');
    expect((await obyektQoralamalari(K, OBYEKT)).map(x => x.draftId)).toEqual(['d1']);
  });
  it('mavjud nom bilan to‘qnashganda nom o‘zgaradi, eski hajm saqlanadi', async () => {
    const d = emptyDoc('d3'); d.context = { ...d.context, companyId: K, objectId: OBYEKT }; d.volumes = [{ name: 'Devor', formula: '3' }];
    await writeLibraryDraft(K, d, 1, 0);
    const r = await smetagaYubor({ kompaniyaId: K, obyektId: OBYEKT, draftId: 'd3', tolam: tolam(2), tanlangan: new Set(['u1']), joriyRevizya: 2 });
    expect(r.qoshildi).toBe(1);
    expect((await readLibraryDraft(K, 'd3'))!.doc.volumes!.map(v => v.name)).toEqual(['Devor', 'Devor_2']);
  });
  it('100 ta chegarasi: xato qaytadi, qoralama o‘zgarmaydi', async () => {
    const d = emptyDoc('d4'); d.context = { ...d.context, companyId: K, objectId: OBYEKT };
    d.volumes = Array.from({ length: 100 }, (_, i) => ({ name: `V${i}`, formula: '1' }));
    await writeLibraryDraft(K, d, 1, 0);
    const r = await smetagaYubor({ kompaniyaId: K, obyektId: OBYEKT, draftId: 'd4', tolam: tolam(2), tanlangan: new Set(['u1']), joriyRevizya: 2 });
    expect(r.xato).toBeTruthy(); expect(r.qoshildi).toBe(0);
    expect((await readLibraryDraft(K, 'd4'))!.doc.volumes).toHaveLength(100);
  });
});

describe('saqlash', () => {
  it('server yo‘q: brauzer qoralamasida saqlanadi va qayta o‘qiladi', async () => {
    expect(await olchovSaqla(K, tolam(2))).toBe('brauzer');
    const r = await olchovYukla(K, 32);
    expect(r.holat).toBe('brauzer'); expect(r.tolam?.olchovlar).toHaveLength(2);
    expect((await olchovYukla(K, 999)).tolam).toBeNull();
  });
  it('server faqat { ok: true } qaytarsa ham sahifa yiqilmaydi (hujjatsiz javob)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => javob({ ok: true })));
    expect(serverHujjati({ ok: true })).toBeNull();
    expect(serverHujjati({ ok: true, hujjat: 'x' })).toBeNull();
    expect(serverHujjati({ ok: true, hujjat: { sxema: 'chizma-olchov-v1' } })).toBeNull();
    expect((await olchovYukla(K, 32)).tolam).toBeNull();
    expect(await olchovSaqla(K, tolam(2))).toBe('server');
  });
  it('server yangi hujjat bersa — o‘shani oladi; versiya ziddiyati bildiriladi', async () => {
    const s = { ...tolam(2), yangilandi: '2099-01-01T00:00:00.000Z', olchovlar: [] };
    vi.stubGlobal('fetch', vi.fn(async () => javob({ ok: true, hujjat: s, versiya: 4 })));
    const r = await olchovYukla(K, 32);
    expect(r).toMatchObject({ holat: 'server' }); expect(r.tolam?.olchovlar).toEqual([]);
    vi.stubGlobal('fetch', vi.fn(async () => javob({ ok: false, code: 'VERSIYA', error: 'x' }, 409)));
    expect(await olchovSaqla(K, tolam(2))).toBe('ziddiyat');
  });
});
