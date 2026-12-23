// Sahifa hisobni serverdan (kesh shlyuzi) oladi: TaminotNazorat.test.tsx dagi holatlar server javobi bilan.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Kirim } from '../../lib/taminot-nazorat/hisob';

const api = vi.hoisted(() => ({ iz: vi.fn(), kirim: vi.fn(), kuz: vi.fn(), paket: vi.fn(), yoz: vi.fn(), faktura: vi.fn(), manbalar: vi.fn(), qatorlar: vi.fn(), f2: vi.fn() }));
vi.mock('../../api/t2-taminot-nazorat', async (asl) => ({ ...(await asl<object>()), nazoratIzi: api.iz, nazoratKirimlari: api.kirim, obyektPaketlari: api.paket, katalogNarxlari: async () => [], narxPaketYoz: api.yoz, narxKuzatuvlari: api.kuz, fakturaSaqla: api.faktura, narxManbalari: api.manbalar, manbaQatorlari: api.qatorlar, f2Izi: async () => ({ ok: true, d: '1:1' }), yopilganQatorlar: api.f2 }));
vi.mock('../../api/t2-ombor', async (asl) => ({ ...(await asl<object>()), omborKontekst: async () => ({ ok: true, omborlar: [{ id: 9, kompaniya_id: 1, nomi: 'Ombor', yozish: true }] }), omborLugatRoyxat: async () => ({ ok: true, qatorlar: [] }) }));
vi.mock('../../api/t2-asl-fayl', () => ({ aslFaylSaqla: async () => ({ ok: true, documentId: 1, takror: false }) }));
vi.mock('../../api/t2-obyektlar-kesh', () => ({ useT2ObyektlarRoyxati: () => ({ obyektlar: [{ id: 5, nom: 'Sinov obyekti' }], xato: '', yuklanmoqda: false }) }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 1, nom: 'Sinov' } }) }));
vi.mock('../../lib/aosr-sana', async (asl) => ({ ...(await asl<object>()), bugunToshkent: () => '2026-12-23' }));
vi.mock('../../api/t2-pul-va-zarar', async (asl) => ({ ...(await asl<object>()), keshOl: async (rpc: string, _k: number, q: Record<string, unknown>) => (await import('../../lib/taminot-nazorat/server-namuna.fixture')).serverNamuna(rpc, q, api) }));
import TaminotNazorat from './TaminotNazorat';
import { SSENARIY_KIRIMLAR, SSENARIY_PAKET, ssenariyKuzatuv } from '../../lib/taminot-nazorat/ssenariy';

const chiz = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><TaminotNazorat /></MemoryRouter></QueryClientProvider>);
beforeEach(() => {
  api.iz.mockReset().mockResolvedValue({ ok: true, d: 'a' });
  api.kuz.mockReset().mockResolvedValue({ ok: true, d: { iz: 'k', ruxsat: true, qatorlar: ssenariyKuzatuv(SSENARIY_KIRIMLAR) } });
  api.faktura.mockReset().mockResolvedValue({ ok: true, d: { id: 70 } }); api.manbalar.mockReset().mockResolvedValue({ ok: true, d: [] }); api.f2.mockReset().mockResolvedValue({ ok: true, d: [] });
  api.kirim.mockReset().mockResolvedValue({ ok: true, d: SSENARIY_KIRIMLAR as Kirim[] });
  api.paket.mockReset().mockResolvedValue([{ obyektId: 5, paket: SSENARIY_PAKET }]);
  api.yoz.mockReset().mockResolvedValue({ ok: true, d: { yozildi: 1, hujjat: 0, otkazildi: [] } });
});
afterEach(cleanup);

it('qamrov ochiq aytiladi, shubhali material birinchi, «nega?» qoidani ochadi, karta ochiladi', async () => {
  chiz();
  expect((await screen.findByTestId('qamrov')).textContent).toContain('10 ta kirimdan 9 tasida narx bor.'); // 2026-yil kirimlari
  const b = screen.getAllByTestId('material')[0];
  expect(b.textContent).toContain('Sement M400'); expect(b.textContent).toContain('Shubhali.'); expect(b.textContent).toContain('Alfa Snab');
  fireEvent.click(within(b).getByRole('button', { name: 'nega?' })); expect(b.textContent).toContain('Bu statistik belgi, isbot emas');
  fireEvent.click(within(b).getAllByRole('button')[0]);
  expect(await screen.findByRole('img', { name: 'Oyma-oy narx, QQS siz' })).toBeTruthy(); expect(screen.getByText('Bir oyda har xil narx')).toBeTruthy();
});
it('narxi yo\'q kompaniya: «noma\'lum», 0 emas; smeta o\'qilmaydi; server xatosi ko\'rinadi', async () => {
  api.kuz.mockResolvedValue({ ok: true, d: { iz: 'k', ruxsat: true, qatorlar: [] } });
  chiz();
  expect((await screen.findByTestId('ortiqcha')).textContent).toBe('noma’lum');
  expect(screen.getByTestId('qamrov').textContent).toContain('Narx yozilmaguncha'); expect(api.paket).not.toHaveBeenCalled();
  cleanup(); api.iz.mockResolvedValue({ ok: false, xato: 'Server javobi noto‘g‘ri. Qayta urinib ko‘ring.' });
  chiz(); expect((await screen.findByRole('alert')).textContent).toContain('Server javobi');
});
it('guruhga narx: QQS tanlanmaguncha saqlanmaydi; keyin hamma kirimga bitta narx yuboriladi va iz qayta o\'qiladi', async () => {
  chiz();
  fireEvent.click(await screen.findByRole('button', { name: 'Narxsiz kirimlar' }));
  fireEvent.click(await screen.findByRole('button', { name: /Armatura d12.*09\.2025/ }));
  fireEvent.change(screen.getByLabelText('yoki hammasining summasi'), { target: { value: '33600000' } }); // 3 tn -> 11 200 000 QQS bilan
  const saqla = screen.getByRole('button', { name: 'Narxni saqlash' }) as HTMLButtonElement;
  expect(saqla.disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'QQS bilan' })); expect(saqla.disabled).toBe(false);
  fireEvent.click(saqla);
  await waitFor(() => expect(api.yoz).toHaveBeenCalled());
  expect(api.yoz.mock.calls[0].slice(0, 3)).toEqual([1, { kelib: 'keyin', hujjat_raqam: undefined, hujjat_sana: undefined }, [{ harakat_id: 19, narx: 10_000_000, narx_xom: 11_200_000, nds_holati: 'nds_bilan', moslik: 'tasdiqlangan' }]]);
  await waitFor(() => expect(api.iz).toHaveBeenCalledTimes(2)); expect(api.kirim).toHaveBeenCalledTimes(1); // iz o'zgarmadi — og'ir o'qish takrorlanmaydi
});
it('narx harakati: qoldiq uchun farq pulda va narxi kutilayotgan resurs', async () => {
  chiz();
  fireEvent.click(await screen.findByRole('button', { name: 'Narx harakati' }));
  fireEvent.change(screen.getByLabelText('Obyekt'), { target: { value: '5' } });
  expect((await screen.findByText(/Qolgan material smetadagidan/)).textContent?.replace(/\s/g, '')).toContain('56220000');
  expect(screen.getByText('3 ta kirim narx kutyapti')).toBeTruthy();
});
it('material kartasida to\'rt narx yonma-yon va xulosasi', async () => {
  chiz();
  fireEvent.click(within((await screen.findAllByTestId('material'))[0]).getAllByRole('button')[0]);
  const x = await screen.findByTestId('tort-narx');
  for (const s of ['Smeta', 'Katalog', 'Faktura', 'Kirim']) expect(x.textContent).toContain(s);
  expect(x.textContent).toMatch(/Smeta narxi haqiqiy narxdan .*past/);
});
it('1C hisoboti: taklif tasdiqlanmaguncha yozilmaydi; tasdiqlangani yoziladi, manbaga bog\'lanadi va eslab qolinadi', async () => {
  const XLSX = await import('xlsx'), wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['№', 'Наименование', 'Ед. изм.', 'Дата', 'Цена', 'Поставщик'], [1, 'Armatura rifl d12', 'tn', '12.09.25', 9_500_000, '']]), 'A');
  const f = new File([XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer], 'sinov.xlsx');
  chiz();
  fireEvent.click(await screen.findByRole('button', { name: 'Narxsiz kirimlar' }));
  fireEvent.click(await screen.findByRole('button', { name: 'QQS siz' }));
  fireEvent.change(screen.getByLabelText('1C hisoboti yoki Excel fayl'), { target: { files: [f] } });
  expect((await screen.findByTestId('import-natija')).textContent).toContain('0 ta kirim narx oladi');
  const sel = screen.getByLabelText(/Armatura d12: 1C dagi nomi/) as HTMLSelectElement;
  if ((screen.getByRole('checkbox') as HTMLInputElement).checked) fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.change(sel, { target: { value: sel.options[1].value } });
  expect(screen.getByTestId('import-natija').textContent).toContain('1 ta kirim narx oladi');
  fireEvent.click(screen.getByRole('button', { name: 'Narxlarni yozish' }));
  await waitFor(() => expect(api.yoz).toHaveBeenCalled());
  expect(api.yoz.mock.calls[0][1]).toEqual({ kelib: 'import', manba_id: 70 }); expect(api.yoz.mock.calls[0][2]).toEqual([{ harakat_id: 19, narx: 9_500_000, narx_xom: null, nds_holati: 'nds_siz', moslik: expect.stringMatching(/tasdiqlangan|oyna/), asl_nom: 'Armatura rifl d12' }]);
});
it('arzon yopilgan ishlar: zarar pulda, asos kirim ko\'rsatiladi', async () => {
  const o = SSENARIY_KIRIMLAR.filter((x) => x.nomi === 'Sement M400' && x.birligi === 'tn' && x.narx != null).sort((a, b) => a.sana.localeCompare(b.sana)).pop()!;
  api.f2.mockResolvedValue({ ok: true, d: [{ ref: 1, nomi: 'Sement M400', birligi: 'tn', hajm: 10, narx: o.narx! / 2, gacha: '2026-12-31', obyektId: 5, akt: '7' }] });
  chiz();
  fireEvent.click(await screen.findByRole('button', { name: 'Arzon yopilgan ishlar' }));
  expect((await screen.findByTestId('yopish-zarar')).textContent?.replace(/\D/g, '')).toBe(String((o.narx! / 2) * 10)); // (narx - narx/2) x 10
  expect(screen.getByText(/F-2 № 7/).textContent).toContain(o.taminotchi);
});
it('saqlangan 1C manbasi: QQS manbadan, sanasiz hisobot taxminiy; topilmagan nom qo\'lda qidirib bog\'lanadi', async () => {
  api.manbalar.mockResolvedValue({ ok: true, d: [{ id: 7, nom: 'Eski hisobot', nds: 'siz', soni: 1 }] });
  api.qatorlar.mockResolvedValue({ ok: true, d: [{ qator: 1, kod: null, nomi: 'Prut stalnoy 12', birligi: 'tn', sana: null, taminotchi: null, narx: 9_000_000, hujjat: null }] });
  chiz();
  fireEvent.click(await screen.findByRole('button', { name: 'Narxsiz kirimlar' }));
  fireEvent.change(await screen.findByLabelText('Saqlangan narx manbasi'), { target: { value: '7' } });
  fireEvent.click(await screen.findByRole('button', { name: 'Topilmadi 1' }));
  expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: '1C dan qidirish' }));
  fireEvent.change(screen.getByLabelText('1C dagi nomidan yozing'), { target: { value: 'prut' } });
  fireEvent.click(screen.getByRole('button', { name: /Prut stalnoy 12/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Narxlarni yozish' })); // QQS holati so'ralmaydi: manbada yozilgan
  await waitFor(() => expect(api.yoz).toHaveBeenCalled());
  expect(api.faktura).not.toHaveBeenCalled(); expect(api.yoz.mock.calls[0].slice(1, 3)).toEqual([{ kelib: 'import', manba_id: 7 }, [18, 19, 20].map((harakat_id) => ({ harakat_id, narx: 9_000_000, narx_xom: null, nds_holati: 'nds_siz', moslik: 'oyna', asl_nom: 'Prut stalnoy 12' }))]);
});
