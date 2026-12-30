import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { bugunToshkent } from '../../lib/aosr-sana';
import { kunQosh } from '../../lib/idora/ish-royxati';

const m = vi.hoisted(() => ({ joriy: { id: 1, nom: 'Sinov', rol: 'kadr', permissions: [] as string[] }, xodimlar: vi.fn(), oy: vi.fn(), hse: vi.fn() }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: m.joriy, superadmin: false }) }));
vi.mock('../../test02/KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: m.joriy, superadmin: false }) }));
vi.mock('../../api/hujjat-imzo-manba', () => ({ imzoProfilOl: async () => null }));
vi.mock('../../api/t2-hse', async (o) => ({ ...(await o<typeof import('../../api/t2-hse')>()), hseKengaytmaOl: m.hse }));
vi.mock('../../api/t2-hr', async (o) => ({ ...(await o<typeof import('../../api/t2-hr')>()), hrXodimlarOl: m.xodimlar, hrOyOl: m.oy, hrQoidaOl: async () => ({ ok: false, error: 'yo‘q' }) }));
import { ROLE_PERMISSIONS } from '../../lib/company-authorization/effective-authorization';
import Hr from '../sahifalar/Hr';

const bugun = bugunToshkent();
const X = { kadr_id: 7, ism: 'Sinov Xodim', lavozim: 'Монтажник', holat: 'faol', foydalanuvchi_id: null, hr_bor: true, rol: 'ishchi', grafik: 5, baza_turi: 'oylik', baza_summa: 1, sxema_id: null,
  qabul_sana: bugun, bosh_sana: null, versiya: 1, obyektlar: [], pii: null };
const OY = { ok: true, oy: bugun.slice(0, 7), kun_soat: 8, kunlar: [], norma: { '5': { kun: 0, soat: 0 }, '6': { kun: 0, soat: 0 } }, istisnolar: [], tabel: [], tatillar: [], tuzatmalar: [] };
const och = (rol: 'kadr' | 'bugalter' | 'pto') => { m.joriy = { id: 1, nom: 'Sinov', rol, permissions: ROLE_PERMISSIONS[rol] }; return render(<MemoryRouter initialEntries={['/admin/hr']}><Hr /></MemoryRouter>); };
beforeEach(() => {
  localStorage.clear();
  m.xodimlar.mockResolvedValue({ ok: true, maosh_yopiq: false, pii_yopiq: false, xodimlar: [X], sxemalar: [], sozlama: { ndfl_foiz: 12, inps_foiz: 1, kun_soat: 8, versiya: 1 }, obyektlar: [] });
  m.oy.mockResolvedValue(OY);
  m.hse.mockResolvedValue({ ok: true, bugun, takroriyDavrOy: null, obyektlar: [], odamlar: [], keldi: [], tabelBor: false, instruktaj: [], siz: [], naryadlar: [], hodisalar: [], choralar: [], guvohnomalar: [{ id: 1, kadrId: 7, tur: 'tibbiy', raqam: null, berilgan: null, amalGacha: kunQosh(bugun, 5), guruh: null, tashkilot: null, bekor: false }] });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('Kadrlar birinchi ekrani', () => {
  it('kutilayotgan ish ko‘rinadi; ismni bosish — qabul buyrug‘i ochiq, narxi yo‘qligi va bepul ko‘rish aytilgan (2 bosish)', async () => {
    och('kadr');
    expect(await screen.findByTestId('ish-tibbiy')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: /^Sinov Xodim · / }));
    expect((await screen.findByTestId('hr-narx-yoq')).textContent).toContain('narxi hali belgilanmagan');
    expect((screen.getByRole('button', { name: /Excel hujjatni yuklash/ }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: /Bepul ko‘rish/ }) as HTMLButtonElement).disabled).toBe(false);
    /* Raqam yozilgach eslatma yopiladi (shu qurilmada). */
    fireEvent.change(screen.getByText('Hujjat raqami').closest('label')!.querySelector('input')!, { target: { value: '12' } });
    cleanup(); och('kadr');
    await screen.findByTestId('ish-tibbiy');
    expect(screen.queryByTestId('ish-qabul')).toBeNull();
  });
  it('guvohnoma havolasi shu sahifa ichida Mehnat muhofazasini ochadi', async () => {
    och('kadr');
    fireEvent.click((await screen.findByTestId('ish-tibbiy')).querySelector('a')!);
    expect(await screen.findByTestId('hr-mehnat')).toBeTruthy();
  });
  it('tabel eslatmasi o‘tgan oy tabelini ochadi', async () => {
    m.xodimlar.mockResolvedValue({ ok: true, maosh_yopiq: false, pii_yopiq: false, xodimlar: [{ ...X, qabul_sana: null }], sxemalar: [], sozlama: { ndfl_foiz: 12, inps_foiz: 1, kun_soat: 8, versiya: 1 }, obyektlar: [] });
    och('kadr');
    fireEvent.click((await screen.findByTestId('ish-tabel_yopilmagan')).querySelector('button')!);
    await waitFor(() => expect((screen.getByLabelText('Oy') as HTMLInputElement).value < bugun.slice(0, 7)).toBe(true));
  });
  it.each(['bugalter', 'pto'] as const)('%s ga kadr navbati va tibbiy ma’lumot ko‘rsatilmaydi', async (rol) => {
    och(rol);
    await screen.findByText('Sinov Xodim');
    expect(screen.queryByTestId('kadr-bugun')).toBeNull();
    expect(m.hse).not.toHaveBeenCalled();
  });
});
