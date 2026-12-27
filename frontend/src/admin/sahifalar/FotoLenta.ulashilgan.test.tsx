// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// Faqat sintetik ma'lumot.
const royxat = vi.hoisted(() => vi.fn());
vi.mock('../../api/t2-foto-dalil', () => ({ fotoRoyxatOl: royxat, fotoBlobOl: vi.fn() }));
vi.mock('../../test02/KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 1, nom: 'Sinov' } }) }));
vi.mock('../../api/t2-obyektlar-kesh', () => ({ useT2ObyektlarRoyxati: () => ({ obyektlar: [] }) }));
vi.mock('../../components/ulashilgan-tanlov', () => ({ useUlashilganTanlov: () => ({ royxat: [{ id: 8 }], koprik: null }), UlashilganOptionlar: () => null }));
vi.mock('../../umumiy/daraxt/useT2Daraxt', () => ({ useT2Daraxt: () => ({ rows: [] }) }));
vi.mock('../../components/foto-dalil/FotoDalil', () => ({ FotoDalil: () => <div data-testid="foto-yuklash" /> }));
vi.mock('../../umumiy/koruvchi/useKoruvchi', () => ({ useKoruvchi: () => ({ och: vi.fn(), oyna: null }) }));
import { FotoLenta } from './FotoLenta';

const och = () => render(<MemoryRouter initialEntries={['/admin/foto?obyekt=8']}><FotoLenta /></MemoryRouter>);
afterEach(() => { cleanup(); royxat.mockReset(); });

describe('Foto lentasi — ulashilgan obyekt', () => {
  it('ruxsat bor: faqat ko‘rish — yuklash yo‘q, hisobot o‘chiq', async () => {
    royxat.mockResolvedValue({ ok: true, fotolar: [], razdellar: [], jami: 0 });
    och();
    expect(await screen.findByTestId('foto-faqat-korish')).toBeTruthy();
    expect(screen.queryByTestId('foto-yuklash')).toBeNull();
    expect((screen.getByRole('button', { name: /Excel/ }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('ruxsat yo‘q: sababi aytiladi', async () => {
    royxat.mockRejectedValue(new Error('OBYEKT_BEGONA'));
    och();
    expect(await screen.findByTestId('foto-ulashilgan')).toBeTruthy();
    expect(screen.queryByTestId('foto-yuklash')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
