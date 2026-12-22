import { beforeEach, describe, expect, it, vi } from 'vitest';

const sbOqi = vi.hoisted(() => vi.fn());
vi.mock('./supabase', () => ({ sbOqi }));

import { texnikaMalumotOl } from './t2-texnika-hujjat';

const javob = (jadval: string) => {
  if (jadval === 't2_tr_mashina') return { ok: true, qatorlar: [{ id: 1, nomi: 'Самосвал', davlat_raqami: '01A', turi: 'samosval', yoqilgi_turi: 'dizel', norma_100km: '30', norma_motosoat: null, haydovchi_id: 5 }, { id: 'x', nomi: 'yaroqsiz' }] };
  if (jadval === 't2_tr_haydovchi') return { ok: true, qatorlar: [{ id: 5, ism: 'Иванов', telefon: null }] };
  if (jadval === 't2_tr_reys') return { ok: true, qatorlar: [{ id: 11, mashina_id: 1, sana: '2026-12-20T00:00:00', holat: 'yopildi', km_boshi: '1000', km_oxiri: 1100, yoqilgi_sarfi_l: null }] };
  return { ok: true, qatorlar: [{ reys_id: 11, tartib: 1, nom: 'Объект', obyekt_id: 7 }] };
};

describe('texnikaMalumotOl', () => {
  beforeEach(() => { sbOqi.mockReset(); });

  it('faqat miqdor ustunlari so‘raladi (narx/xarajat yo‘q), kompaniya va davr filtri bilan; qiymatlar normallashadi', async () => {
    sbOqi.mockImplementation(async (s: { jadval: string }) => javob(s.jadval));
    const r = await texnikaMalumotOl(17, '2026-12-01', '2026-12-31');
    expect(r.ok).toBe(true);
    const so = sbOqi.mock.calls.map((c) => c[0] as { jadval: string; filtr: string; ustunlar: string });
    for (const s of so) { expect(s.ustunlar).not.toMatch(/narx|yol_haqi|tannarx|xarajat|summa/); expect(s.filtr).toContain('kompaniya_id=eq.17'); }
    expect(so.find((s) => s.jadval === 't2_tr_reys')!.filtr).toBe('kompaniya_id=eq.17&sana=gte.2026-12-01&sana=lte.2026-12-31');
    if (!r.ok) return;
    expect(r.mashinalar).toEqual([expect.objectContaining({ id: 1, norma_100km: 30, norma_motosoat: null, haydovchi_id: 5 })]); // yaroqsiz qator tashlandi
    expect(r.reyslar[0]).toMatchObject({ id: 11, sana: '2026-12-20', km_boshi: 1000, km_oxiri: 1100, yoqilgi_sarfi_l: null });
    expect(r.bekatlar).toHaveLength(1);
  });

  it('server {ok:true} (ro‘yxatsiz) qaytarsa — sahifani yiqitmaydi, oddiy xato', async () => {
    sbOqi.mockResolvedValue({ ok: true });
    const r = await texnikaMalumotOl(17, '2026-12-01', '2026-12-31');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/noto‘g‘ri/);
  });

  it('bekat javobi ro‘yxatsiz bo‘lsa ham xato', async () => {
    sbOqi.mockImplementation(async (s: { jadval: string }) => (s.jadval === 't2_tr_bekat' ? { ok: true } : javob(s.jadval)));
    expect((await texnikaMalumotOl(17, '2026-12-01', '2026-12-31')).ok).toBe(false);
  });

  it('server «to‘liq emas» desa — hisob qilinmaydi', async () => {
    sbOqi.mockImplementation(async (s: { jadval: string }) => ({ ...javob(s.jadval), toliq: s.jadval === 't2_tr_reys' ? false : true }));
    const r = await texnikaMalumotOl(17, '2026-12-01', '2026-12-31');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/to‘liq/);
  });

  it('server xatosi va noto‘g‘ri davr xato sifatida qaytadi', async () => {
    sbOqi.mockResolvedValue({ ok: false, error: 'ruxsat yo‘q' });
    expect(await texnikaMalumotOl(17, '2026-12-01', '2026-12-31')).toEqual({ ok: false, error: 'ruxsat yo‘q' });
    expect((await texnikaMalumotOl(17, '2026-12-31', '2026-12-01')).ok).toBe(false);
  });

  it('reyslar bo‘sh bo‘lsa bekat so‘rovi yuborilmaydi', async () => {
    sbOqi.mockImplementation(async (s: { jadval: string }) => (s.jadval === 't2_tr_reys' ? { ok: true, qatorlar: [] } : javob(s.jadval)));
    const r = await texnikaMalumotOl(17, '2026-12-01', '2026-12-31');
    expect(r.ok).toBe(true);
    expect(sbOqi.mock.calls.some((c) => c[0].jadval === 't2_tr_bekat')).toBe(false);
  });
});
