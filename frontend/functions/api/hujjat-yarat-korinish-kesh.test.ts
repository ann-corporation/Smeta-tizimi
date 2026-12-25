/** Qulflangan Ф-2 ko'rinishi bir marta hisoblanadi: ikkinchi so'rov keshdan; akt versiyasi o'zgarsa qayta; qoralama keshlanmaydi. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NAKRUTKA_STANDART } from '../../src/lib/nakrutka-kaskad';
import { bosKiritma, f2Qatorlar, f2Qur, f2Yuk } from '../../src/lib/f2-tayyor';
import { AKT246_HAJM, AKT246_HOLAT, AKT246_ROWS } from '../../src/lib/f2-hujjat.fixture';
import type { F2Tafsilot } from '../../src/api/t2-narx';

const mocks = vi.hoisted(() => ({ reestr: vi.fn(), malumot: vi.fn(), sarf: vi.fn() }));
vi.mock('../../src/api/supabase', async (orig) => ({ ...(await orig<object>()), sbT2AktReestrOl: mocks.reestr, sbT2KompaniyalarOl: async () => ({ ok: true, qatorlar: [{ id: 17, nom: 'Sinov' }] }) }));
vi.mock('../../src/api/f2-oylik-paket', async (orig) => ({ ...(await orig<object>()), portfelObyektOl: mocks.malumot }));
vi.mock('../_shared/hujjat-sarf', async (orig) => ({ ...(await orig<object>()), serverSarfla: mocks.sarf }));

import { onRequestPost } from './hujjat-yarat';

const AKT = { id: 246, obyekt_id: 79, kompaniya_id: 17, obyekt: 'Sinov obyekti', tur: 'f2', raqam: '1', oy: '2026-10-01', holat: 'tasdiqlangan', versiya: 3, hujjat_jami: 100 };
const q = f2Qatorlar(f2Qur(AKT246_ROWS, AKT246_HOLAT), { ...bosKiritma(), hajm: AKT246_HAJM });
const rowMap = new Map(AKT246_ROWS.map((r) => [r.id, r]));
const tafsilot = f2Yuk(q, '1').map((p, i) => {
  const r = rowMap.get(p.qatorId)!;
  return { akt_id: 246, obyekt_id: 79, kompaniya_id: 17, tur: 'f2', oy: '2026-10-01', akt_holat: 'tasdiqlangan', raqam: '1', akt_kim: null, akt_sana: '2026-10-02', akt_qator_id: 1000 + i,
    qator_id: p.qatorId, kod: r.kod, nom: r.nom, birlik: r.birlik, kat: r.kat, qator_tur: r.tur, hajm: p.certifiedQuantity ?? 0, narx: p.certifiedUnitPrice ?? null, summa: p.certifiedAmount ?? null, izoh: null,
    certified_quantity: p.certifiedQuantity ?? null, certified_unit_price: p.certifiedUnitPrice ?? null, certified_amount: p.certifiedAmount ?? null } as F2Tafsilot;
});
const M = { smeta: AKT246_ROWS, tafsilot, kontekst: { imzo: {}, shartnoma: null, nakrutka: NAKRUTKA_STANDART, podval: null }, aktQatorlar: new Map(), podvallar: new Map() };

const so = () => ({ request: new Request('https://t2.test/api/hujjat-yarat', { method: 'POST', headers: { Cookie: 'sess=x', 'Content-Type': 'application/json' }, body: JSON.stringify({ amal: 'korinish', tur: 'f2', kompaniya_id: 17, obyekt_id: 79, akt_id: 246 }) }),
  env: { SUPABASE_URL: 'https://x', SUPABASE_KEY: 'k', SESSIYA_KALIT: 's' }, data: { roleAuthority: { foydalanuvchi_id: 9, rol: 'pto' } } });
const ombor = new Map<string, string>();
const kesh = { match: async (k: string) => (ombor.has(k) ? new Response(ombor.get(k)) : undefined), put: async (k: string, r: Response) => { ombor.set(k, await r.text()); } };

beforeEach(() => {
  Object.values(mocks).forEach((m) => m.mockReset());
  ombor.clear();
  mocks.malumot.mockResolvedValue(M);
  vi.stubGlobal('caches', { default: kesh });
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ok: true })));
});
afterEach(() => { vi.unstubAllGlobals(); });

const javob = async () => { const r = await onRequestPost(so() as never); expect(r.status).toBe(200); return await r.json() as { varaqlar: unknown[] }; };

describe('korinish — bir marta hisoblanadi', () => {
  it('qulflangan akt: ikkinchi so‘rov smeta daraxtini o‘qimaydi; javob bir xil', async () => {
    mocks.reestr.mockResolvedValue({ ok: true, qatorlar: [AKT] });
    const a = await javob(), b = await javob();
    expect(mocks.malumot).toHaveBeenCalledTimes(1);
    expect(b.varaqlar).toEqual(a.varaqlar);
    expect(mocks.sarf).not.toHaveBeenCalled();
  });

  it('versiya o‘zgarsa qayta hisoblanadi', async () => {
    mocks.reestr.mockResolvedValue({ ok: true, qatorlar: [AKT] });
    await javob();
    mocks.reestr.mockResolvedValue({ ok: true, qatorlar: [{ ...AKT, versiya: 4 }] });
    await javob();
    expect(mocks.malumot).toHaveBeenCalledTimes(2);
  });

  it('qoralama keshlanmaydi', async () => {
    mocks.reestr.mockResolvedValue({ ok: true, qatorlar: [{ ...AKT, holat: 'qoralama', lifecycle_status: 'draft' }] });
    await javob(); await javob();
    expect(mocks.malumot).toHaveBeenCalledTimes(2);
    expect(ombor.size).toBe(0);
  });

  it('kesh begona kompaniyaga berilmaydi: ruxsat keshdan oldin tekshiriladi', async () => {
    mocks.reestr.mockResolvedValue({ ok: true, qatorlar: [AKT] });
    await javob();
    mocks.reestr.mockResolvedValue({ ok: true, qatorlar: [{ ...AKT, kompaniya_id: 99 }] });
    expect((await onRequestPost(so() as never)).status).toBe(404);
  });
});
