import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import type { BTolov } from '../../../api/t2-boshqaruv';
import { kirimHisobla, oyKaliti, sofHisobla, xarajatQatorlari } from './pult-hisob';

const m = vi.hoisted(() => ({ oqi: vi.fn(), markaz: vi.fn(), tizim: vi.fn(), token: vi.fn() }));
vi.mock('../../../api/t2-boshqaruv', () => ({ boshqaruvOqi: m.oqi }));
vi.mock('../../../api/t2-agent-ish', () => ({ markazOl: m.markaz }));
vi.mock('../../../api/t2-control', () => ({ systemControlGlobalOl: m.tizim }));
vi.mock('../../../api/t2-token', () => ({ tokenHolatOl: m.token }));
vi.mock('../DbHajmPanel', () => ({ DbHajmPanel: () => <div>Baza hajmi paneli</div> }));

import { PultBolimi } from './PultBolimi';

const OY = oyKaliti();
const tolov = (id: number, kid: number, som: number, holat: BTolov['holat'], vaqt = `${OY}-03T10:00:00Z`): BTolov => ({
  id, vaqt, kompaniya_id: kid, kompaniya: kid === 1 ? 'Alfa' : 'Beta', kim: null, paket: null, token: som / 100, summa_som: som,
  usul: 'karta', tolov_malumot: null, holat, sabab: null, hal_qilindi: holat === 'tasdiqlandi' ? vaqt : null,
});
const TOLOVLAR = [tolov(1, 1, 500000, 'tasdiqlandi'), tolov(2, 2, 200000, 'tasdiqlandi'), tolov(3, 1, 999000, 'kutilmoqda'), tolov(4, 1, 100000, 'tasdiqlandi', '2020-01-05T00:00:00Z')];

describe('pult-hisob', () => {
  it('kirim: faqat tasdiqlangan va shu oy; kompaniyalar kesimi', () => {
    const k = kirimHisobla(TOLOVLAR, OY)!;
    expect(k.oySom).toBe(700000);
    expect(k.jamiSom).toBe(800000);
    expect(k.kutilmoqda).toBe(1);
    expect(k.kompaniyalar.map((x) => [x.kompaniya, x.som])).toEqual([['Alfa', 500000], ['Beta', 200000]]);
    expect(kirimHisobla(null)).toBeNull();
  });

  it('noma’lum xarajat bo‘lsa sof foyda NULL, ma’lum qismi alohida', () => {
    const s = sofHisobla(700000, xarajatQatorlari(10), 12700);
    expect(s.chiqimSom).toBeNull();
    expect(s.sofSom).toBeNull();
    expect(s.malumChiqimSom).toBe(127000);
    expect(s.malumSofSom).toBe(573000);
    expect(s.nomalum.length).toBe(4);
  });

  it('hamma xarajat ma’lum bo‘lsa sof foyda hisoblanadi; kurs noma’lum bo‘lsa NULL', () => {
    const q = xarajatQatorlari(10).map((x) => ({ ...x, usd: x.usd ?? 5 }));
    expect(sofHisobla(700000, q, 12700).sofSom).toBe(700000 - Math.round(30 * 12700));
    expect(sofHisobla(700000, q, null).sofSom).toBeNull();
    expect(sofHisobla(null, q, 12700).sofSom).toBeNull();
  });

  it('AI markazi o‘qilmasa AI xarajati 0 emas, NULL', () => {
    expect(xarajatQatorlari(null).find((x) => x.manba === 'ai_provayder')!.usd).toBeNull();
  });
});

describe('PultBolimi', () => {
  beforeEach(() => {
    m.oqi.mockReset(); m.markaz.mockReset(); m.tizim.mockReset(); m.token.mockReset();
    m.oqi.mockImplementation(async (bolim: string) => ({ ok: true, natija:
      bolim === 'tolovlar' ? TOLOVLAR
      : bolim === 'token_saga' ? { kutilmoqda: [{ sarf_operation_id: 'x' }] }
      : { oylik_tushum_som: 300000, token: { sotilgan: 7000 } } }));
    m.markaz.mockResolvedValue({ ok: true, natija: { oy_sarfi_usd: 10, mijoz_oy_usd: 14, foyda_oy_usd: 4, ustama_foiz: 40, limit_usd: 50, kompaniyalar: [{ kompaniya_id: 1, nom: 'Alfa', narx_usd: 10, mijoz_usd: 14, token: 1800, chaqiruv: 12, limit_usd: null, ustama_foiz: 40 }] } });
    m.tizim.mockResolvedValue({ incidents: [{ id: 'i1', severity: 'critical', module: 'f2', code: 'X', message: 'F2 yiqildi', count: 3, status: 'open' }, { id: 'i2', severity: 'info', module: 'ai', code: 'Y', message: 'eski', count: 1, status: 'resolved' }], jobs: [{ id: 'j1', type: 'arxiv', module: 'db', status: 'running' }, { id: 'j2', type: 'arxiv', module: 'db', status: 'failed' }] });
    m.token.mockResolvedValue({ ok: true, natija: { sozlama: { usd_kurs: 12700 } } });
  });

  const komp = [{ id: 1, nom: 'Alfa', kod: 'a', faol: true, inn: null, telefon: null, yaratildi: '', boss: null, azolar: 2, obyektlar: 1, tarif: null, balans: 1200, sarf_30: 300 }];

  it('kirim, chiqim, sof va holat bitta ekranda; noma’lumlar 0 emas', async () => {
    render(<PultBolimi kompaniyalar={komp} kompaniyaId={1} />);
    const kirim = await screen.findByTestId('pult-kirim');
    expect(await within(kirim).findByText(/700\s000 so‘m/)).toBeTruthy();
    expect(within(screen.getByTestId('pult-chiqim')).getByText('noma’lum')).toBeTruthy();
    expect(within(screen.getByTestId('pult-chiqim')).getByText(/127\s000 so‘m/)).toBeTruthy();
    expect(within(screen.getByTestId('pult-sof')).getByText('noma’lum')).toBeTruthy();
    expect(within(screen.getByTestId('pult-sof')).getByText(/573\s000 so‘m/)).toBeTruthy();
    expect(within(screen.getByTestId('pult-xatolar')).getByText('1')).toBeTruthy();
    expect(within(screen.getByTestId('pult-navbat')).getByText(/yiqilgan: 1/)).toBeTruthy();
    expect(within(screen.getByTestId('pult-saga')).getByText('1')).toBeTruthy();
    expect(within(screen.getByTestId('xarajat-cloudflare_r2')).getAllByText('noma’lum').length).toBe(2);
    expect(within(screen.getByTestId('xarajat-ai_provayder')).getByText('$10.00')).toBeTruthy();
    expect(screen.getByText('Baza hajmi paneli')).toBeTruthy();
    expect(within(screen.getByTestId('pult-disk')).getByText('noma’lum')).toBeTruthy();
  });

  it('manba o‘qilmasa o‘sha blok noma’lum, qolganlari ishlaydi', async () => {
    m.tizim.mockRejectedValue(Object.assign(new Error('x'), { code: 'AUTHORIZATION_DENIED' }));
    m.markaz.mockResolvedValue({ ok: false, error: 'AI yopiq' });
    render(<PultBolimi kompaniyalar={komp} kompaniyaId={1} />);
    expect(await within(await screen.findByTestId('pult-kirim')).findByText(/700\s000 so‘m/)).toBeTruthy();
    expect(within(screen.getByTestId('pult-xatolar')).getByText('noma’lum')).toBeTruthy();
    expect(within(screen.getByTestId('xarajat-ai_provayder')).getAllByText('noma’lum').length).toBe(2);
  });
});
