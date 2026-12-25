import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const m = vi.hoisted(() => ({ chaqir: vi.fn(), sozlama: vi.fn(), yoz: vi.fn(), yuk: vi.fn(), toast: vi.fn() }));
vi.mock('../../api/t2-yuk-birjasi', async (orig) => ({ ...(await orig<typeof import('../../api/t2-yuk-birjasi')>()), ybSozlama: m.sozlama, ybYoz: m.yoz, ybYuk: m.yuk }));
vi.mock('../../api/t2-yuk-tashish', async (orig) => ({ ...(await orig<typeof import('../../api/t2-yuk-tashish')>()), ytChaqir: m.chaqir }));
vi.mock('../../components/logistika/JoyTanlash', () => ({ JoyTanlash: () => <div /> }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));

import { YukTahrir } from './YukTahrir';
import { YukTafsilot } from './YukTafsilot';
import { sanaKun, sanaVaqt } from './yuk-ui';

// Raqamlar o'ylab topilgan.
const HISOB = { narx: 950000, sabab: null, sinf: 'sochma', sinf_manba: 'nom', km: 190, taxminiy: false, tolanadigan_t: 10, tonna_sabab: 'ogirlik', stavka_tkm: 500, hisob: 950000, yol_narxi: 950000, qoida: 'hisob', qoshimcha: [], mumkin: [], tarif: { versiya: 1, manba: 'kompaniya' } };
const QORALAMA = {
  id: 20, kompaniya_id: 8, nom: 'Qum', yuk_turi: 'sochma', a_nom: 'Karyer', a_lat: 40.1, a_lng: 65.4, a_obyekt_id: null, b_nom: 'Obyekt', b_lat: 41.2, b_lng: 66.4, b_obyekt_id: 5,
  masofa_km: 190, tonna: 10, hajm_m3: 7, sana_dan: '2026-12-26', sana_gacha: null, tolov_shakli: 'otkazma', escrow: false, narx_taklif_qqs_siz: null, narx_tavsiya_qqs_siz: null,
  narx_hisob: null, qqs_foiz: 12, izoh: null, holat: 'qoralama', tanlangan_taklif_id: null, versiya: 3, elon_vaqt: null, yopildi_vaqt: null,
} as const;
const hisobJavobi = (natija: unknown) => m.chaqir.mockImplementation(async () => natija);
const ochish = () => render(<YukTahrir ochiq kompaniyaId={8} onYop={vi.fn()} onSaqlandi={vi.fn()} yuk={{ ...QORALAMA }} />);

beforeEach(() => {
  m.sozlama.mockResolvedValue({ ok: true, natija: { parametrlar: { stavka_tkm: 1000 }, komissiya_foiz: 0 } });
  m.yoz.mockImplementation(async (_k: number, amal: string) => (amal === 'saqla' ? { ok: true, id: 20, versiya: 4 } : { ok: true }));
  m.yuk.mockResolvedValue({ ok: true, natija: { yuk: { ...QORALAMA }, bron: null, tolov: null, takliflar: [], dalil: [], nizo: null, baho: [], hodisalar: [] } });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('yuk e’loni narxi — serverdagi saqlangan tarifdan', () => {
  it('server narxi ko‘rsatiladi, saqlashda shu yuboriladi va e’londan oldin yukka yoziladi', async () => {
    hisobJavobi({ ok: true, natija: { ok: true, hisob: HISOB } }); ochish();
    await screen.findByTestId('tizim-narx');
    expect(m.chaqir.mock.calls[0]).toMatchObject(['narx_hisobla', { kompaniya_id: 8, data: { nom: 'Qum', km: 190, tonna: 10, hajm_m3: 7 } }]);
    fireEvent.click(screen.getByRole('button', { name: 'E’lon qilish' }));
    await waitFor(() => expect(m.yoz).toHaveBeenCalledTimes(2));
    expect(m.yoz.mock.calls[0][2]).toMatchObject({ id: 20, versiya: 3, hajm_m3: 7, b_obyekt_id: 5, narx_tavsiya_qqs_siz: 950000, narx_hisob: null, escrow: false });
    const i = m.chaqir.mock.calls.findIndex((c) => c[0] === 'narx_yoz');
    expect(m.chaqir.mock.calls[i][1]).toMatchObject({ data: { yuk_id: 20 } });
    expect(m.chaqir.mock.invocationCallOrder[i]).toBeLessThan(m.yoz.mock.invocationCallOrder[1]);
  });
  it('chala javob ({ok:true}) — brauzer formulasi bilan almashtirilmaydi, «qayta urinish»', async () => {
    hisobJavobi({ ok: true }); ochish();
    await screen.findByText('Tizim narxi hisoblanmadi.');
    expect(screen.queryByTestId('tizim-narx')).toBeNull();
    const oldin = m.chaqir.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Qayta urinish' }));
    await waitFor(() => expect(m.chaqir.mock.calls.length).toBeGreaterThan(oldin));
  });
  it('tarif yo‘q — raqam taxmin qilinmaydi', async () => {
    hisobJavobi({ ok: true, natija: { ok: true, hisob: { narx: null, sabab: 'TARIF_YOQ', sinf: 'sochma', sinf_manba: 'nom' } } }); ochish();
    await screen.findByText('Narx hisoblanmadi: tarif kiritilmagan');
    expect(screen.queryByTestId('tizim-narx')).toBeNull();
  });
  it('server funksiyasi hali yo‘q — avvalgi tavsiya kartasi', async () => {
    hisobJavobi({ ok: false, code: 'SERVER_YANGILANMAGAN' }); ochish();
    await screen.findByText('Tavsiya narx (t·km)');
  });
});

describe('qoralama kartasi', () => {
  it('tahrirlash va e’lon qilish bor', async () => {
    hisobJavobi({ ok: true, natija: { ok: true, hisob: HISOB } });
    render(<YukTafsilot kompaniyaId={8} yukId={20} orqaga={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'E’lon qilish' }));
    await waitFor(() => expect(m.yoz.mock.calls[0]?.slice(1, 3)).toEqual(['elon', { id: 20, versiya: 3 }]));
    fireEvent.click(screen.getByRole('button', { name: 'Tahrirlash' }));
    expect((await screen.findByDisplayValue('Qum'))).toBeTruthy();
  });
});

describe('sana', () => {
  it('kk.oo.yyyy, Toshkent vaqti', () => {
    expect(sanaKun('2026-12-26')).toBe('26.12.2026');
    expect(sanaVaqt('2026-12-25T13:49:00Z')).toBe('25.12.2026 18:49');
    expect(sanaKun(null)).toBe('—');
  });
});
