import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ ro: vi.fn(), och: vi.fn(), tanlov: vi.fn(), saqla: vi.fn(), yakunla: vi.fn(), bekor: vi.fn(), otish: vi.fn(), toast: vi.fn(), tasdiq: vi.fn(), sora: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../umumiy/ui/Tasdiq', () => ({ tasdiqSora: m.tasdiq, matnSora: m.sora }));
vi.mock('../../api/supabase', async (asl) => ({ ...(await asl<typeof import('../../api/supabase')>()), sbT2ObyektlarOlKomp: vi.fn(async () => ({ ok: true, qatorlar: [{ id: 101, nom: 'A blok' }] })) }));
vi.mock('../../api/t2-men', async (asl) => ({ ...(await asl<typeof import('../../api/t2-men')>()), kompaniyaAzolariOl: vi.fn(async () => [{ foydalanuvchi_id: 7, login: 'prorab', ism: 'Prorab Aka', holat: 'faol', rol: 'prorab' }]) }));
vi.mock('../../api/t2-topshiriq', async (asl) => ({ ...(await asl<typeof import('../../api/t2-topshiriq')>()), topshiriqOtish: m.otish }));
vi.mock('../../api/t2-planyorka', async (asl) => ({ ...(await asl<typeof import('../../api/t2-planyorka')>()),
  planyorkalarOl: m.ro, planyorkaOl: m.och, planyorkaTanlovOl: m.tanlov, planyorkaSaqla: m.saqla, planyorkaYakunla: m.yakunla, planyorkaBekor: m.bekor }));
import { Planyorka } from './Planyorka';
import { kartaHavolasi } from '../../lib/kutilmoqda/kutilmoqda';

const qisqa = (o = {}) => ({ id: 4, raqam: 2, sana: '2027-03-04', joy: null, holat: 'yakunlandi', obyekt_id: 101, obyekt_nom: 'A blok', egasi_id: 1, egasi_nom: 'Pudrat', egasimi: true, jami: 2, ochiq: 1, kechikkan: 1, rad: 0, ...o });
const band = (o = {}) => ({ id: 1, tartib: 1, matn: 'Beton sinfini tasdiqlash', ijrochi_kompaniya_id: 11, ijrochi_nom: 'Buyurtmachi', ijrochi_foydalanuvchi_id: null, ijrochi_ism: null, muddat: '2027-03-06', topshiriq_id: 5, holat: 'berildi', topshiriq_versiya: 1, yonalish: 'menga', izoh: null, kechikkan: true, ...o });
const taf = (bandlar: unknown[], b = {}) => ({ ok: true, natija: { bayon: { id: 4, raqam: 2, sana: '2027-03-04', joy: null, izoh: null, holat: 'yakunlandi', versiya: 2, obyekt_id: 101, obyekt_nom: 'A blok', egasi_id: 1, egasi_nom: 'Pudrat', egasimi: true, yakunlandi: null, ...b },
  tomonlar: [{ kompaniya_id: 1, nom: 'Pudrat', rol: 'pudratchi', vakillar: null }], bandlar, oldingi: [] } });
beforeEach(() => {
  Object.values(m).forEach((f) => f.mockReset());
  m.ro.mockResolvedValue({ ok: true, natija: { qatorlar: [qisqa()], keyingi_id: null, yoza_oladi: true } });
  m.och.mockResolvedValue(taf([band()]));
  m.tanlov.mockResolvedValue({ ok: true, natija: { tomonlar: [{ kompaniya_id: 11, nom: 'Buyurtmachi', rol: 'zakazchik', topshiriq_mumkin: true }, { kompaniya_id: 31, nom: 'Nazorat', rol: 'texnadzor', topshiriq_mumkin: false }] } });
  m.saqla.mockResolvedValue({ ok: true, natija: { id: 9, versiya: 1 } }); m.yakunla.mockResolvedValue({ ok: true, natija: { raqam: 3, topshiriq_soni: 1 } });
  m.tasdiq.mockResolvedValue(true); m.otish.mockResolvedValue({ ok: true });
});
afterEach(cleanup);
const chiz = (boshId: number | null = null) => render(<Planyorka kompaniyaId={1} kompaniyaNom="Pudrat" boshId={boshId} />);

describe('Planyorka bayoni', () => {
  it('birinchi ekrandagi karta aynan shu bayonni ochadi', async () => {
    expect(kartaHavolasi({ manba_jadval: 't2_planyorka', manba_id: 4 })).toBe('/admin/murojaatlar?bolim=planyorka&id=4');
    chiz(4);
    expect(await screen.findByText('Beton sinfini tasdiqlash')).toBeTruthy();
    expect(screen.getByText('muddati o‘tgan: 1')).toBeTruthy(); expect(screen.getByText('Muddati o‘tgan')).toBeTruthy();
  });

  it('ijrochi qarorni bayonning o‘zida qabul qiladi: mavjud topshiriq amali ketadi, bayon qayta o‘qiladi', async () => {
    chiz(4);
    fireEvent.click(await screen.findByRole('button', { name: 'Qabul qilish' }));
    await waitFor(() => expect(m.otish).toHaveBeenCalledWith({ kompaniyaId: 1, topshiriq: { id: 5, versiya: 1 }, holat: 'qabul_qilindi', izoh: undefined }));
    await waitFor(() => expect(m.och).toHaveBeenCalledTimes(2));
  });

  it('rad etish sababsiz ketmaydi; begona qarorda tugma yo‘q', async () => {
    m.och.mockResolvedValue(taf([band(), band({ id: 2, tartib: 2, matn: 'Boshqa firmaning qarori', yonalish: null, topshiriq_versiya: null })]));
    m.sora.mockResolvedValue(null); chiz(4);
    fireEvent.click(await screen.findByRole('button', { name: 'Rad etish' }));
    await waitFor(() => expect(m.sora).toHaveBeenCalled()); expect(m.otish).not.toHaveBeenCalled();
    expect(within(screen.getAllByTestId('planyorka-qaror')[1]).queryAllByRole('button')).toEqual([]);
  });

  it('yangi bayon: mas’ul faqat qatnashgan firmadan, muddatsiz yakunlanmaydi, keyin bitta yo‘lda saqlanib yakunlanadi', async () => {
    chiz();
    const tanla = await screen.findByLabelText('Yangi bayon: obyektni tanlang');
    await waitFor(() => expect(within(tanla).getByText('A blok')).toBeTruthy());
    fireEvent.change(tanla, { target: { value: '101' } });
    const bel = await screen.findByRole('checkbox', { name: /Buyurtmachi/ });
    const mas = () => screen.getByLabelText('Mas’ul') as HTMLSelectElement;
    expect([...mas().options].map((o) => o.text)).toEqual(['Mas’ulsiz (ma’lumot uchun)', 'Pudrat']);
    fireEvent.click(bel); fireEvent.click(screen.getByRole('checkbox', { name: /Nazorat/ }));
    expect([...mas().options].map((o) => o.text)).toEqual(['Mas’ulsiz (ma’lumot uchun)', 'Pudrat', 'Buyurtmachi']);
    fireEvent.change(screen.getByLabelText('1-qaror matni'), { target: { value: 'Loyihani tasdiqlash' } });
    fireEvent.change(mas(), { target: { value: '11' } });
    fireEvent.click(screen.getByRole('button', { name: 'Yakunlash' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/1-qaror: mas’ul bor, muddat yo‘q/); expect(m.saqla).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/^Muddat/), { target: { value: '2099-01-10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Yakunlash' }));
    await waitFor(() => expect(m.yakunla).toHaveBeenCalledWith(1, 9, 1));
    expect(m.saqla.mock.calls[0][1]).toMatchObject({ id: null, obyektId: 101, tomonlar: [{ kompaniya_id: 11, vakillar: '' }, { kompaniya_id: 31, vakillar: '' }], bandlar: [{ matn: 'Loyihani tasdiqlash', ijrochi_kompaniya_id: 11, muddat: '2099-01-10' }] });
  });

  it('yakunlash rad etilsa sababi va band raqami ko‘rinadi, yozilgani yo‘qolmaydi, qayta urinish o‘sha qoralamaga ketadi', async () => {
    m.yakunla.mockResolvedValueOnce({ ok: false, error: 'Xato', code: 'IJROCHI_BEGONA', band: 1 });
    chiz();
    const tanla = await screen.findByLabelText('Yangi bayon: obyektni tanlang');
    await waitFor(() => expect(within(tanla).getByText('A blok')).toBeTruthy());
    fireEvent.change(tanla, { target: { value: '101' } });
    fireEvent.change(await screen.findByLabelText('1-qaror matni'), { target: { value: 'Ma’lumot bandi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Yakunlash' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/^1-qaror: mas’ul firma/);
    expect((screen.getByLabelText('1-qaror matni') as HTMLTextAreaElement).value).toBe('Ma’lumot bandi');
    fireEvent.click(screen.getByRole('button', { name: 'Yakunlash' }));
    await waitFor(() => expect(m.saqla).toHaveBeenCalledTimes(2));
    expect(m.saqla.mock.calls[1][1]).toMatchObject({ id: 9, versiya: 1 });
  });

  it('buyurtmachi faqat ko‘radi: yangi bayon va tahrir yo‘q', async () => {
    m.ro.mockResolvedValue({ ok: true, natija: { qatorlar: [qisqa({ egasimi: false })], keyingi_id: null, yoza_oladi: false } });
    chiz();
    expect(await screen.findByText(/A blok · Pudrat/)).toBeTruthy(); expect(screen.queryByLabelText('Yangi bayon: obyektni tanlang')).toBeNull();
  });

  it('funksiya hali bazada yo‘q bo‘lsa sahifa yiqilmaydi, sababini aytadi', async () => {
    m.ro.mockResolvedValue({ ok: false, error: 'Xato', code: 'FUNKSIYA_YOQ' }); chiz();
    expect(await screen.findByText(/Planyorka bayoni hali yoqilmagan/)).toBeTruthy();
  });
});
