import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ShartnomaSvodi } from '../../lib/nakopitelniy-svod';

const m = vi.hoisted(() => ({ hujjat: vi.fn(), karta: vi.fn(), saqla: vi.fn(), koef: vi.fn(), toast: vi.fn() }));
vi.mock('../../api/t2-shartnoma-hujjat', async (orig) => ({ ...(await orig<typeof import('../../api/t2-shartnoma-hujjat')>()), shartnomaHujjatlarOl: m.hujjat }));
vi.mock('../../api/t2-shartnoma-karta', async (orig) => ({ ...(await orig<typeof import('../../api/t2-shartnoma-karta')>()), shartnomaKartaOl: m.karta, shartnomaKartaSaqla: m.saqla }));
vi.mock('../../api/t2-nakrutka', async (orig) => ({ ...(await orig<typeof import('../../api/t2-nakrutka')>()), t2NakrutkaKoefOl: m.koef }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
import { ShartnomaKarta } from './ShartnomaKarta';
import { kartaTekshir } from '../../api/t2-shartnoma-karta';

// Sintetik ma'lumot (haqiqiy raqam/nom yo'q).
const SH = { id: 7, raqam: 'T-1', nom: 'Sinov predmeti', turi: 'Bosh shartnoma', asosiy: true, tomonlar: [{ rol: 'Buyurtmachi', nom: 'Sinov tashkiloti', inn: null }], obyektlar: [1] };
const OB = new Map([[1, 'Sinov obyekti']]);
const HUJ = { ok: true, natija: {
  shartnoma: { id: 7, raqam: 'T-1', sana: '2026-03-01', nom: null, predmet: null, jami_nds_bilan: 1000, holat: 'faol', versiya: 1 },
  ds: [{ id: 21, raqam: 'DS-1', sana: '2026-06-01', jami_nds_bilan: 1500, izoh: null, versiya: 1 }],
  hujjatlar: [], boglanmagan: [] } };
const KARTA0 = { ok: true, karta: { saqlangan: false, tolik_qiymat: null, tolik_daraja: null, yillik_limit: null, yillik_limit_daraja: null, ekspertiza_qiymat: null, ekspertiza_daraja: null,
  sana_manba: null, sana_tasdiqlagan_actor_id: null, sana_tasdiq_vaqt: null, tender_koef: null, versiya: 0 } };
const SVOD = { shartnoma: { id: 7, loyiha_id: 1, raqam: 'T-1', nom: null, asosiy: true, holat: 'faol', jami_nds_bilan: 1000, obyektlar: [], f2: [], f3: [], tolovlar: [],
    ds: [{ id: 21, raqam: 'DS-1', sana: '2026-06-01', jami_nds_bilan: 1500, izoh: null, versiya: 1 }] },
  joriy: { summa: 1500, manba: 'ds', ds: null, asl: 1000 }, f2: 20000, f3: 30000, tolov: 10000, qoldiq: 20000, f3Oshish: null, f3Foiz: null,
  f2Oylar: [], f2Soni: 2, f2SummasizSoni: 0, f3Soni: 1, f3Imzolangan: 0, f3F2danSoni: 0, ogohlantirishlar: [] } as unknown as ShartnomaSvodi;

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const tayyor = () => {
  m.hujjat.mockResolvedValue(HUJ); m.karta.mockResolvedValue(KARTA0);
  m.koef.mockResolvedValue({ ok: true, shartnoma_id: 7, koeffitsientlar: { 'РИСК': 0, 'СТРАХОВАНИЕ': 2.5 }, jadval: {} });
};

describe('ShartnomaKarta', () => {
  it('rekvizitlar manbasi bilan, sanadagi qiymat va darajalari yozilgan summalar; yetishmayotganlar ro‘yxati', async () => {
    tayyor();
    render(<ShartnomaKarta kompaniyaId={3} shartnoma={SH} obyektNomlari={OB} svod={SVOD} moliya />);
    expect(await screen.findByText('01.03.2026')).toBeTruthy();
    expect(screen.getByText('Sinov predmeti')).toBeTruthy();
    expect(screen.getByText('Sinov obyekti')).toBeTruthy();
    expect(screen.getAllByText('№ DS-1').length).toBeGreaterThan(0);
    // daraja yorliqlari: F2 ustamasiz, F3 va to'lov QQS bilan
    expect(screen.getAllByText('ustamasiz').length).toBeGreaterThan(0);
    expect(screen.getAllByText('QQS bilan').length).toBeGreaterThanOrEqual(3);
    // ustama foizi faqat nolmas
    expect(await screen.findByText(/СТРАХОВАНИЕ/)).toBeTruthy();
    expect(screen.queryByText(/РИСК/)).toBeNull();
    // yetishmaydi: asl fayl, DS fayli, uch raqam, sana manbasi
    expect(screen.getByText('Shartnoma asl fayli yuklanmagan')).toBeTruthy();
    expect(screen.getByText('1 ta qo‘shimcha kelishuvda fayl yo‘q')).toBeTruthy();
    expect(screen.getByText('Yillik limit kiritilmagan')).toBeTruthy();
    expect(screen.getByText('Sana manbasi (qaysi hujjat) ko‘rsatilmagan')).toBeTruthy();
  });

  it('qiymat istalgan sanada: sana DS dan oldin bo‘lsa — shartnomaning o‘zi; mavjud o‘qiydigan funksiya, yangi hisob yo‘q', async () => {
    tayyor();
    render(<ShartnomaKarta kompaniyaId={3} shartnoma={SH} obyektNomlari={OB} svod={SVOD} moliya />);
    await screen.findByText('01.03.2026');
    fireEvent.change(screen.getByLabelText('Qiymat sanasi'), { target: { value: '2026-04-01' } });
    expect(screen.getByText('shartnomaning o‘zi')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Qiymat sanasi'), { target: { value: '2026-07-01' } });
    expect(screen.getByText(/DS № DS-1/)).toBeTruthy();
  });

  it('maxfiylik: moliya huquqi yo‘q rol — summa, foiz va pul maydonlari ko‘rinmaydi va so‘ralmaydi', async () => {
    tayyor();
    render(<ShartnomaKarta kompaniyaId={3} shartnoma={SH} obyektNomlari={OB} svod={null} moliya={false} />);
    expect(await screen.findByText('01.03.2026')).toBeTruthy();
    expect(screen.queryByLabelText('Shartnoma summalari')).toBeNull();
    expect(screen.queryByText(/Ustama foizlari/)).toBeNull();
    expect(screen.queryByText(/Yillik limit/)).toBeNull();
    expect(screen.queryByText('QQS bilan')).toBeNull();
    expect(m.karta).not.toHaveBeenCalled();
    expect(m.koef).not.toHaveBeenCalled();
  });

  it('server hali yoqilmagan (funksiya yo‘q) — karta qolgan bo‘limlar bilan ishlayveradi', async () => {
    m.hujjat.mockResolvedValue(HUJ); m.karta.mockResolvedValue({ ok: false, error: 'function does not exist' });
    m.koef.mockResolvedValue({ ok: false, koeffitsientlar: {}, error: 'x' });
    render(<ShartnomaKarta kompaniyaId={3} shartnoma={SH} obyektNomlari={OB} svod={SVOD} moliya />);
    expect(await screen.findByText('To‘liq qiymat / limit / ekspertiza maydonlari hali yoqilmagan.')).toBeTruthy();
    expect(screen.getByText('Sinov predmeti')).toBeTruthy();
  });

  it('o‘zgartirish: daraja bilan saqlanadi (versiya yuboriladi), so‘ng qayta o‘qiladi', async () => {
    tayyor(); m.saqla.mockResolvedValue({ ok: true, versiya: 1 });
    render(<ShartnomaKarta kompaniyaId={3} shartnoma={SH} obyektNomlari={OB} svod={SVOD} moliya />);
    fireEvent.click(await screen.findByRole('button', { name: /O‘zgartirish: qiymat, limit/ }));
    fireEvent.change(screen.getByLabelText('Yillik limit'), { target: { value: '400' } });
    fireEvent.change(screen.getByLabelText('Yillik limit — daraja'), { target: { value: 'ustamasiz' } });
    fireEvent.change(screen.getByLabelText('Sana manbasi (hujjat, band/bet)'), { target: { value: 'Shartnoma 1-bet' } });
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(m.saqla).toHaveBeenCalled());
    expect(m.saqla.mock.calls[0][0]).toMatchObject({ kompaniyaId: 3, shartnomaId: 7, versiya: 0,
      malumot: { yillik_limit: '400', yillik_limit_daraja: 'ustamasiz', sana_manba: 'Shartnoma 1-bet' } });
    expect(m.saqla.mock.calls[0][0].malumot.tolik_qiymat).toBeUndefined();
    await waitFor(() => expect(m.karta).toHaveBeenCalledTimes(2));
  });

  it('«O‘zgartirish» rekvizit uchun mavjud formaga yo‘naltiradi (yangi tahrir yo‘li yo‘q)', async () => {
    tayyor(); const oz = vi.fn();
    render(<ShartnomaKarta kompaniyaId={3} shartnoma={SH} obyektNomlari={OB} svod={null} moliya={false} onOzgartir={oz} />);
    fireEvent.click(await screen.findByRole('button', { name: 'O‘zgartirish: Raqam' }));
    expect(oz).toHaveBeenCalledWith('raqam');
  });
});

describe('kartaTekshir (API chegarasi)', () => {
  it('faqat { ok: true } kelsa — oddiy xato, sahifa yiqilmaydi', () => {
    expect(kartaTekshir({ ok: true })).toEqual({ ok: false, error: expect.any(String) });
    expect(kartaTekshir({ ok: true, natija: {} })).toEqual({ ok: false, error: expect.any(String) });
    expect(kartaTekshir({ ok: true, natija: { ok: true } })).toEqual({ ok: false, error: expect.any(String) });
    expect(kartaTekshir(null)).toEqual({ ok: false, error: expect.any(String) });
  });
  it('shartnomaKartaOl: server {ok:true} dan boshqa narsa bermasa — {ok:false}, istisno otilmaydi', async () => {
    const haqiqiy = await vi.importActual<typeof import('../../api/t2-shartnoma-karta')>('../../api/t2-shartnoma-karta');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } })));
    try { expect((await haqiqiy.shartnomaKartaOl(3, 7)).ok).toBe(false); } finally { vi.unstubAllGlobals(); }
  });
  it('noto‘g‘ri daraja null ga tushadi, to‘g‘ri javob o‘qiladi', () => {
    const r = kartaTekshir({ ok: true, natija: { ok: true, karta: { saqlangan: true, tolik_qiymat: '10', tolik_daraja: 'xato', versiya: 2 } } });
    expect(r.ok && r.karta.tolik_daraja).toBeNull();
    expect(r.ok && r.karta.versiya).toBe(2);
  });
});
