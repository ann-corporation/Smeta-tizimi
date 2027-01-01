import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROLE_PERMISSIONS } from '../../lib/company-authorization/effective-authorization';
import { routePermission } from '../../lib/company-authorization/route-permission';

const m = vi.hoisted(() => ({ joriy: { id: 5, nom: 'Sinov', permissions: undefined as string[] | undefined }, bugunOl: vi.fn(), xabarlar: vi.fn(), yoz: vi.fn(), bekor: vi.fn(), tasdiq: vi.fn() }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: m.joriy }) }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
vi.mock('../../umumiy/ui/Tasdiq', () => ({ tasdiqSora: m.tasdiq }));
vi.mock('../../api/t2-tomon', async (asl) => ({ ...(await asl<typeof import('../../api/t2-tomon')>()), bugunOl: m.bugunOl, tolovXabarlariOl: m.xabarlar, tolovXabarYoz: m.yoz, tolovXabarBekor: m.bekor }));
vi.mock('./BuyurtmachiUchSon', () => ({ default: () => null, ObyektYoli: () => null }));
import BugunBolimi from './BugunBolimi';
import { tolovXabariHuquqi } from './tolov-huquqi';

const obyekt = {
  aloqa_id: 1, qarshi_kompaniya_id: 9, qarshi_nom: 'Pudratchi A', obyekt_id: 3, obyekt_nom: 'Sinov obyekt', shartnoma_id: 5, shartnoma_raqam: '12', shartnoma_summa: 9000, smeta: null, fakt: null, f2: null,
  f3: { soni: 1, summa: 500, oxirgi_sana: null }, tolangan: { soni: 1, summa: 200, oxirgi_sana: null }, qarz: 300, xabar_kutilmoqda: 0, kutayotgan_taqdim: 0, ochiq_murojaat: 0,
  muddat: { boshlanish: null, tugash: '2027-01-10', qolgan_kun: -4 }, foto: { soni: 2, oxirgi_sana: '2027-01-02', hujjatlar: [71, 70] },
};
const och = (rol: 'bugalter' | 'inspektor' | 'buyurtmachi') => { m.joriy = { id: 5, nom: 'Sinov', permissions: ROLE_PERMISSIONS[rol] }; return render(<MemoryRouter><BugunBolimi kompaniyaId={5} kompaniyaNomi="Sinov" /></MemoryRouter>); };

beforeEach(() => {
  for (const f of [m.bugunOl, m.xabarlar, m.yoz, m.bekor, m.tasdiq]) f.mockReset();
  m.bugunOl.mockResolvedValue({ ok: true, natija: { sana: '2027-01-14', kutayotgan: { taqdim: {}, murojaat_menga_ochiq: 0, murojaat_tekshiruv: 0, murojaat_kechikkan: 0, tolov_xabar_kutilmoqda: 0 }, obyektlar: [obyekt] } });
  m.xabarlar.mockResolvedValue({ ok: true, natija: [{ id: 4, aloqa_id: 1, obyekt_id: 3, obyekt_nom: 'Sinov obyekt', qarshi_nom: 'Pudratchi A', summa: 250, sana: '2027-01-10', holat: 'xabar', kelgan: false, qaror_izoh: null }] });
});
afterEach(cleanup);

describe('To‘lov xabari huquqi (capability bo‘yicha)', () => {
  it('buxgalter — asosiy ish; buyurtmachi rahbari — bor; nazoratchi va kuzatuvchi — yo‘q; noma’lum — server hal qiladi', () => {
    expect(tolovXabariHuquqi(ROLE_PERMISSIONS.bugalter)).toBe('asosiy_ish');
    for (const r of ['boss', 'rahbar', 'buyurtmachi'] as const) expect(tolovXabariHuquqi(ROLE_PERMISSIONS[r])).toBe('bor');
    for (const r of ['inspektor', 'sifat', 'kuzatuvchi'] as const) expect(tolovXabariHuquqi(ROLE_PERMISSIONS[r])).toBe('yoq');
    expect(tolovXabariHuquqi(undefined)).toBe('bor');
  });
  it('sahifa himoyasi buxgalterni to‘smaydi: kabinet ham, obyekt sahifasi ham', () => {
    for (const y of ['/admin/zakazchik', '/admin/zakazchik/obyekt/1/3']) expect(ROLE_PERMISSIONS.bugalter).toContain(routePermission(y));
  });
});

describe('Buyurtmachi kabineti', () => {
  it('buxgalter: forma va o‘z xabarlari sahifa ochilishi bilan; yozadi va bekor qiladi', async () => {
    m.yoz.mockResolvedValue({ ok: true, natija: { id: 1, holat: 'xabar' } }); m.bekor.mockResolvedValue({ ok: true, natija: {} }); m.tasdiq.mockResolvedValue(true);
    och('bugalter');
    const yubor = await screen.findByRole('button', { name: 'Xabar yuborish' });
    fireEvent.change(screen.getByLabelText('Summa (QQS bilan)'), { target: { value: '100' } });
    fireEvent.click(yubor); expect(m.yoz).not.toHaveBeenCalled(); // obyekt tanlanmagan — pul adashib ketmaydi
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '3' } });
    fireEvent.click(yubor);
    await waitFor(() => expect(m.yoz).toHaveBeenCalledWith(5, expect.objectContaining({ obyektId: 3, summa: 100 })));
    expect(m.xabarlar).toHaveBeenCalledWith(5, { yonalish: 'mendan' });
    fireEvent.click(screen.getByRole('button', { name: 'Bekor qilish' }));
    await waitFor(() => expect(m.bekor).toHaveBeenCalledWith(5, 4));
  });

  it('nazoratchi: na katta tugma, na qatordagi tugma, na forma', async () => {
    och('inspektor');
    await screen.findByText('Sinov obyekt');
    expect(screen.queryByText('To‘lov xabari')).toBeNull(); expect(screen.queryByRole('button', { name: 'Xabar yuborish' })).toBeNull(); expect(m.xabarlar).not.toHaveBeenCalled();
  });

  it('buyurtmachi: avvalgidek tugma bilan ochiladi; qatorda kichik foto va o‘tgan muddat', async () => {
    och('buyurtmachi');
    await screen.findByText('Sinov obyekt');
    expect(screen.queryByRole('button', { name: 'Xabar yuborish' })).toBeNull();
    expect(screen.getByRole('img', { name: 'Obyekt fotosi' }).getAttribute('src')).toBe('/api/hujjat-ol?id=71');
    expect(screen.getByTestId('muddat-satri').textContent).toContain('Muddatdan 4 kun o‘tgan');
    expect(m.bugunOl).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'To‘lov xabari' }));
    expect(await screen.findByRole('button', { name: 'Xabar yuborish' })).toBeTruthy();
  });
});
