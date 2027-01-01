// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { ZanjirBogin, ZanjirTugun } from '../../lib/subpudratchi/zanjir';

const zanjirOl = vi.fn();
vi.mock('../../api/t2-sub', () => ({ subZanjirOl: (...a: unknown[]) => zanjirOl(...a) }));
import { ZanjirPanel } from './ZanjirPanel';

const bogin = (p: Partial<ZanjirBogin>): ZanjirBogin => ({ topshiriq_id: 1, aloqa_id: 10, daraja: 1, men: 'oluvchi', beruvchi_nom: 'A-firma', oluvchi_nom: 'B-firma',
  hajm: 100, narx: 1000, qqs_foiz: 12, qabul_hajm: 30, kutilayotgan_hajm: 0, qabul_akt_soni: 1, qabul_summa_qqs_siz: 30000, ...p });
const tugun: ZanjirTugun = {
  qator_id: 5, obyekt_id: 2, obyekt_nom: 'Bog obyekti', kod: 'E1-1', nom: 'Beton quyish', birlik: 'm3', men_daraja: 1, ildiz: false, yuqori_yopiq: false,
  yuqori: bogin({}),
  pastki: [bogin({ topshiriq_id: 2, aloqa_id: 20, daraja: 2, men: 'beruvchi', beruvchi_nom: 'B-firma', oluvchi_nom: 'C-firma', hajm: 60, narx: 800.33, qabul_hajm: 20.35, kutilayotgan_hajm: 20.25 })],
  hisob: { berilgan: 100, pastga: 60, ozimda: 40, yuqoriga_qabul: 30, yuqoriga_manba: 'sub_akt', pastdan_qabul: 20.35, pastda_kutilmoqda: 20.25, farq: 9.65 },
};

describe('ZanjirPanel (bitim sahifasi, pulsiz)', () => {
  beforeEach(() => zanjirOl.mockReset());
  afterEach(cleanup);

  it('yuqori va pastki bog‘in, o‘zimda va farq qatori; narx/summa ko‘rsatilmaydi', async () => {
    zanjirOl.mockResolvedValue({ ok: true, natija: { aloqa_id: 10, max_daraja: 4, tugunlar: [tugun] } });
    render(<ZanjirPanel kompaniyaId={7} aloqaId={10} />);
    expect(await screen.findByTestId('zanjir-panel')).toBeTruthy();
    expect(zanjirOl).toHaveBeenCalledWith(7, 10);
    expect(screen.getByTestId('zanjir-yuqori').textContent).toContain('A-firma');
    expect(screen.getByTestId('zanjir-past').textContent).toContain('C-firma');
    expect(screen.getByTestId('zanjir-past').textContent?.replace(/\s/g, '')).toContain('kutilmoqda20,25');
    expect(screen.getByTestId('zanjir-ozimda').textContent?.replace(/\s/g, '')).toContain('100=pastga60+o‘zingizda40');
    const f = screen.getByTestId('zanjir-farq');
    expect(f.getAttribute('data-holat')).toBe('yuqori_kop');
    expect(f.textContent?.replace(/\s/g, '')).toContain('Farq:9,65');
    const matn = document.body.textContent ?? '';
    expect(matn).not.toMatch(/800|1000|30000|so‘m|summa/i);
  });

  it('bosh pudratchi (ildiz): F-2 bilan solishtiriladi, manfiy farq yashirilmaydi', async () => {
    zanjirOl.mockResolvedValue({ ok: true, natija: { aloqa_id: 10, max_daraja: 4, tugunlar: [{ ...tugun, men_daraja: 0, ildiz: true, yuqori: null,
      pastki: [bogin({ men: 'beruvchi' })], hisob: { berilgan: null, pastga: 100, ozimda: null, yuqoriga_qabul: 25, yuqoriga_manba: 'f2', pastdan_qabul: 30, pastda_kutilmoqda: 0, farq: -5 } }] } });
    render(<ZanjirPanel kompaniyaId={7} aloqaId={10} />);
    expect(await screen.findByTestId('zanjir-ildiz')).toBeTruthy();
    expect(screen.queryByTestId('zanjir-ozimda')).toBeNull();
    const f = screen.getByTestId('zanjir-farq');
    expect(f.getAttribute('data-holat')).toBe('past_kop');
    expect(f.textContent).toContain('Tasdiqlangan F-2');
    expect(f.textContent?.replace(/\s/g, '')).toMatch(/Farq:[-−]5/);
  });

  it('yuqori yopiq: farq noma‘lum deb yoziladi (0 emas)', async () => {
    zanjirOl.mockResolvedValue({ ok: true, natija: { aloqa_id: 10, max_daraja: 4, tugunlar: [{ ...tugun, yuqori: null, yuqori_yopiq: true,
      hisob: { ...tugun.hisob, berilgan: null, ozimda: null, yuqoriga_qabul: null, farq: null } }] } });
    render(<ZanjirPanel kompaniyaId={7} aloqaId={10} />);
    expect(await screen.findByTestId('zanjir-yopiq')).toBeTruthy();
    const f = screen.getByTestId('zanjir-farq');
    expect(f.getAttribute('data-holat')).toBe('nomalum');
    expect(f.textContent).toContain('noma‘lum');
  });

  it('ko‘zgu bo‘g‘in: o‘z fakti, yuqorida kutilayotgan va yuborishga tayyor; noma‘lum 0 emas; eski server — qator yo‘q', async () => {
    const h = { ...tugun.hisob, oz_fakt: 15, yuqoriga_kutilmoqda: 5, yuborishga_tayyor: 0.35 };
    zanjirOl.mockResolvedValue({ ok: true, natija: { aloqa_id: 10, max_daraja: 4, tugunlar: [{ ...tugun, oyna: true, hisob: h }] } });
    const r = render(<ZanjirPanel kompaniyaId={7} aloqaId={10} />);
    expect((await screen.findByTestId('zanjir-tayyor')).textContent?.replace(/\s/g, '')).toMatch(/faktingiz:15.*chiqilmoqda:5.*tayyor:0,35/);
    r.unmount();
    zanjirOl.mockResolvedValue({ ok: true, natija: { aloqa_id: 10, max_daraja: 4, tugunlar: [{ ...tugun, hisob: { ...h, yuborishga_tayyor: null, yuqoriga_kutilmoqda: null } }, { ...tugun, qator_id: 6, hisob: { ...h, yuborishga_tayyor: -2 } }, { ...tugun, qator_id: 7 }] } });
    render(<ZanjirPanel kompaniyaId={7} aloqaId={10} />);
    const x = await screen.findAllByTestId('zanjir-tayyor');
    expect(x).toHaveLength(2);
    expect(x[0].textContent).toContain('noma‘lum');
    expect(x[1].textContent).toContain('faktni tekshiring');
  });

  it('server xatosi yoki funksiya hali yo‘q: panel umuman chiqmaydi', async () => {
    zanjirOl.mockResolvedValue({ ok: false, error: 'Server xatosi' });
    const { container } = render(<ZanjirPanel kompaniyaId={7} aloqaId={10} />);
    await Promise.resolve(); await Promise.resolve();
    expect(container.innerHTML).toBe('');
  });
});
