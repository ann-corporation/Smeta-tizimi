import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const m = vi.hoisted(() => ({
  doska: vi.fn(), joylar: vi.fn(), joySaqla: vi.fn(), bekatlar: vi.fn(), bekatSaqla: vi.fn(), belgi: vi.fn(), tartib: vi.fn(), qadamJoy: vi.fn(), kerak: vi.fn(),
  yuklarim: vi.fn(), yoz: vi.fn(), sozlama: vi.fn(), qosh: vi.fn(), toast: vi.fn(), obyektlar: vi.fn(), ier: vi.fn(), profil: vi.fn(), reys: vi.fn(), qadam: vi.fn(), geo: vi.fn(),
}));
vi.mock('../../api/t2-logistika', async (o) => ({ ...(await o<typeof import('../../api/t2-logistika')>()), lgDoska: m.doska, lgJoylar: m.joylar, lgJoySaqla: m.joySaqla, lgBekatlar: m.bekatlar, lgBekatSaqla: m.bekatSaqla, lgBekatBelgi: m.belgi, lgBekatTartib: m.tartib, lgQadamJoy: m.qadamJoy, lgKerakSaqla: m.kerak }));
vi.mock('../../api/t2-yuk-birjasi', async (o) => ({ ...(await o<typeof import('../../api/t2-yuk-birjasi')>()), ybYuklarim: m.yuklarim, ybYoz: m.yoz, ybSozlama: m.sozlama }));
vi.mock('../../api/t2-yuk-tashish', async (o) => ({ ...(await o<typeof import('../../api/t2-yuk-tashish')>()), ytYukQosh: m.qosh, ytProfil: m.profil, ytReys: m.reys, ytQadam: m.qadam, ytEgaKuzat: vi.fn(async () => ({ ok: false, code: 'NETWORK' })), ytJoy: vi.fn(async () => ({ ok: true, natija: {} })) }));
vi.mock('../../api/t2-obyektlar-kesh', () => ({ obyektlarKeshdan: m.obyektlar }));
vi.mock('../../lib/obyekt-ierarxiya', async (o) => ({ ...(await o<typeof import('../../lib/obyekt-ierarxiya')>()), ierarxiyaOl: m.ier }));
vi.mock('../../lib/yuk-tashish/geo', async (o) => { const x = await o<typeof import('../../lib/yuk-tashish/geo')>(); return { ...x, GEO_PROVAYDER: { ...x.GEO_PROVAYDER, marshrut: vi.fn(async () => ({ km: 10, daqiqa: 15, manba: 'yol' })), qidir: vi.fn(async () => []) } }; });
vi.mock('../../components/yuk/TileMap', () => ({ default: ({ yorliq, onTanla }: { yorliq: string; onTanla?: (p: { lat: number; lng: number }) => void }) => <button type="button" aria-label={yorliq} onClick={() => onTanla?.({ lat: 40.5, lng: 65.5 })} /> }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../test02/KompaniyaTanlov', () => ({ useKompaniya: () => ({ joriy: { id: 8 } }) }));

import LogistDoska from './LogistDoska';
import { muhitTanla } from './LogistikaMarkazi';
import YukChaqirish from '../yuk-tashish/YukChaqirish';
import HaydovchiSahifa from '../yuk-tashish/HaydovchiSahifa';

const yoq = { ok: false, code: 'SERVER_YANGILANMAGAN' };
const J = { versiya: null, manzil: null, sklad_id: null, kontragent_id: null };
beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: m.geo } });
  m.obyektlar.mockResolvedValue({ ok: true, qatorlar: [{ id: 5, nom: 'Maktab', loyiha_id: 1, lat: 40.1, lng: 65.3 }, { id: 6, nom: 'Bog', loyiha_id: 1, lat: null, lng: null }] });
  m.ier.mockResolvedValue({ loyihalar: [{ id: 1, nom: 'Loyiha A' }], shartnomalar: [{ id: 2, nom: null, raqam: '7', loyiha_id: 1 }], boglar: [{ obyekt_id: 5, shartnoma_id: 2 }, { obyekt_id: 6, shartnoma_id: 2 }] });
  m.sozlama.mockResolvedValue({ ok: true, natija: { parametrlar: { stavka_tkm: 1000 }, komissiya_foiz: 0 } });
  m.yuklarim.mockResolvedValue({ ok: true, natija: { yuklar: [] } });
  m.yoz.mockImplementation(async (_k: number, a: string) => (a === 'saqla' ? { ok: true, id: 77, versiya: 1 } : { ok: true }));
  m.qosh.mockResolvedValue({ ok: true, natija: { id: 77 } }); m.bekatSaqla.mockResolvedValue({ ok: true, natija: 2 }); m.kerak.mockResolvedValue({ ok: true, natija: 77 });
  m.joylar.mockResolvedValue(yoq); m.bekatlar.mockResolvedValue({ ok: true, natija: [] });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('muhit tanlash', () => {
  it('havola > oxirgi > rol; ta’minot huquqisiz odamga doska ochilmaydi', () => {
    const p = (s: string) => new URLSearchParams(s);
    expect(muhitTanla(p(''), true, null)).toBe('doska'); expect(muhitTanla(p(''), false, null)).toBe('haydovchi'); expect(muhitTanla(p('chaqirish=1'), true, 'joylar')).toBe('buyurtma');
    expect(muhitTanla(p('m=doska'), false, null)).toBe('haydovchi'); expect(muhitTanla(p('m=xato'), true, 'joylar')).toBe('joylar');
  });
});

describe('Logist doskasi', () => {
  const yuk = { id: 1, nom: 'Sement', holat: 'yolda', tonna: 20, hajm_m3: null, a_nom: 'Zavod', a: null, b_nom: 'Maktab', b: { lat: 40.1, lng: 65.3 }, obyekt_id: 5, sana_dan: null, sana_gacha: null, kerak_vaqt: '2020-01-01T10:00:00+05:00', takliflar: 0, bekat_jami: 0, bekat_tushirildi: 0, bron: null, joy: null };
  it('birinchi gap — kechikish; ro‘yxat loyiha › shartnoma › obyekt', async () => {
    m.doska.mockResolvedValue({ ok: true, natija: { yuklar: [yuk], mashinalar: [{ id: 1, nom: 'Kamaz', raqam: '85B1', turi: null, yuk_t: 20, holat: 'bosh' }] } });
    const onYuk = vi.fn(); render(<LogistDoska kompaniyaId={8} onYuk={onYuk} onBuyurtma={vi.fn()} onRoyxat={vi.fn()} />);
    expect((await screen.findByTestId('xulosa')).textContent).toBe('1 ta reys kechikyapti');
    const g = await screen.findByRole('region', { name: 'Loyiha A › Shartnoma №7' }); expect(within(g).getByRole('heading', { name: /Maktab/ })).toBeTruthy();
    fireEvent.click(within(g).getByRole('button', { name: /Sement/ })); expect(onYuk).toHaveBeenCalledWith(1); expect(screen.getByText(/1 ta bo‘sh/)).toBeTruthy();
  });
  it('server yangilanmagan: mavjud yuklar ro‘yxatidan, sababi aytiladi', async () => {
    m.doska.mockResolvedValue(yoq); m.yuklarim.mockResolvedValue({ ok: true, natija: { yuklar: [{ id: 3, nom: 'Qum', holat: 'elon' }] } });
    render(<LogistDoska kompaniyaId={8} onYuk={vi.fn()} onBuyurtma={vi.fn()} onRoyxat={vi.fn()} />);
    expect((await screen.findByTestId('xulosa')).textContent).toBe('1 ta yukka haydovchi topilmagan'); expect(screen.getByText(/server yangilangach ko‘rinadi/)).toBeTruthy();
  });
});

const kartochka = () => render(<MemoryRouter initialEntries={['/admin/yuk-birjasi?chaqirish=1&nom=Sement&tonna=2']}><YukChaqirish /></MemoryRouter>);
const tanlaOch = async (i: number) => { fireEvent.click(screen.getAllByRole('button', { name: 'Tanlash' })[i]); return screen.findByRole('dialog'); };
describe('Buyurtma: joy nomi bilan', () => {
  it('obyekt ro‘yxatdan bir bosishda; koordinata hech qayerda ko‘rinmaydi', async () => {
    kartochka(); const d = await tanlaOch(0);
    fireEvent.click(await within(d).findByRole('button', { name: 'Maktab' }));
    await waitFor(() => expect((screen.getByLabelText('Qayerdan (A)') as HTMLInputElement).value).toBe('Maktab'));
    expect(screen.getByText(/Joy belgilangan/)).toBeTruthy(); expect(document.body.textContent).not.toMatch(/40\.1|65\.3/);
  });
  it('nuqtasiz obyekt: bir marta belgilanadi va daftarga obyekt bog‘i bilan yoziladi', async () => {
    m.joylar.mockResolvedValue({ ok: true, natija: { yozaOladi: true, joylar: [{ ...J, kalit: 'o6', id: null, tur: 'obyekt', nom: 'Bog', p: null, obyekt_id: 6 }] } }); m.joySaqla.mockResolvedValue({ ok: true, natija: 4 });
    kartochka(); const d = await tanlaOch(1);
    fireEvent.click(await within(d).findByRole('button', { name: /Bog/ })); fireEvent.click(within(d).getByRole('button', { name: 'Xaritadan ko‘rsatish' }));
    fireEvent.click(within(d).getByRole('button', { name: 'Joyni belgilash xaritasi' })); fireEvent.click(within(d).getByRole('button', { name: 'Shu joyni tanlash' }));
    await waitFor(() => expect(m.joySaqla).toHaveBeenCalledWith(8, { tur: 'obyekt', obyekt_id: 6, nom: 'Bog', lat: 40.5, lng: 65.5, manba: 'xarita' }));
    await waitFor(() => expect((screen.getByLabelText('Qayerga (B)') as HTMLInputElement).value).toBe('Bog'));
  });
  it('hozir turgan joyim: yaqindagi obyekt nomi o‘zi topiladi', async () => {
    m.geo.mockImplementation((ok: (p: unknown) => void) => ok({ coords: { latitude: 40.1005, longitude: 65.3, accuracy: 8 } }));
    kartochka(); const d = await tanlaOch(0); await within(d).findByRole('button', { name: 'Maktab' });
    fireEvent.click(within(d).getByRole('button', { name: 'Hozir turgan joyim' }));
    await waitFor(() => expect((screen.getByLabelText('Qayerdan (A)') as HTMLInputElement).value).toBe('Maktab'));
  });
  it('ikki tushirish joyi: tartib o‘zgaradi, bekatlar e‘londan OLDIN yoziladi, oxirgisi — yukning manzili', async () => {
    m.obyektlar.mockResolvedValue({ ok: true, qatorlar: [{ id: 5, nom: 'Maktab', lat: 40.1, lng: 65.3 }, { id: 6, nom: 'Bog', lat: 40.2, lng: 65.4 }, { id: 7, nom: 'Ombor', lat: 40, lng: 65.2 }] });
    kartochka();
    fireEvent.click(await within(await tanlaOch(0)).findByRole('button', { name: 'Ombor' })); fireEvent.click(await within(await tanlaOch(1)).findByRole('button', { name: 'Maktab' }));
    fireEvent.click(await screen.findByRole('button', { name: /Yana tushirish joyi/ })); fireEvent.click(await within(await screen.findByRole('dialog')).findByRole('button', { name: 'Bog' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Yuqoriga: Bog' })); fireEvent.click(screen.getByRole('button', { name: 'Mashina chaqirish' })); fireEvent.click(await screen.findByRole('button', { name: 'Tasdiqlash' }));
    await waitFor(() => expect(m.yoz).toHaveBeenCalledTimes(2));
    expect(m.bekatSaqla.mock.calls[0][2].map((x: { nom: string }) => x.nom)).toEqual(['Bog', 'Maktab']);
    expect(m.yoz.mock.calls[0][2]).toMatchObject({ b_nom: 'Maktab', b_obyekt_id: 5 }); expect(m.bekatSaqla.mock.invocationCallOrder[0]).toBeLessThan(m.yoz.mock.invocationCallOrder[1]);
  });
  it('bekat serveri yo‘q: tugma o‘chadi, sababi yoziladi', async () => {
    m.bekatlar.mockResolvedValue(yoq); kartochka(); fireEvent.click(await within(await tanlaOch(1)).findByRole('button', { name: 'Maktab' }));
    fireEvent.click(await screen.findByRole('button', { name: /Yana tushirish joyi/ })); expect(await screen.findByText(/server yangilangach ochiladi/)).toBeTruthy();
    expect((screen.getByRole('button', { name: /Yana tushirish joyi/ }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('Haydovchi', () => {
  const bron = { id: 9, yuk_id: 1, holat: 'yolda', qadam: 'yolda', narx_qqs_siz: 100, yuk: 'Qum', a_nom: 'Karyer', b_nom: 'Bog', a_lat: 40, a_lng: 65, b_lat: 40.2, b_lng: 65.4, yetkazildi_vaqt: null, baholangan: false, haydovchi_id: null, haydovchi: null, mening: true, buyurtma_id: null };
  const bk = (id: number, x: object) => ({ id, yuk_id: 1, tartib: id, nom: 'J' + id, tonna: 5, fakt_tonna: null, p: { lat: 40 + id / 10, lng: 65 }, keldi: null, tushirildi: null, masofa_m: null, ...x });
  beforeEach(() => { m.profil.mockResolvedValue({ ok: true, natija: { tashuvchi: { id: 1, ism: 'H', tur: 'yakka', onlayn: true }, mashinalar: [] } }); m.reys.mockResolvedValue({ ok: true, natija: { bronlar: [bron] } }); });
  it('rozilikkacha joy so‘ralmaydi; «Hozir emas» eslab qolinadi', async () => {
    render(<HaydovchiSahifa />); fireEvent.click(await screen.findByRole('button', { name: 'Hozir emas' }));
    expect(m.geo).not.toHaveBeenCalled(); expect(localStorage.getItem('logistika:joy-rozilik')).toBe('yoq'); expect(screen.queryByRole('button', { name: 'Ruxsat beraman' })).toBeNull();
  });
  it('bekatlar: keyingi manzil va bitta tugma; tugamaguncha «Yetkazib berdim» yo‘q', async () => {
    m.bekatlar.mockResolvedValue({ ok: true, natija: [bk(1, {}), bk(2, {})] }); m.belgi.mockResolvedValue({ ok: true, natija: 1 });
    render(<HaydovchiSahifa />); await waitFor(() => expect(screen.getByTestId('keyingi-manzil').textContent).toContain('J1'));
    expect(screen.queryByRole('button', { name: 'Yetkazib berdim' })).toBeNull(); expect(screen.getByRole('link', { name: /Navigatorda ochish/ }).getAttribute('href')).toContain('40.100000,65.000000~40.200000');
    fireEvent.click(screen.getByRole('button', { name: 'Tushirish joyiga keldim' })); await waitFor(() => expect(m.belgi).toHaveBeenCalledWith(1, 'keldi', {}));
  });
  it('bekat serveri yo‘q — oldingi oqim ishlaydi', async () => { m.bekatlar.mockResolvedValue(yoq); render(<HaydovchiSahifa />); expect(await screen.findByRole('button', { name: 'Yetkazib berdim' })).toBeTruthy(); expect(screen.getByTestId('keyingi-manzil').textContent).toContain('Bog'); });
});
