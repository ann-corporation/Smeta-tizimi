/** Usta/brigadir ekrani: biriktirilmagan odam, internetsiz ochish, davomat (tabel) va so'raganlarining taqdiri. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const ctx = vi.hoisted(() => ({ permissions: [] as string[], ob: { obyektlar: [] as { id: number; nom: string }[], yuklanmoqda: false, xato: '' }, uid: 7 }));
const usta = vi.hoisted(() => ({ faktTogriYoz: vi.fn(), navbatYozuviniYubor: vi.fn(), sbUstaQoralamalarOl: vi.fn(), sbUstaMenikiOl: vi.fn(), ustaNaryadlarOl: vi.fn() }));
const hr = vi.hoisted(() => ({ hrOyOl: vi.fn(), hrXodimlarOl: vi.fn(), hrMenOl: vi.fn() }));
const men = vi.hoisted(() => ({ kompaniyaAzolariOl: vi.fn() })); const xarid = vi.hoisted(() => ({ xaridNavbatOl: vi.fn() }));
vi.mock('../../test02/KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 17, nom: 'Test MChJ', permissions: ctx.permissions }, superadmin: false, foydalanuvchi: { id: ctx.uid } }) }));
vi.mock('../../api/t2-obyektlar-kesh', () => ({ useT2ObyektlarRoyxati: () => ctx.ob }));
let op = 0;
vi.mock('../../api/supabase', () => ({ sbOqi: vi.fn(async () => ({ ok: true, qatorlar: [{ qator_id: 401, kod: 'M1', nom: 'Sement', birlik: 't', smeta_hajm: 5, fakt_hajm: 0, qoldiq_hajm: 5 }] })), yangiOperationId: () => `op-${++op}` }));
vi.mock('../../api/t2-usta', () => usta); vi.mock('../../api/t2-hr', () => hr); vi.mock('../../api/t2-men', () => men); vi.mock('../../api/t2-xarid', () => xarid);
vi.mock('../../umumiy/ui/useIyerarxiya', async (asl) => ({ ...(await asl<object>()), useIyerarxiya: () => null }));
const toast = vi.hoisted(() => vi.fn()); vi.mock('../../umumiy/ui/Toast', () => ({ toast }));
import UstaBugun from './UstaBugun';

const X = (id: number, ism: string, ob: number[]) => ({ kadr_id: id, ism, holat: 'faol', obyektlar: ob.map((obyekt_id) => ({ obyekt_id })) });
const onlaynQoy = (v: boolean) => Object.defineProperty(navigator, 'onLine', { value: v, configurable: true });
beforeEach(() => {
  toast.mockReset();
  ctx.permissions = ['company.read', 'fakt.read', 'self.work.read', 'self.work.write', 'hr.tabel.write']; ctx.uid += 1; // har sinov - yangi odam: navbat va kesh aralashmaydi
  ctx.ob = { obyektlar: [{ id: 5, nom: 'A blok' }], yuklanmoqda: false, xato: '' };
  for (const m of [usta, hr, men, xarid]) Object.values(m).forEach((f) => f.mockReset());
  usta.navbatYozuviniYubor.mockResolvedValue({ ok: true }); usta.sbUstaQoralamalarOl.mockResolvedValue({ ok: true, qatorlar: [] }); usta.sbUstaMenikiOl.mockResolvedValue({ ok: true, qatorlar: [] }); usta.ustaNaryadlarOl.mockResolvedValue([]);
  hr.hrXodimlarOl.mockResolvedValue({ ok: true, xodimlar: [X(1, 'Aliyev', [5]), X(2, 'Valiyev', []), X(3, 'Boshqa blok', [6]), X(4, 'Karimov', [5])] });
  hr.hrOyOl.mockResolvedValue({ ok: true, tabel: [{ kadr_id: 4, kunlar: { [String(new Date().getDate())]: 'N' } }] });
  xarid.xaridNavbatOl.mockResolvedValue({ ok: true, natija: { meniki: [] } }); onlaynQoy(true);
});
afterEach(cleanup);
const och = async (tugma: RegExp) => { render(<UstaBugun />); fireEvent.click(await screen.findByRole('button', { name: /A blok/ })); fireEvent.click(await screen.findByRole('button', { name: tugma })); };

describe('obyektsiz usta', () => {
  beforeEach(() => { ctx.ob = { obyektlar: [], yuklanmoqda: false, xato: '' }; });
  it('kim biriktirishi ismi bilan aytiladi (faqat biriktira oladigan rollar)', async () => {
    men.kompaniyaAzolariOl.mockResolvedValue([{ rol: 'boss', holat: 'faol', ism: 'Test Rahbar', login: 'r' }, { rol: 'prorab', holat: 'faol', ism: 'Test Prorab', login: 'p' }, { rol: 'admin', holat: 'bekor', ism: 'Ketgan', login: 'k' }]);
    render(<UstaBugun />);
    await waitFor(() => expect(screen.getByTestId('usta-obyektsiz').textContent).toContain('Test Rahbar'));
    expect(screen.getByTestId('usta-obyektsiz').textContent).not.toMatch(/Prorab|Ketgan/);
  });
  it('a\'zolar o\'qilmasa ham nima qilish aytiladi', async () => {
    men.kompaniyaAzolariOl.mockRejectedValue(new Error('x')); render(<UstaBugun />);
    expect((await screen.findByTestId('usta-obyektsiz')).textContent).toContain('kompaniya rahbari');
  });
  it('ro\'yxat ochilmasa «biriktirilmagan» deyilmaydi', async () => {
    ctx.ob = { obyektlar: [], yuklanmoqda: false, xato: 'x' }; render(<UstaBugun />);
    expect((await screen.findByRole('alert')).textContent).toContain('ochilmadi'); expect(screen.queryByTestId('usta-obyektsiz')).toBeNull();
  });
});

it('internetsiz ochilganda oxirgi ko\'rilgan obyekti chiqadi', async () => {
  render(<UstaBugun />); await screen.findByRole('button', { name: /A blok/ }); cleanup();
  ctx.ob = { obyektlar: [], yuklanmoqda: false, xato: 'tarmoq' }; onlaynQoy(false);
  render(<UstaBugun />);
  expect(await screen.findByRole('button', { name: /A blok/ })).toBeTruthy(); expect(screen.queryByTestId('usta-obyektsiz')).toBeNull();
});

describe('davomat', () => {
  it('uch bosish: obyekt, davomat, «qolganlar keldi» - bitta yozuv; boshqa obyekt odami yo\'q', async () => {
    await och(/Davomat/);
    await waitFor(() => expect(screen.getByTestId('tabel-sanoq').textContent).toBe('Keldi: 0 · Kelmadi: 1 · Belgilanmagan: 2'));
    expect(screen.queryByText('Boshqa blok')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Qolgan 2 kishi keldi' }));
    await waitFor(() => expect(usta.navbatYozuviniYubor).toHaveBeenCalledTimes(1));
    expect(usta.navbatYozuviniYubor.mock.calls[0][0]).toMatchObject({ tur: 'tabel', kompaniyaId: 17, obyektId: 5, payload: { belgilar: { 1: 'K', 2: 'K' } } });
    expect(screen.getByTestId('tabel-sanoq').textContent).toBe('Keldi: 2 · Kelmadi: 1 · Belgilanmagan: 0');
  });
  it('internet yo\'q: belgi telefonda qoladi, qayta ochilganda ham ko\'rinadi va keyin ketadi', async () => {
    await och(/Davomat/); await screen.findByText('Aliyev'); cleanup();
    onlaynQoy(false); hr.hrXodimlarOl.mockResolvedValue({ ok: false, error: 'tarmoq' }); hr.hrOyOl.mockResolvedValue({ ok: false, error: 'tarmoq' });
    await och(/Davomat/);
    const satr = (await screen.findByText('Aliyev')).parentElement!;
    fireEvent.click(within(satr).getByRole('button', { name: 'Kelmadi' }));
    expect((await screen.findByTestId('usta-navbat')).textContent).toContain('1'); expect(usta.navbatYozuviniYubor).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Orqaga' })); fireEvent.click(await screen.findByRole('button', { name: /Davomat/ })); // sinov muhitida IndexedDB yo'q: navbat ekran ochiq turguncha RAM da
    await waitFor(() => expect(within(screen.getByText('Aliyev').parentElement!).getByRole('button', { name: 'Kelmadi' }).getAttribute('aria-pressed')).toBe('true'));
    onlaynQoy(true); fireEvent(window, new Event('online'));
    await waitFor(() => expect(usta.navbatYozuviniYubor).toHaveBeenCalledTimes(1));
  });
  const tugma = (ism: string, nom: string) => within(screen.getByText(ism).parentElement!).getByRole('button', { name: nom });
  const yuk = (i: number) => usta.navbatYozuviniYubor.mock.calls[i][0].payload;
  it('belgi bilan birga ko\'rib turilgan qiymat va ism ketadi; tez ikki marta bosilsa ikkinchisi birinchisini biladi', async () => {
    let ozod: () => void = () => undefined; usta.navbatYozuviniYubor.mockImplementationOnce(() => new Promise((r) => { ozod = () => r({ ok: true }); }));
    await och(/Davomat/); await screen.findByText('Karimov');
    fireEvent.click(tugma('Karimov', 'Keldi')); fireEvent.click(tugma('Karimov', 'Kelmadi'));
    await waitFor(() => expect(usta.navbatYozuviniYubor).toHaveBeenCalledTimes(1));
    expect(yuk(0)).toMatchObject({ belgilar: { 4: 'K' }, asos: { 4: ['N'] }, ismlar: { 4: 'Karimov' } });
    ozod(); await waitFor(() => expect(usta.navbatYozuviniYubor).toHaveBeenCalledTimes(2));
    expect(yuk(1)).toMatchObject({ belgilar: { 4: 'N' }, asos: { 4: ['N', 'K'] } });
    /* Ketgan belgi endi serverdagi qiymat: keyingisi faqat shunga tayanadi (eski asos bilan kadrlar tuzatishi bosilmasin). */
    await waitFor(() => expect(screen.queryByTestId('usta-navbat')).toBeNull()); fireEvent.click(tugma('Karimov', 'Keldi'));
    await waitFor(() => expect(usta.navbatYozuviniYubor).toHaveBeenCalledTimes(3)); expect(yuk(2).asos).toEqual({ 4: ['N'] });
  });
  it('yozilmagan odam: xabar ko\'rinadi va turadi, ekranda serverdagi belgi qaytadi', async () => {
    await och(/Davomat/); await screen.findByText('Aliyev');
    usta.navbatYozuviniYubor.mockResolvedValue({ ok: false, qayta: false, xato: 'Davomat yozilmadi: Aliyev' });
    hr.hrOyOl.mockResolvedValue({ ok: true, tabel: [{ kadr_id: 1, kunlar: { [String(new Date().getDate())]: 'N' } }] });
    fireEvent.click(tugma('Aliyev', 'Keldi'));
    expect((await screen.findByRole('alert')).textContent).toContain('Aliyev'); expect(toast).toHaveBeenCalledWith('Davomat yozilmadi: Aliyev', 'danger');
    await waitFor(() => expect(tugma('Aliyev', 'Kelmadi').getAttribute('aria-pressed')).toBe('true')); expect(tugma('Aliyev', 'Keldi').getAttribute('aria-pressed')).toBe('false');
  });
  it('usta davomat tugmasini ko\'rmaydi', async () => {
    ctx.permissions = ['company.read', 'fakt.read', 'self.work.read', 'self.work.write'];
    render(<UstaBugun />); fireEvent.click(await screen.findByRole('button', { name: /A blok/ })); await screen.findByRole('button', { name: /Material kerak/ });
    expect(screen.queryByRole('button', { name: /Davomat/ })).toBeNull();
  });
});

it('so\'raganlarim: holati, rad sababi; boshqa obyektniki va narx yo\'q', async () => {
  const z = (id: number, o: number, holat: string, izoh: string | null = null) => ({ id, obyekt_id: o, obyekt: 'A', nomi: `Mat ${id}`, miqdor: 3, birligi: 't', kerak_sana: null, izoh, holat, yetkazildi: null, sana: '' });
  xarid.xaridNavbatOl.mockResolvedValue({ ok: true, natija: { meniki: [z(1, 5, 'submitted'), z(2, 5, 'cancelled', 'Ustadan\nRad etildi: Omborda bor'), z(3, 6, 'ordered')] } });
  await och(/Material kerak/);
  const r = await screen.findByTestId('usta-soraganlari');
  expect([...r.querySelectorAll('li')].map((x) => x.textContent)).toEqual(['Mat 1Tasdiq kutilmoqda3 t', 'Mat 2Rad etildi3 tSababi: Omborda bor']);
});
