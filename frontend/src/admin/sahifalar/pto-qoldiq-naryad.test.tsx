import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({ royxat: vi.fn(), bitta: vi.fn(), qabul: vi.fn(), toast: vi.fn() }));
vi.mock('../../api/t2-naryad', async (orig) => ({
  ...(await orig<typeof import('../../api/t2-naryad')>()),
  naryadlarOl: m.royxat, naryadOl: m.bitta, naryadQabul: m.qabul, lugatKompaniyaOl: vi.fn().mockResolvedValue({ qiymat: {}, versiya: null }), faktHozirOl: vi.fn().mockResolvedValue(new Map()),
}));
vi.mock('../../api/t2-ish-kartasi', async (orig) => ({ ...(await orig<typeof import('../../api/t2-ish-kartasi')>()), kartalarOl: vi.fn().mockResolvedValue({ kartalar: [], ulushlar: [] }) }));
vi.mock('../../api/t2-nakrutka', () => ({ t2ObyektNakrutka: vi.fn().mockResolvedValue({ ok: false }) }));
vi.mock('../../api/t2-nakrutka-podval', () => ({ sbPodvallarOl: vi.fn().mockResolvedValue({ ok: false }), podvalTanla: () => null }));
vi.mock('../../api/t2-usta', () => ({ sbUstaQoralamalarOl: vi.fn().mockResolvedValue({ ok: true, qatorlar: [] }), sbUstaQaror: vi.fn(), ustaXatoMatni: () => 'x' }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriyId: 1, joriy: { id: 1 } }) }));
vi.mock('../../umumiy/kontekst/PTOWorkspaceContext', () => ({ usePTOWorkspace: () => ({ scope: { objectId: 10 }, objects: [{ id: 10, nom: 'Sinov obyekt' }] }) }));

import Naryad from './Naryad';
import { UstaKutilmoqda } from './UstaKutilmoqda';

const qator = { id: 1, qator_id: 100, tartib: 1, kod: 'К1', nom: 'Кладка стен', birlik: 'м3', hajm: 10, norma_chel_soat: null, smeta_mehnat_birlik: null, usta_narx: null, kat: 'ЧЕЛ', usta_birlik: null, koef: null, usta_narx_birlik: null, smeta_kat_birlik: null, bajarilgan_hajm: null, qabul_hajm: null, fakt_boshida: 0, fakt_delta: null, fakt_yozilgan: null };
const QISQA = { id: 5, obyekt_id: 10, raqam: 'N-1', usta_nom: 'Usta', brigada: null, holat: 'berildi', versiya: 1, davr_dan: null, davr_gacha: null, qator_soni: 1, reja_summa: null, narxsiz_soni: 0, fakt_holat: null, xarajat_summa: null, yaratildi: '2026-11-12' };
const N = { id: 5, obyekt_id: 10, raqam: 'N-1', davr_dan: null, davr_gacha: null, usta_nom: 'Usta', brigada: null, holat: 'berildi', izoh: null, versiya: 1, fakt_operation_id: 'f', fakt_holat: null, fakt_akt_id: null, xarajat_id: null, xarajat_summa: null, yaratildi: '2026-11-12', qatorlar: [qator] };

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('Naryad qabuli', () => {
  it('hajm maydoni bo‘sh bo‘lsa qabul yuborilmaydi va sababi aytiladi', async () => {
    m.royxat.mockResolvedValue([QISQA]); m.bitta.mockResolvedValue(N);
    render(<Naryad />);
    fireEvent.click(await screen.findByText('N-1'));
    fireEvent.click(await screen.findByText('Qabul qilish (prorab)'));
    expect(m.qabul).not.toHaveBeenCalled();
    expect(m.toast).toHaveBeenCalledWith(expect.stringContaining('qabul hajmini yozing'), 'warn');
  });

  it('«Qabul» havolasi yonida bajarilgan hajm ko‘rinadi', async () => {
    m.royxat.mockResolvedValue([{ ...QISQA, holat: 'bajarildi' }]); m.bitta.mockResolvedValue({ ...N, qatorlar: [{ ...qator, bajarilgan_hajm: 7 }] });
    render(<MemoryRouter><UstaKutilmoqda kompaniyaId={1} obyektId={10} qatorlar={[]} /></MemoryRouter>);
    expect((await screen.findByTestId('usta-naryad-hajm')).textContent).toMatch(/Кладка стен — 7/);
  });
});
