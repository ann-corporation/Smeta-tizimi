import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// Faqat sintetik ma'lumot; tarmoq soxta, API moduli haqiqiy (shakl tekshiruvi ham sinaladi).
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
vi.mock('../../api/t2-asl-fayl', () => ({ aslFaylSaqla: vi.fn(async () => ({ ok: true, documentId: 77, takror: false })) }));
const mjsh = vi.hoisted(() => ({ navbatimOl: vi.fn(), mjshHolatOl: vi.fn(), spisaniyaMjsh: vi.fn() }));
vi.mock('../../api/t2-sklad-mjsh', () => mjsh);
import { OmborSizga, boshMiqdor } from './OmborSizga';
import { OmborQabullar } from './OmborQabullar';

const Z = { id: 4, obyekt_id: 2, obyekt: 'A blok', nomi: 'Sement', birligi: 'tn', miqdor: 10, qolgan: 10, kerak_sana: null, izoh: null, omborda: [{ nomi: 'Sement M400', birligi: 'tn', qoldiq: 6 }] };
const Q = { id: 9, sana: '2027-01-05', nomi: 'Shagal', birligi: 'm3', obyomi: 12, postavshik: 'Yetkazuvchi A', manba: 'ombor_prixod_v1', teskari: false, qoshimcha: { hujjat_id: null, bekor_id: null, bekor_sabab: null } };
let yuborildi: Record<string, unknown>[]; let javoblar: Record<string, unknown>;
beforeEach(() => {
  yuborildi = []; javoblar = { zayavkalar: { ok: true, jami: 1, qatorlar: [Z] }, zayavka_ber: { ok: true, takror: false, markaz_harakat_id: 1, qolgan: 4, qoldiq_keyin: 0 }, royxat: { ok: true, jami: 1, qatorlar: [Q] }, tuzat: { ok: true, teskari_id: 10 }, hujjat_bogla: { ok: true, boglandi: 1 } };
  vi.stubGlobal('fetch', vi.fn(async (_u: unknown, i: RequestInit) => { const b = JSON.parse(String(i.body)); yuborildi.push(b); return Response.json(javoblar[b.amal] ?? { ok: false }); }));
  mjsh.navbatimOl.mockResolvedValue({ ok: false, error: '' });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const sizga = () => render(<MemoryRouter><OmborSizga kompaniyaId={1} skladId={3} onBerildi={vi.fn()} /></MemoryRouter>);
const qabul = (yozish = true) => render(<OmborQabullar kompaniyaId={1} skladId={3} yozishMumkin={yozish} yangilash={0} onOzgardi={vi.fn()} />);
const berganlar = () => yuborildi.filter((x) => x.amal === 'zayavka_ber');

it('miqdor tayyor: ombordagi va so‘ralganning kichigi; ikki bosishda beriladi', async () => {
  expect([boshMiqdor({ qolgan: 10 }, { nomi: 'x', birligi: 'tn', qoldiq: 6 }), boshMiqdor({ qolgan: 3 }, { nomi: 'x', birligi: 'tn', qoldiq: 6 }), boshMiqdor({ qolgan: 3 }, undefined)]).toEqual([6, 3, 0]);
  sizga(); fireEvent.click(await screen.findByRole('button', { name: 'Berish' })); fireEvent.click(screen.getByRole('button', { name: 'Berdim' }));
  await waitFor(() => expect(berganlar()).toHaveLength(1));
  expect(berganlar()[0]).toMatchObject({ zayavka_id: 4, nomi: 'Sement M400', birligi: 'tn', miqdor: 6 }); expect(berganlar()[0]).not.toHaveProperty('obyekt_id');
});
it('ombordagidan ko‘p — tugma yopiq va sababi yozilgan; rad javobidan keyin qayta bosish shu operation_id bilan', async () => {
  javoblar.zayavka_ber = { ok: false, code: 'NETWORK' };
  sizga(); fireEvent.click(await screen.findByRole('button', { name: 'Berish' }));
  const inp = screen.getByRole('textbox'); const btn = () => screen.getByRole('button', { name: 'Berdim' }) as HTMLButtonElement;
  fireEvent.change(inp, { target: { value: '7' } }); expect(btn().disabled).toBe(true); expect(screen.getByText('Omborda 6 tn bor.')).toBeTruthy();
  fireEvent.change(inp, { target: { value: '5' } }); fireEvent.click(btn()); await screen.findByRole('alert'); fireEvent.click(btn());
  await waitFor(() => expect(berganlar()).toHaveLength(2)); expect(berganlar()[0].operation_id).toBe(berganlar()[1].operation_id);
});
it('funksiya yo‘q — bo‘lim ko‘rinmaydi; {ok:true} dan boshqa narsa yo‘q javob — xato aytiladi', async () => {
  javoblar.zayavkalar = { ok: false, code: 'MIGRATSIYA_YOQ' }; const { container, unmount } = sizga(); await waitFor(() => expect(yuborildi).toHaveLength(1)); expect(container.textContent).toBe(''); unmount();
  javoblar.zayavkalar = { ok: true }; sizga(); expect((await screen.findByRole('alert')).textContent).toMatch(/tushunarsiz/);
});
it('M-29 imzosi: material ro‘yxati ko‘rinadi, imzo bitta bosish', async () => {
  mjsh.navbatimOl.mockResolvedValue({ ok: true, natija: { pto: false, bugalter: false, pto_kutmoqda: [], bugalter_kutmoqda: [], qaytgan: [], aktlar: [], kirimlar: [], balans: [], mjsh_kutmoqda: [{ id: 21, obyekt_id: 2, obyekt_nom: 'B blok', davr: '2027-01', material_soni: 1, pto_vaqt: null }] } });
  mjsh.mjshHolatOl.mockResolvedValue({ ok: true, natija: { spisaniyalar: [{ id: 21, qatorlar: [{ nomi: 'Gisht', birligi: 'dona', miqdor: 400 }] }] } }); mjsh.spisaniyaMjsh.mockResolvedValue({ ok: true, takror: false, javob: {} });
  sizga(); fireEvent.click(await screen.findByRole('button', { name: 'Ko‘rib imzolash' })); expect(await screen.findByText('Gisht')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Imzolayman' })); await waitFor(() => expect(mjsh.spisaniyaMjsh).toHaveBeenCalledWith(expect.objectContaining({ tasdiqId: 21, qaror: 'tasdiq' })));
});
it('qabulni bekor qilish: sababsiz yopiq; sabab bilan teskari yozuv so‘raladi (yangi: null)', async () => {
  qabul(); fireEvent.click(await screen.findByRole('button', { name: /Shagal/ })); fireEvent.click(screen.getByRole('button', { name: 'Xato yozilgan, bekor qilish' }));
  const b = screen.getByRole('button', { name: 'Qabulni bekor qilish' }) as HTMLButtonElement; expect(b.disabled).toBe(true);
  fireEvent.change(screen.getByPlaceholderText(/ikki marta/), { target: { value: 'Ikki marta yozilgan' } }); fireEvent.click(b);
  await waitFor(() => expect(yuborildi.find((x) => x.amal === 'tuzat')).toMatchObject({ harakat_id: 9, yangi: null, sabab: 'Ikki marta yozilgan' }));
});
it('asl hujjat: bog‘langani ochiladi; bog‘lanmaganiga surat biriktiriladi; ko‘ruvchida yozish yo‘q', async () => {
  const { unmount } = qabul(); fireEvent.click(await screen.findByRole('button', { name: /Shagal/ }));
  fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [new File(['x'], 'n.jpg', { type: 'image/jpeg' })] } });
  expect((await screen.findByRole('link', { name: 'Asl hujjatni ochish' })).getAttribute('href')).toBe('/api/hujjat-ol?id=77&korish=1'); expect(yuborildi.find((x) => x.amal === 'hujjat_bogla')).toMatchObject({ document_id: 77, harakatlar: [9] }); unmount();
  qabul(false); fireEvent.click(await screen.findByRole('button', { name: /Shagal/ })); expect(document.querySelector('input[type=file]')).toBeNull(); expect(screen.queryByText('Xato yozilgan, bekor qilish')).toBeNull();
});
it('ro‘yxat o‘rniga faqat {ok:true} — sahifa yiqilmaydi', async () => { javoblar.royxat = { ok: true }; qabul(); expect((await screen.findByRole('alert')).textContent).toMatch(/tushunarsiz/); });
