import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const m = vi.hoisted(() => ({ svod: vi.fn(), xabar: vi.fn(), akt: vi.fn(), bosh: vi.fn(), rahbar: vi.fn(), param: vi.fn(), hisob: vi.fn() }));
vi.mock('../../api/t2-qarzdorlik', async (o) => ({ ...(await o<typeof import('../../api/t2-qarzdorlik')>()), qarzSvodOl: m.svod }));
vi.mock('../../api/t2-tomon', async (o) => ({ ...(await o<typeof import('../../api/t2-tomon')>()), tolovXabarlariOl: m.xabar }));
vi.mock('../../api/t2-sub', async (o) => ({ ...(await o<typeof import('../../api/t2-sub')>()), subAktlarOl: m.akt, subBoshqaruvOl: m.bosh }));
vi.mock('../../api/t2-rahbar-panel', async (o) => ({ ...(await o<typeof import('../../api/t2-rahbar-panel')>()), rahbarPanelOl: m.rahbar }));
vi.mock('../../api/t2-tolov-shart', () => { const yoq = { ok: false, code: 'FUNKSIYA_YOQ', error: '' }; return { tolovParamOl: m.param.mockResolvedValue(yoq), shartnomaHisobiOl: m.hisob.mockResolvedValue(yoq), yakuniyQabulOl: vi.fn().mockResolvedValue(yoq), tolovParamYoz: vi.fn(), yakuniyQabulYoz: vi.fn() }; });

import { TolovZanjirPaneli } from './TolovZanjirPaneli';

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const h = (k: string) => screen.getByTestId(`katak-${k}`);

describe('TolovZanjirPaneli', () => {
  it('null — «noma‘lum»; yorliqlar; Platforma kutilmoqda kataklarida raqam yo‘q', async () => {
    m.svod.mockResolvedValue({ ok: true, qatorlar: [{ shartnoma_id: 1, raqam: 'S-1', nom: null, yonalish: 'debitor', kontragent: 'TEST', shartnoma_summa: 1000, f3_sotuv: 600, tolangan: null, f2_nakrutkasiz: 500, qarz: null, oxirgi_tolov_sana: null, obyektlar: [{ id: 7, nom: 'O-7' }] }] });
    m.xabar.mockResolvedValue({ ok: true, natija: [] });
    m.akt.mockResolvedValue({ ok: true, natija: { aktlar: [] } });
    render(<TolovZanjirPaneli kid={1} shartnomalar={[]} />);
    await waitFor(() => expect(h('f3').dataset.holat).toBe('qiymat'));
    expect(h('tolangan').dataset.holat).toBe('nomalum');
    expect(h('tolangan').textContent).toContain('noma‘lum');
    expect(h('qarz').dataset.holat).toBe('nomalum');
    expect(screen.getAllByText('QQS bilan').length).toBeGreaterThan(0);
    expect(screen.getByText('ustamali (QQS siz)')).toBeTruthy();
    expect(screen.getByText('ustamasiz (QQS siz)')).toBeTruthy();
    for (const k of ['avans_zachet', 'retention', 'akt_tolov']) expect(screen.queryByTestId(`katak-${k}`)).toBeNull(); // endi shartnoma kesimida serverdan
    expect(screen.getByTestId('shart-shartnoma-tanlang')).toBeTruthy(); expect(m.param).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Shartnoma kesimi'), { target: { value: '1' } });
    await waitFor(() => expect(m.param).toHaveBeenCalledWith(1, 1)); expect(m.hisob).toHaveBeenCalledWith(1, 1);
    for (const k of ['sub_brigada', 'sub_esf']) {
      expect(h(k).dataset.holat).toBe('platforma');
      expect(h(k).textContent).toBe('Platforma kutilmoqda');
      expect(/\d/.test(h(k).textContent ?? '')).toBe(false);
    }
  });
  it('ruxsat yo‘q — «ko‘rinmaydi»', async () => {
    m.svod.mockResolvedValue({ ok: false, error: 'PERMISSION_DENIED' });
    m.xabar.mockResolvedValue({ ok: false, error: 'RUXSAT_YOQ' });
    m.akt.mockResolvedValue({ ok: false, error: 'GRANT yo‘q' });
    render(<TolovZanjirPaneli kid={1} shartnomalar={null} />);
    await waitFor(() => expect(h('f3').dataset.holat).toBe('korinmaydi'));
    expect(h('f3').textContent).toContain('ko‘rinmaydi');
    expect(h('xabar_soni').dataset.holat).toBe('korinmaydi');
    expect(h('sub_qabul_akt_summa').dataset.holat).toBe('korinmaydi');
  });
});
