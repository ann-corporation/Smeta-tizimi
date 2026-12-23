import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { f2Izi, katalogNarxlari, kirimlarga, kuzatuvKeshTozala, manbaQatorlari, materialmi, narxManbalari, narxKuzatuvlari, narxPaketYoz, nazoratIzi, nazoratKirimlari, obyektPaketlari, omborHuquqi, yopilganQatorlar } from './t2-taminot-nazorat';

const javob = (f: (body: Record<string, unknown>) => unknown) => {
  const chaqiruv: Record<string, unknown>[] = [];
  vi.stubGlobal('fetch', vi.fn(async (_u: unknown, i?: RequestInit) => { const b = JSON.parse(String(i?.body ?? '{}')); chaqiruv.push(b); return Response.json(f(b)); }));
  return chaqiruv;
};
beforeEach(kuzatuvKeshTozala);
afterEach(() => vi.unstubAllGlobals());
const Y = (id: number) => ({ harakat_id: id, narx: 1, narx_xom: null, nds_holati: 'nds_siz' as const, moslik: 'aniq' as const });

it('server faqat {ok:true} qaytarsa — bo\'sh ro\'yxat emas, xato', async () => {
  javob(() => ({ ok: true }));
  for (const r of [await nazoratIzi(1), await nazoratKirimlari(1), await narxKuzatuvlari(1), await f2Izi(1), await yopilganQatorlar(1), await manbaQatorlari(1, 7)]) expect(r).toMatchObject({ ok: false, code: 'SERVER_JAVOB' });
  expect((await narxManbalari(1)).ok).toBe(false);
  expect(await obyektPaketlari(1, [5])).toEqual([]); expect(await katalogNarxlari(1)).toEqual([]);
  expect(await omborHuquqi(1)).toEqual({ yozaOladi: true, lugat: [] });
  expect(await narxPaketYoz(1, { kelib: 'keyin' }, [Y(1)])).toMatchObject({ ok: false, code: 'SERVER_JAVOB', qisman: 0 });
});
it('kuzatuvlar: narx.read yo\'q — sahifa ishlaydi; iz o\'zgarmasa qatorlar qayta o\'qilmaydi; storno kirim narxi chiqadi', async () => {
  let kod: string | null = 'PERMISSION_DENIED', oxirgi = 2;
  const ch = javob((b) => {
    if (b.jadval === 't2_sklad_harakat') return { ok: true, qatorlar: [{ id: 50, c11_storno_of_id: 8 }], jamiServerda: 1 };
    if (kod) return { ok: false, code: kod };
    if (b.ustunlar === 'id') return { ok: true, qatorlar: [{ id: oxirgi }], jamiServerda: oxirgi };
    return { ok: true, qatorlar: [1, 2].map((i) => ({ id: i, manba_tur: 'prixod', manba_id: i + 6, narx: 5, nds_holati: 'nomalum', ishonch: 'taxminiy', sana: '2026-01-01', nom_key: 'qum', birlik_key: 'm3', manba_snapshot: null })), jamiServerda: 2, toliq: true };
  });
  expect(await narxKuzatuvlari(1)).toEqual({ ok: true, d: { iz: 'ruxsatsiz', ruxsat: false, qatorlar: [] } });
  kod = 'TIMEOUT'; expect((await narxKuzatuvlari(1)).ok).toBe(false); kod = null;
  const r = await narxKuzatuvlari(1); expect(r.ok && r.d.qatorlar.map((x) => [x.harakatId, x.nds])).toEqual([[7, 'nomalum']]);
  const n = ch.length; await narxKuzatuvlari(1); expect(ch.length).toBe(n + 2); // faqat iz
  oxirgi = 3; await narxKuzatuvlari(1); expect(ch.length).toBeGreaterThan(n + 4);
});
it('kirimlar: narx bu yerda yo\'q (kuzatuvdan keladi), storno va ichki berish chiqadi', () => {
  const q = (id: number, o: object = {}) => ({ id, sana: '2026-05-01', operatsiya: 'prixod', nomi: ' Sement ', birligi: 'tn', obyomi: '10', postavshik: ' ', narx: 5, manba: 'm', ...o });
  const r = kirimlarga([q(1), q(4), q(5, { manba: 'c11_warehouse_storno_v1', c11_storno_of_id: 4, operatsiya: 'rasxod' }), q(6, { manba: 'c11_berdim_obyekt_v1' })]);
  expect(r).toEqual([expect.objectContaining({ id: 1, narx: null, nomi: 'Sement', miqdor: 10, taminotchi: null, obyektId: null })]);
});
it('paket: 100 tadan; bir xil mazmun — bir xil operation_id; migratsiya yo\'q bo\'lsa aniq xabar', async () => {
  const ch = javob((b) => ({ ok: true, yozildi: (b.qatorlar as unknown[]).length, hujjat: 0, takror: 0, otkazildi: [] })), xs = Array.from({ length: 101 }, (_, i) => Y(i + 1));
  expect(await narxPaketYoz(1, { kelib: 'keyin', hujjat_raqam: 'SF-1' }, xs)).toEqual({ ok: true, d: { yozildi: 101, hujjat: 0, otkazildi: [] } });
  await narxPaketYoz(1, { kelib: 'keyin', hujjat_raqam: 'SF-1' }, xs);
  const id = ch.map((x) => x.operation_id); expect(id[0]).toMatch(/^[0-9a-f-]{36}$/); expect(id[0]).toBe(id[2]); expect(id[0]).not.toBe(id[1]);
  expect(ch[0]).toMatchObject({ amal: 'narx_paket', manba: { kelib: 'keyin', hujjat_raqam: 'SF-1' } });
  javob(() => ({ ok: false, code: 'MIGRATSIYA_YOQ' })); expect(await narxPaketYoz(1, { kelib: 'keyin' }, [Y(1)])).toMatchObject({ ok: false, xato: 'Narx kiritish serverda hali yoqilmagan.' });
});
it('yopilgan F-2: faqat material, aktdagi hajm va narx; ish haqi va mashina kirmaydi', async () => {
  javob((b) => ({ ok: true, toliq: true, ...(b.jadval === 't2_akt' ? { qatorlar: [{ id: 3, obyekt_id: 5, raqam: '7', oy: '2026-03-01', sana: null }], jamiServerda: 1 }
    : b.jadval === 't2_akt_qator' ? { qatorlar: [{ id: 1, akt_id: 3, qator_id: 11, hajm: 9, certified_quantity: 10, narx: 1, certified_unit_price: 100 }, { id: 2, akt_id: 3, qator_id: 12, hajm: 1, certified_quantity: null, narx: 5, certified_unit_price: null }], jamiServerda: 2 }
    : { qatorlar: [{ id: 11, tur: 'mat', kat: null, nom: 'Sement', birlik: 'tn' }, { id: 12, tur: 'rs', kat: 'ЗП', nom: 'Ish haqi', birlik: 'chel-ch' }], jamiServerda: 2 }) }));
  expect(await yopilganQatorlar(1)).toEqual({ ok: true, d: [{ ref: 11, nomi: 'Sement', birligi: 'tn', hajm: 10, narx: 100, gacha: '2026-03-31', obyektId: 5, akt: '7' }] });
  expect([materialmi({ tur: 'ob' }), materialmi({ tur: 'bl' }), materialmi({ tur: 'rs', kat: 'МАТ' })]).toEqual([true, false, true]);
});
it('saqlangan manba qatori: narxsizi va birliksizi chiqadi; sana faqat izohda aniq bo\'lsa, ta\'minotchi faqat o\'z shaklimizdan', async () => {
  const Q = (id: number, izoh: string | null, o = {}) => ({ id, kod: null, nom: 'Sement', birlik: 'tn', narx: '100.5', izoh, ...o });
  javob(() => ({ ok: true, toliq: true, jamiServerda: 5, qatorlar: [Q(1, '2026-03-05 | Alfa'), Q(2, 'miqdor 5; oxirgi 2026-04-01; Beta'), Q(3, null), Q(4, null, { narx: null }), Q(5, null, { birlik: null })] }));
  const r = await manbaQatorlari(1, 7);
  expect(r.ok && r.d.map((x) => [x.qator, x.narx, x.sana, x.taminotchi])).toEqual([[1, 100.5, '2026-03-05', 'Alfa'], [2, 100.5, '2026-04-01', null], [3, 100.5, null, null]]);
});
