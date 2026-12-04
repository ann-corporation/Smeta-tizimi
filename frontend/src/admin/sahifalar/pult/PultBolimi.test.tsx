import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { BTolov, BXarajatQator } from '../../../api/t2-boshqaruv';
import { kirimHisobla, oyKaliti, sofHisobla, tavsiyalar, xarajatQatorlari } from './pult-hisob';

const m = vi.hoisted(() => ({ oqi: vi.fn(), yoz: vi.fn(), toast: vi.fn(), markaz: vi.fn(), tizim: vi.fn(), token: vi.fn() }));
vi.mock('../../../api/t2-boshqaruv', () => ({ boshqaruvOqi: m.oqi, boshqaruvYoz: m.yoz }));
vi.mock('../../../umumiy/ui/Toast', () => ({ toast: m.toast }));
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
    const q = xarajatQatorlari(10).map((x) => ({ ...x, summa: x.summa ?? 5 }));
    expect(sofHisobla(700000, q, 12700).sofSom).toBe(700000 - Math.round(30 * 12700));
    expect(sofHisobla(700000, q, null).sofSom).toBeNull();
    expect(sofHisobla(null, q, 12700).sofSom).toBeNull();
  });

  it('AI markazi o‘qilmasa AI xarajati 0 emas, NULL', () => {
    expect(xarajatQatorlari(null).find((x) => x.manba === 'ai_provayder')!.summa).toBeNull();
  });
});

const OLD = oyKaliti(new Date(), -1);
const qx = (id: number, oy: string, manba: string, nom: string, summa: number | null, valyuta: 'USD' | 'UZS' = 'USD', izoh: string | null = null): BXarajatQator =>
  ({ id, oy: `${oy}-01`, manba, nom, summa, valyuta, izoh, yaratildi: '', yangilandi: null });
const QOLDA: BXarajatQator[] = [
  qx(1, OY, 'cloudflare_workers', 'Cloudflare Workers', 5),
  qx(2, OY, 'claude_obuna', 'Claude Max', 200, 'USD', 'reja oshirildi'),
  qx(3, OY, 'boshqa', 'Domen', 120000, 'UZS'),
  qx(4, OY, 'cloudflare_pages', 'Cloudflare Pages', 0),
  qx(5, OY, 'cloudflare_r2', 'Cloudflare R2 (disk)', 1.5),
  qx(6, OLD, 'claude_obuna', 'Claude Max', 100),
];

describe('pult-hisob: qo‘lda xarajat va tavsiya', () => {
  it('qo‘lda kiritilgan qator «kiritilmagan»ni almashtiradi; hammasi ma’lum bo‘lsa sof hisoblanadi (UZS ham)', () => {
    const q = xarajatQatorlari(10, QOLDA, OY);
    expect(q.filter((x) => x.summa == null)).toEqual([]);
    expect(q.some((x) => x.kalit === 'q6')).toBe(false); // o‘tgan oy qatori shu oyga kirmaydi
    const s = sofHisobla(5_000_000, q, 12700);
    expect(s.chiqimSom).toBe(Math.round(10 * 12700) + 0 + Math.round(5 * 12700) + Math.round(200 * 12700) + 120000 + 0 + Math.round(1.5 * 12700));
    expect(s.sofSom).toBe(5_000_000 - s.chiqimSom!);
  });

  it('jadval o‘qilmasa (null) kiritilmaganlar noma’lum qoladi', () => {
    expect(xarajatQatorlari(10, null, OY).filter((x) => x.summa == null).length).toBe(4);
  });

  it('tavsiya: zarar, o‘tgan oyga nisbatan o‘sish va sababi, AI limiti va eng katta sarf — raqam bilan', () => {
    const sof = sofHisobla(100, xarajatQatorlari(45, QOLDA, OY), 12700);
    const tv = tavsiyalar({ qolda: QOLDA, oy: OY, oldingiOy: OLD, usdKurs: 12700, sof, kutilmoqdaTolov: 0, saga: 0, jiddiyXato: 0,
      ai: { oy_sarfi_usd: 45, limit_usd: 50, kompaniyalar: [{ nom: 'Alfa', narx_usd: 40 }], modellar: [] } });
    expect(tv[0].daraja).toBe('xavf');
    expect(tv.find((x) => x.p?.nom === 'Claude Max')?.p).toMatchObject({ a: 100, b: 200, f: ' (+100%)', izoh: ' Izoh: reja oshirildi' });
    expect(tv.some((x) => x.matn.startsWith('AI sarfi limitning'))).toBe(true);
    expect(tv.find((x) => x.matn.startsWith('AI sarfining'))?.p).toMatchObject({ k: 'Alfa', f: 89 });
  });
});

describe('PultBolimi', () => {
  beforeEach(() => {
    m.yoz.mockReset(); m.toast.mockReset(); m.oqi.mockReset(); m.markaz.mockReset(); m.tizim.mockReset(); m.token.mockReset();
    m.oqi.mockImplementation(async (bolim: string) => ({ ok: true, natija:
      bolim === 'tolovlar' ? TOLOVLAR
      : bolim === 'xarajat' ? { qatorlar: [] }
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
    expect(within(screen.getByTestId('xarajat-ai')).getByText('$10.00')).toBeTruthy();
    expect(screen.getByText('Baza hajmi paneli')).toBeTruthy();
    expect(within(screen.getByTestId('pult-disk')).getByText('noma’lum')).toBeTruthy();
  });

  it('manba o‘qilmasa o‘sha blok noma’lum, qolganlari ishlaydi', async () => {
    m.tizim.mockRejectedValue(Object.assign(new Error('x'), { code: 'AUTHORIZATION_DENIED' }));
    m.markaz.mockResolvedValue({ ok: false, error: 'AI yopiq' });
    render(<PultBolimi kompaniyalar={komp} kompaniyaId={1} />);
    expect(await within(await screen.findByTestId('pult-kirim')).findByText(/700\s000 so‘m/)).toBeTruthy();
    expect(within(screen.getByTestId('pult-xatolar')).getByText('noma’lum')).toBeTruthy();
    expect(within(screen.getByTestId('xarajat-ai')).getAllByText('noma’lum').length).toBe(2);
  });

  it('tavsiyalar ko‘rinadi (kiritilmagan xarajatlar, jiddiy xato)', async () => {
    render(<PultBolimi kompaniyalar={komp} kompaniyaId={1} />);
    const tv = await screen.findByTestId('pult-tavsiya');
    expect(within(tv).getByText(/1 ta jiddiy xato ochiq/)).toBeTruthy();
    expect(within(tv).getByText(/4 ta xarajat kiritilmagan/)).toBeTruthy();
  });

  it('«Kiritish» shaklini ochadi va xarajatni operation_id bilan saqlaydi (bo‘sh summa — null)', async () => {
    m.yoz.mockResolvedValue({ ok: true, xabar: 'Saqlandi' });
    render(<PultBolimi kompaniyalar={komp} kompaniyaId={1} />);
    const qator = await screen.findByTestId('xarajat-claude_obuna');
    fireEvent.click(within(qator).getByRole('button', { name: 'Kiritish' }));
    const shakl = screen.getByRole('form', { name: 'Xarajat qo‘shish' });
    fireEvent.change(within(shakl).getByLabelText(/^Izoh/), { target: { value: 'Max reja' } });
    fireEvent.click(within(shakl).getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(m.yoz).toHaveBeenCalledWith('xarajat_saqla', expect.objectContaining({
      oy: OY, manba: 'claude_obuna', nom: 'Claude obunasi', summa: null, valyuta: 'USD', izoh: 'Max reja', operation_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
    })));
  });

  it('manfiy summa yuborilmaydi', async () => {
    render(<PultBolimi kompaniyalar={komp} kompaniyaId={1} />);
    fireEvent.click(await screen.findByRole('button', { name: '+ Xarajat qo‘shish' }));
    const shakl = screen.getByRole('form', { name: 'Xarajat qo‘shish' });
    fireEvent.change(within(shakl).getByLabelText(/^Nomi/), { target: { value: 'Domen' } });
    fireEvent.change(within(shakl).getByLabelText(/^Summa/), { target: { value: '-5' } });
    fireEvent.click(within(shakl).getByRole('button', { name: 'Saqlash' }));
    expect(m.yoz).not.toHaveBeenCalled();
    expect(m.toast).toHaveBeenCalledWith(expect.stringMatching(/manfiy/), 'warn');
  });
});
