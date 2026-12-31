// @vitest-environment node
// Ilovalar so'rovi (05.12): royxat HUJJAT_TURLARI reestridan; tur_nom/narx_token/bepul/korinish maydonlari; korinish - token yechmaydi; matn parametrlar.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HUJJAT_TURLARI, HUJJAT_KALITLARI } from '../../src/lib/hujjat-dvigatel/reestr';

const mocks = vi.hoisted(() => ({ reestr: vi.fn(), svod: vi.fn(), sarf: vi.fn(), jadval: vi.fn(), tayyorNarxi: vi.fn(), obyekt: vi.fn(), dizayn: vi.fn() }));
vi.mock('../../src/api/supabase', async (orig) => ({ ...(await orig<object>()), sbT2AktReestrOl: mocks.reestr }));
vi.mock('../../src/api/t2-nakopitelniy', async (orig) => ({ ...(await orig<object>()), shartnomaSvodOl: mocks.svod }));
vi.mock('../../src/api/f2-hujjat-kontekst', async (orig) => ({ ...(await orig<object>()), hujjatDizayniniYukla: mocks.dizayn }));
vi.mock('../_shared/hujjat-sarf', async (orig) => ({ ...(await orig<object>()), serverSarfla: mocks.sarf }));
vi.mock('../_shared/hujjat-boshqa', async (orig) => ({ ...(await orig<object>()), obyektHujjati: mocks.obyekt }));
vi.mock('../_shared/hujjat-narx', async (orig) => ({ ...(await orig<object>()), narxJadvali: mocks.jadval, tayyorNarxi: mocks.tayyorNarxi }));

import { onRequestPost, SERVER_YASAYDI, parametrNormal, turlarRoyxati } from './hujjat-yarat';

const AKT = { id: 246, obyekt_id: 79, kompaniya_id: 17, tur: 'f2', raqam: '1', oy: '2026-10-01', holat: 'tasdiqlangan', hujjat_jami: 100 };
const so = (body: unknown) => ({ request: new Request('https://t2.test/api/hujjat-yarat', { method: 'POST', headers: { Cookie: 'sess=x', 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  env: { SUPABASE_URL: 'https://x', SUPABASE_KEY: 'k', SESSIYA_KALIT: 's' }, data: { roleAuthority: { foydalanuvchi_id: 9, rol: 'pto' } } }) as never;
const JADVAL = { narxlar: [{ amal: 'hujjat', nom: 'Hujjat', tur: 'yacheyka', birlik: 100, asos_som: 1000, birlik_som: 100, min_som: 0, max_som: null, foyda_foiz: 0, izoh: null, faol: true },
  { amal: 'f2_hujjat', nom: 'F2', tur: 'yacheyka', birlik: 100, asos_som: 2000, birlik_som: 100, min_som: 0, max_som: null, foyda_foiz: 0, izoh: null, faol: true }],
  sozlama: { token_som: 100, foyda_foiz: 0, royxat_bonus_token: 0, usd_kurs: 0, tolov_rekvizit: null } };

beforeEach(() => {
  Object.values(mocks).forEach((m) => m.mockReset());
  mocks.reestr.mockResolvedValue({ ok: true, qatorlar: [AKT] });
  mocks.svod.mockResolvedValue({ ok: true, natija: { shartnomalar: [] } });
  mocks.jadval.mockResolvedValue(JADVAL);
  mocks.dizayn.mockResolvedValue(undefined);
});

describe('GUARD: royxat va reestr bir xil', () => {
  it('turlar = HUJJAT_TURLARI (har kalit, tartib bilan); server yasaydiganlar reestrda "ishlaydi"', () => {
    const t = turlarRoyxati(() => 1);
    expect(t.map((x) => x.tur)).toEqual(HUJJAT_KALITLARI);
    for (const k of SERVER_YASAYDI) {
      expect(HUJJAT_KALITLARI, k).toContain(k);
      expect((HUJJAT_TURLARI as Record<string, { holat: string }>)[k].holat, k).toBe('ishlaydi');
    }
    for (const x of t) {
      expect(x.tur_nom, x.tur).toBe((HUJJAT_TURLARI as Record<string, { nomRu: string }>)[x.tur].nomRu);
      expect(x.yasash).toBe((SERVER_YASAYDI as readonly string[]).includes(x.tur));
      expect(x.narx_token === null).toBe(!x.yasash);
    }
  });
});

describe('royxat', () => {
  it('har hujjatda tur_nom, narx_token (boshlang\'ich, son), narx_aniq:false, bepul:null, korinish:true; turlar reestrdan', async () => {
    const r = await onRequestPost(so({ amal: 'royxat', kompaniya_id: '17', obyekt_id: '79' }));
    const j = await r.json() as { ok: boolean; hujjatlar: Array<Record<string, unknown>>; turlar: Array<Record<string, unknown>> };
    expect(j.ok).toBe(true);
    const f2 = j.hujjatlar.find((h) => h.tur === 'f2')!;
    expect(f2).toMatchObject({ tur_nom: 'Форма № 02', narx_token: 20, narx_aniq: false, bepul: null, korinish: true });
    expect(j.hujjatlar.find((h) => h.tur === 'm29')).toMatchObject({ narx_token: 10, korinish: true });
    expect(j.turlar.map((t) => t.tur)).toEqual(HUJJAT_KALITLARI);
    expect(j.turlar.find((t) => t.tur === 'aosr')).toMatchObject({ yasash: false, korinish: false, narx_token: null });
  });
  it('F-2 ni ko\'rishga ruxsati yo\'q odamga 403 (qayta urinish emas); manba ishlamasa - 502', async () => {
    for (const [code, status] of [['PERMISSION_DENIED', 403], ['TENANT_FORBIDDEN', 403], ['UPSTREAM', 502], [undefined, 502]] as const) {
      mocks.reestr.mockResolvedValue({ ok: false, code, error: 'x' });
      for (const b of [{ amal: 'royxat' }, { amal: 'korinish', tur: 'f2', akt_id: 246 }, { amal: 'yarat', tur: 'f2', akt_id: 246, format: 'xlsx' }]) expect((await onRequestPost(so({ ...b, kompaniya_id: 17, obyekt_id: 79 }))).status, `${b.amal} ${code}`).toBe(status);
    }
    mocks.reestr.mockResolvedValue({ ok: true, qatorlar: [AKT] }); mocks.svod.mockResolvedValue({ ok: false, code: 'PERMISSION_DENIED', error: 'x' });
    expect((await onRequestPost(so({ amal: 'yarat', tur: 'forma3', shartnoma_id: 1, f3_id: 2, format: 'xlsx', kompaniya_id: 17, obyekt_id: 79 }))).status).toBe(403);
  });
  it('narx jadvali o\'qilmasa - narx_token null (0 emas)', async () => {
    mocks.jadval.mockResolvedValue(null);
    const j = await (await onRequestPost(so({ amal: 'royxat', kompaniya_id: 17, obyekt_id: 79 }))).json() as { hujjatlar: Array<{ narx_token: unknown }> };
    expect(j.hujjatlar.every((h) => h.narx_token === null)).toBe(true);
  });
});

describe('korinish - token yechmaydi', () => {
  it('M-29: varaqlar + aniq narx + bepul; serverSarfla chaqirilmaydi; oy matn parametri parametrlar ichida', async () => {
    const { xlsxYoz } = await import('../_shared/xlsx-test-yordam');
    mocks.obyekt.mockResolvedValue({ turi: 'm29', faylNomi: 'M-29.xlsx', bytes: xlsxYoz(), davr: '2026-10', xesh: 'h', arxivla: true, manba: null });
    mocks.tayyorNarxi.mockResolvedValue({ yacheyka: 5, narx_token: 0, narx_aniq: true, bepul: true });
    const r = await onRequestPost(so({ amal: 'korinish', tur: 'm29', kompaniya_id: 17, obyekt_id: 79, parametrlar: { oy: '2026-10' } }));
    const j = await r.json() as Record<string, unknown>;
    expect(r.status).toBe(200);
    expect(j).toMatchObject({ ok: true, tur: 'm29', tur_nom: 'М-29', fayl_nomi: 'M-29.xlsx', narx_token: 0, bepul: true, narx_aniq: true });
    expect(Array.isArray(j.varaqlar)).toBe(true);
    expect(mocks.sarf).not.toHaveBeenCalled();
    expect(mocks.obyekt).toHaveBeenCalledWith('m29', 17, 79, 202610, expect.any(Number));
  });
  it('f2 akt_id siz - 400', async () => {
    const r = await onRequestPost(so({ amal: 'korinish', tur: 'f2', kompaniya_id: 17, obyekt_id: 79 }));
    expect(r.status).toBe(400);
    expect(mocks.sarf).not.toHaveBeenCalled();
  });
});

describe('parametrNormal', () => {
  it('parametrlar yoyiladi, tepa ustun; oy -> oy_son; disk_afzal matn', () => {
    expect(parametrNormal({ tur: 'f2', parametrlar: { akt_id: '246', tur: 'x' }, disk_afzal: 'true' })).toEqual({ tur: 'f2', akt_id: '246', disk_afzal: 1 });
    expect(parametrNormal({ oy: '2026-03-01' }).oy_son).toBe(202603);
    expect(parametrNormal({ oy: 'mart' }).oy_son).toBeUndefined();
  });
});
