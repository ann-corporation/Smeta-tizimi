/** Qulflangan Ф-2 ni ekranda bepul ko'rish: `korinish` amali token yechmaydi, Diskka yozmaydi, fayl bermaydi; ruxsati yuklab olish bilan bir xil. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NAKRUTKA_STANDART } from '../../src/lib/nakrutka-kaskad';
import { bosKiritma, f2Qatorlar, f2Qur, f2Yuk } from '../../src/lib/f2-tayyor';
import { AKT246_HAJM, AKT246_HOLAT, AKT246_ROWS } from '../../src/lib/f2-hujjat.fixture';
import type { F2Tafsilot } from '../../src/api/t2-narx';
import { requestPermission } from '../_shared/permission-policy';

const AKT = { id: 246, obyekt_id: 79, kompaniya_id: 17, obyekt: 'Sinov obyekti', tur: 'f2', raqam: '1', oy: '2026-10-01', holat: 'tasdiqlangan', hujjat_jami: 100 };
const mocks = vi.hoisted(() => ({ reestr: vi.fn(), malumot: vi.fn(), sarf: vi.fn() }));
vi.mock('../../src/api/supabase', async (orig) => ({ ...(await orig<object>()), sbT2AktReestrOl: mocks.reestr, sbT2KompaniyalarOl: async () => ({ ok: true, qatorlar: [{ id: 17, nom: 'Sinov' }] }) }));
vi.mock('../../src/api/f2-oylik-paket', async (orig) => ({ ...(await orig<object>()), portfelObyektOl: mocks.malumot }));
vi.mock('../_shared/hujjat-sarf', async (orig) => ({ ...(await orig<object>()), serverSarfla: mocks.sarf }));

import { onRequestPost } from './hujjat-yarat';

const b = f2Qur(AKT246_ROWS, AKT246_HOLAT);
const q = f2Qatorlar(b, { ...bosKiritma(), hajm: AKT246_HAJM });
const rowMap = new Map(AKT246_ROWS.map((r) => [r.id, r]));
const tafsilot = f2Yuk(q, '1').map((p, i) => {
  const r = rowMap.get(p.qatorId)!;
  return { akt_id: 246, obyekt_id: 79, kompaniya_id: 17, tur: 'f2', oy: '2026-10-01', akt_holat: 'tasdiqlangan', raqam: '1', akt_kim: null, akt_sana: '2026-10-02', akt_qator_id: 1000 + i,
    qator_id: p.qatorId, kod: r.kod, nom: r.nom, birlik: r.birlik, kat: r.kat, qator_tur: r.tur, hajm: p.certifiedQuantity ?? 0, narx: p.certifiedUnitPrice ?? null, summa: p.certifiedAmount ?? null, izoh: null,
    certified_quantity: p.certifiedQuantity ?? null, certified_unit_price: p.certifiedUnitPrice ?? null, certified_amount: p.certifiedAmount ?? null } as F2Tafsilot;
});
const M = { smeta: AKT246_ROWS, tafsilot, kontekst: { imzo: {}, shartnoma: null, nakrutka: NAKRUTKA_STANDART, podval: null }, aktQatorlar: new Map(), podvallar: new Map() };

const so = (body: unknown) => ({ request: new Request('https://t2.test/api/hujjat-yarat', { method: 'POST', headers: { Cookie: 'sess=x', 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  env: { SUPABASE_URL: 'https://x', SUPABASE_KEY: 'k', SESSIYA_KALIT: 's' }, data: { roleAuthority: { foydalanuvchi_id: 9, rol: 'pto' } } });
const KORISH = { amal: 'korinish', tur: 'f2', kompaniya_id: 17, obyekt_id: 79, akt_id: 246 };

beforeEach(() => {
  Object.values(mocks).forEach((m) => m.mockReset());
  mocks.reestr.mockResolvedValue({ ok: true, qatorlar: [AKT] });
  mocks.malumot.mockResolvedValue(M);
  mocks.sarf.mockResolvedValue({ ok: true, sarflandi: 12, bepulTakror: false, operationId: 'op-1' });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('/api/hujjat-yarat — korinish (bepul ekran ko‘rinishi)', () => {
  it('tasdiqlangan akt: ko‘rinish modeli keladi; sarf yo‘q, Disk yozuvi yo‘q, fayl baytlari yo‘q', async () => {
    const chaqiruv: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (u: string) => { chaqiruv.push(String(u)); return Response.json({ ok: true }); }));
    const ctx = so(KORISH);
    const put = vi.fn();
    (ctx.env as Record<string, unknown>).R2_CANONICAL = { put, get: vi.fn(), head: vi.fn(), delete: vi.fn() };
    const r = await onRequestPost(ctx as never);
    expect(r.status).toBe(200);
    expect(r.headers.get('Content-Type')).toContain('application/json');
    expect(r.headers.get('Content-Disposition')).toBeNull();
    const j = await r.json() as Record<string, unknown>;
    expect((j.varaqlar as unknown[]).length).toBeGreaterThan(0);
    expect(j).not.toHaveProperty('bytes');
    expect(mocks.sarf).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
    expect(chaqiruv.filter((u) => /t2_disk|t2_document_canonical|sarf/.test(u))).toEqual([]);
  });

  it('ruxsat ko‘rish va yuklab olishda bir xil (document.read); begona kompaniya aktiga ikkalasi bir xil rad', async () => {
    const ruxsat = (amal: string) => requestPermission('hujjat-yarat', 'POST', { ...KORISH, amal }, new URLSearchParams());
    expect(ruxsat('korinish')).toBe('document.read');
    expect(ruxsat('korinish')).toBe(ruxsat('yarat'));
    for (const amal of ['korinish', 'yarat']) {
      const r = await onRequestPost(so({ ...KORISH, amal, format: 'xlsx', kompaniya_id: 18 }) as never);
      expect([r.status, (await r.json() as { code: string }).code]).toEqual([404, 'AKT_TOPILMADI']);
    }
    expect(mocks.sarf).not.toHaveBeenCalled();
  });

  it('yuklab olish avvalgidek token yechadi', async () => {
    const r = await onRequestPost(so({ ...KORISH, amal: 'yarat', format: 'xlsx' }) as never);
    expect(r.status).toBe(200);
    expect(mocks.sarf).toHaveBeenCalledTimes(1);
  });
});
