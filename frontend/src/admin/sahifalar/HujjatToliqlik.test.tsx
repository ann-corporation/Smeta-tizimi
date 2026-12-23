import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';

const m = vi.hoisted(() => ({ ol: vi.fn(), yoz: vi.fn(), moslash: vi.fn(), bog: vi.fn(), aosrYoz: vi.fn() }));
vi.mock('../../api/t2-akt-rekvizit', async (asl) => ({ ...(await asl<object>()), aktRekvizitOl: m.ol, aktRekvizitYoz: m.yoz }));
vi.mock('../../api/t2-sverka-import', async (asl) => ({ ...(await asl<object>()), sverkaMoslashOl: m.moslash, forma3F2Bog: m.bog }));
vi.mock('../../api/t2-ijro', async (asl) => ({ ...(await asl<object>()), sbAosrYozV2: m.aosrYoz }));

import { AktRekvizitsiz } from './AktRekvizitsiz';
import { F3Boglash } from './F3Boglash';
import { AosrToliqlik } from '../../test02/AosrToliqlik';
import { aosrKamchiliklari, f3Boglanmaganlar, f3TakrorRaqamlar, oyOxiriTaklif } from '../../lib/hujjat-toliqlik';
import type { MoslashShartnoma } from '../../lib/sverka-1c/turlar';
import type { AosrV2 } from '../../api/t2-ijro';

const oraw = (n: ReactNode) => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter>{n}</MemoryRouter></QueryClientProvider>);
const javob = (rek: object | null) => ({ ok: true, akt_id: 1, versiya: rek ? 2 : 0, rekvizit: rek, tizim: {}, qogoz: [] });
const f3 = (id: number, raqam: string, sana: string, akt_ids: number[] = []) => ({ id, raqam, sotuv_sana: sana, sotuv_summa: 100, nds_foiz: 12, holat: 'tayyor', versiya: 1, operation_id: null, akt_ids });
const f2 = (akt_id: number, oy: string, holat = 'tasdiqlangan') => ({ akt_id, obyekt_id: 5, oy, raqam: String(akt_id), holat, hujjat_jami: 10, ustama: null });
const shartnoma: MoslashShartnoma = {
  id: 1, raqam: 'S-1', f2: [f2(11, '2026-03-01'), f2(12, '2026-04-01'), f2(13, '2026-04-01', 'qoralama')], f2_reestr: [], tolovlar: [],
  f3: [f3(1, '7', '2026-04-20'), f3(2, '7', '2026-05-20', [99])],
};

beforeEach(() => { Object.values(m).forEach((f) => f.mockReset()); });

describe('sof qoidalar', () => {
  it('oy oxiri: kabisa, kelajak oy bugun bilan cheklanadi, noma’lum — null', () => {
    expect(oyOxiriTaklif('2028-02-01', '2029-01-01')).toBe('2028-02-29');
    expect(oyOxiriTaklif('2026-12-01', '2026-12-23')).toBe('2026-12-23');
    expect(oyOxiriTaklif(null, '2026-12-23')).toBeNull();
  });
  it('AOSR kamchiliklari', () => {
    expect(aosrKamchiliklari({ boglangan_ish_soni: 0, sana: null, pdf_url: null, komissiya: [] })).toEqual(['boglanish', 'sana', 'imzo', 'fayl']);
    expect(aosrKamchiliklari({ boglangan_ish_soni: 1, sana: '2026-01-01', pdf_url: 'x', komissiya: [{ fio: 'A' }] })).toEqual([]);
  });
  it('bog‘lanmagan F-3: taklif faqat shu oydagi tasdiqlangan F-2; takror raqam', () => {
    const q = f3Boglanmaganlar([shartnoma]);
    expect(q.map((x) => x.f3.id)).toEqual([1]);
    expect(q[0].nomzodlar.map((b) => b.kalit)).toEqual(['akt:11', 'akt:12']);
    expect(q[0].taklif).toEqual(['akt:12']);
    expect(f3TakrorRaqamlar([shartnoma])).toEqual([{ shartnomaRaqam: 'S-1', raqam: '7', soni: 2 }]);
  });
});

describe('Rekvizitsiz aktlar', () => {
  const aktlar = [{ id: 1, obyekt: 'Obyekt A', oy: '2026-03-01', raqam: '4' }, { id: 2, obyekt: 'Obyekt B', oy: '2026-04-01', raqam: null }];
  it('ochilmaguncha o‘qimaydi; belgilab tasdiqlanganda faqat bo‘sh maydonlar manbasi bilan yoziladi', async () => {
    m.ol.mockResolvedValue(javob(null)); m.yoz.mockResolvedValue({ ok: true, versiya: 1 });
    oraw(<AktRekvizitsiz kompaniyaId={9} aktlar={aktlar} />);
    expect(m.ol).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('rekvizitsiz-och'));
    fireEvent.click(await screen.findByTestId('rekvizitsiz-hammasi'));
    fireEvent.click(screen.getByTestId('rekvizitsiz-saqla'));
    await waitFor(() => expect(m.yoz).toHaveBeenCalledTimes(2));
    expect(m.yoz.mock.calls[0][0]).toMatchObject({ aktId: 1, kutilganVersiya: 0, maydonlar: { imzo_sana: '2026-03-31' } });
    expect(m.yoz.mock.calls[0][0].maydonlar).not.toHaveProperty('raqam');
    expect(m.yoz.mock.calls[0][0].maydonlar.sana_manba).toContain('Taklif');
  });
  it('funksiya yo‘q — sababi ko‘rinadi', async () => {
    m.ol.mockRejectedValue(Object.assign(new Error('x'), { code: 'HTTP_501' }));
    oraw(<AktRekvizitsiz kompaniyaId={9} aktlar={aktlar} />);
    fireEvent.click(screen.getByTestId('rekvizitsiz-och'));
    expect(await screen.findByTestId('rekvizitsiz-yoq')).toBeTruthy();
  });
});

describe('F-3 bog‘lash', () => {
  it('taklifni tasdiqlaganda mavjud bog‘lash amali chaqiriladi', async () => {
    m.moslash.mockResolvedValue({ ok: true, shartnomalar: [shartnoma] }); m.bog.mockResolvedValue({ ok: true });
    oraw(<F3Boglash kompaniyaId={9} obyektNom={() => 'Obyekt A'} />);
    fireEvent.click(screen.getByTestId('f3-boglash-och'));
    fireEvent.click(await screen.findByTestId('f3-bogla-1'));
    await waitFor(() => expect(m.bog).toHaveBeenCalledWith(expect.objectContaining({ forma3Id: 1, aktIds: [12], reestrIds: [] })));
    expect(screen.getByTestId('f3-takror')).toBeTruthy();
  });
  it('buzuq javob (ro‘yxatsiz shartnoma) sahifani yiqitmaydi', async () => {
    m.moslash.mockResolvedValue({ ok: true, shartnomalar: [{ ok: true }] });
    oraw(<F3Boglash kompaniyaId={9} obyektNom={() => null} />);
    fireEvent.click(screen.getByTestId('f3-boglash-och'));
    expect(await screen.findByTestId('f3-bosh')).toBeTruthy();
  });
});

describe('AOSR to‘liqligi', () => {
  const akt = { id: 5, raqam: '1', ish_nomi: 'Ish', holat: 'yangi', versiya: 3, sana: null, tugash_sana: '2026-05-02', pdf_url: null, komissiya: [], boglangan_ish_soni: 1 } as unknown as AosrV2;
  it('ommaviy sana: tugash sanasi taklifi versiya bilan yoziladi', async () => {
    m.aosrYoz.mockResolvedValue({ ok: true });
    const yangila = vi.fn();
    oraw(<AosrToliqlik kompaniyaId={9} obyektId={3} aktlar={[akt]} onOch={() => {}} onYangila={yangila} amallar={() => null} />);
    fireEvent.click(screen.getByTestId('aosr-toliqlik-och'));
    fireEvent.click(screen.getByTestId('aosr-sana-hammasi'));
    fireEvent.click(screen.getByTestId('aosr-sana-qoy'));
    await waitFor(() => expect(yangila).toHaveBeenCalled());
    expect(m.aosrYoz).toHaveBeenCalledWith({ kompaniyaId: 9, obyektId: 3, id: 5, kutilganVersiya: 3, malumot: { sana: '2026-05-02' } });
  });
});
