// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const m = vi.hoisted(() => ({ holat: vi.fn(), qabul: vi.fn(), sessiya: vi.fn(), chiq: vi.fn() }));
vi.mock('../api/rozilik', () => ({ rozilikHolatOl: m.holat, rozilikQabul: m.qabul, rozilikQaytar: vi.fn() }));
vi.mock('../lib/sessiya-holat', () => ({ sessiyaOl: m.sessiya }));
vi.mock('../umumiy/kontekst/chiqish', () => ({ tizimdanChiq: m.chiq }));

import { RozilikDarvoza } from './RozilikDarvoza';
import { RozilikKatakchalar } from '../kirish/RozilikKatakchalar';
import { SinovBelgisi } from '../components/sinov/SinovBelgisi';
import { SinovIzoh } from '../components/sinov/SinovIzoh';
import { rozilikYuk, rozilikBelgila, BOSH_ROZILIK } from '../lib/huquqiy/rozilik-yuk';

beforeEach(() => { m.sessiya.mockResolvedValue({ holat: 'bor', sessiya: null }); rozilikBelgila({ ...BOSH_ROZILIK }); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('RozilikKatakchalar (clickwrap)', () => {
  it('uchta katakcha boshida BELGILANMAGAN; hammasi belgilangachgina tayyor va yuk shakllanadi', () => {
    const onTayyor = vi.fn();
    render(<RozilikKatakchalar onTayyor={onTayyor} />);
    const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(boxes).toHaveLength(3);
    expect(boxes.every((b) => !b.checked)).toBe(true);
    expect(rozilikYuk()).toEqual({});
    fireEvent.click(boxes[0]); fireEvent.click(boxes[1]);
    expect(onTayyor).toHaveBeenLastCalledWith(false); expect(rozilikYuk()).toEqual({});
    fireEvent.click(boxes[2]);
    expect(onTayyor).toHaveBeenLastCalledWith(true);
    expect(rozilikYuk().rozilik).toMatchObject({ shartlar: true, maxfiylik: true, shaxsiy_malumot: true });
  });
  it('hujjat havolalari yangi oynada: /sinov-shartlar, /maxfiylik-siyosati, /rozilik', () => {
    render(<RozilikKatakchalar />);
    const h = screen.getAllByRole('link').map((a) => [a.getAttribute('href'), a.getAttribute('target')]);
    expect(h).toEqual([['/sinov-shartlar', '_blank'], ['/maxfiylik-siyosati', '_blank'], ['/rozilik', '_blank']]);
  });
  it('olib tashlanganda holat tozalanadi (keyingi so\'rovga eski rozilik ketmaydi)', () => {
    const { unmount } = render(<RozilikKatakchalar />);
    screen.getAllByRole('checkbox').forEach((b) => fireEvent.click(b));
    expect(rozilikYuk().rozilik).toBeTruthy();
    unmount();
    expect(rozilikYuk()).toEqual({});
  });
});

describe('RozilikDarvoza (to\'sib turuvchi oyna)', () => {
  it('rozilik kerak emas -> oyna yo\'q, ilova ko\'rinadi', async () => {
    m.holat.mockResolvedValue({ holat: 'tayyor' });
    render(<RozilikDarvoza><div>ilova</div></RozilikDarvoza>);
    await waitFor(() => expect(m.holat).toHaveBeenCalled());
    expect(screen.queryByTestId('rozilik-darvoza')).toBeNull(); expect(screen.getByText('ilova')).toBeTruthy();
  });
  it('kirmagan foydalanuvchiga ko\'rsatilmaydi (serverga so\'rov ham yo\'q)', async () => {
    m.sessiya.mockResolvedValue({ holat: 'yoq' });
    render(<RozilikDarvoza><div>ilova</div></RozilikDarvoza>);
    await waitFor(() => expect(m.sessiya).toHaveBeenCalled());
    expect(m.holat).not.toHaveBeenCalled(); expect(screen.queryByTestId('rozilik-darvoza')).toBeNull();
  });
  it('aniqlab bo\'lmasa (noma\'lum) ilovani qulflamaydi', async () => {
    m.holat.mockResolvedValue({ holat: "noma'lum" });
    render(<RozilikDarvoza><div>ilova</div></RozilikDarvoza>);
    await waitFor(() => expect(m.holat).toHaveBeenCalled());
    expect(screen.queryByTestId('rozilik-darvoza')).toBeNull();
  });
  it('kerak: oyna chiqadi, «davom» uchala katakchasiz o\'chiq; qabul -> oyna yopiladi', async () => {
    m.holat.mockResolvedValue({ holat: 'kerak', yetishmaydi: ['shartlar'] }); m.qabul.mockResolvedValue({ ok: true });
    render(<RozilikDarvoza><div>ilova</div></RozilikDarvoza>);
    const dlg = await screen.findByTestId('rozilik-darvoza');
    expect(dlg.getAttribute('aria-modal')).toBe('true');
    const davom = screen.getByTestId('rozilik-davom') as HTMLButtonElement;
    expect(davom.disabled).toBe(true);
    screen.getAllByRole('checkbox').forEach((b) => fireEvent.click(b));
    expect(davom.disabled).toBe(false);
    fireEvent.click(davom);
    await waitFor(() => expect(screen.queryByTestId('rozilik-darvoza')).toBeNull());
    expect(m.qabul).toHaveBeenCalledTimes(1);
  });
  it('«Rad etaman» -> tizimdan chiqish + hisobni o\'chirish havolasi', async () => {
    m.holat.mockResolvedValue({ holat: 'kerak', yetishmaydi: ['shartlar'] });
    render(<RozilikDarvoza><div>ilova</div></RozilikDarvoza>);
    fireEvent.click(await screen.findByTestId('rozilik-rad'));
    expect(m.chiq).toHaveBeenCalledTimes(1);
    expect(document.querySelector('a[href="/hisobni-ochirish"]')).toBeTruthy();
  });
  it('server xatosi: oyna ochiq qoladi, xabar ko\'rinadi', async () => {
    m.holat.mockResolvedValue({ holat: 'kerak', yetishmaydi: ['shartlar'] }); m.qabul.mockResolvedValue({ ok: false, code: 'XATO' });
    render(<RozilikDarvoza><div>ilova</div></RozilikDarvoza>);
    await screen.findByTestId('rozilik-darvoza');
    screen.getAllByRole('checkbox').forEach((b) => fireEvent.click(b));
    fireEvent.click(screen.getByTestId('rozilik-davom'));
    await screen.findByRole('alert');
    expect(screen.getByTestId('rozilik-darvoza')).toBeTruthy();
  });
});

describe('sinov belgisi va izoh (rejim: sinov)', () => {
  it('belgi ko\'rinadi; izohda bepul token va administrator orqali qo\'lda ekani aytiladi', () => {
    render(<><SinovBelgisi /><SinovIzoh /></>);
    expect(screen.getByTestId('sinov-belgisi')).toBeTruthy();
    expect(document.body.textContent).toMatch(/1\D?000 bepul token/);
  });
});
