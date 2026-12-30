// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sinovUlagichOrnat } from '../../umumiy/ui/tasdiq-yadro';
import { bugun } from '../buxgalteriya/yordamchi';

const kont = vi.hoisted(() => ({ k: { globalRejim: false, superadmin: false, foydalanuvchi: { id: 13 }, joriy: { id: 1, nom: 'Sinov MChJ', rol: 'kassir', permissions: ['company.read', 'cash.read', 'cash.write'] } } }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => kont.k }));
const chop = vi.hoisted(() => vi.fn());
vi.mock('../../lib/token-hujjat', () => ({ hujjatTokenBilan: chop }));
vi.mock('../../lib/buxgalteriya/eksport', () => ({ kassaOrderHujjat: () => ({ bytes: new Uint8Array([1]), faylNomi: 'x.xlsx' }) }));
import KassirBugun from './KassirBugun';

const B = bugun();
const order = (id: number, tur: string, summa: number, kontragent: string | null, asos: string | null = null) => ({ id, tur, yil: 2026, raqam: id, sana: B, summa, qarshi_hisob: '4010', asos, kontragent, holat: 'faol' });
let orderlar: ReturnType<typeof order>[]; let kitobXato: boolean; let yozJavob: (n: number) => Record<string, unknown>;
const kitob = () => ({ ok: true, kassa_hisob: '5010', dan: B.slice(0, 8) + '01', gacha: B, ochilish: 1000, yopilish: 1000 + orderlar.reduce((s, o) => s + (o.tur === 'kirim' ? o.summa : -o.summa), 0),
  kunlar: orderlar.length ? [{ sana: B, kirim: orderlar.filter((o) => o.tur === 'kirim').reduce((s, o) => s + o.summa, 0), chiqim: orderlar.filter((o) => o.tur === 'chiqim').reduce((s, o) => s + o.summa, 0), qoldiq: 1000 + orderlar.reduce((s, o) => s + (o.tur === 'kirim' ? o.summa : -o.summa), 0) }] : [], orderlar });
const royxat = { ok: true, kassa_hisob: '5010', kesildi: false, kontragentlar: [{ id: 5, nom: 'Mijoz MChJ' }], xodimlar: ['Aliyev A.'],
  hisoblar: [{ kod: '4010', nom_uz: 'Xaridorlar', nom_ru: 'Покупатели', kontragent_analitika: true }, { kod: '6710', nom_uz: 'Ish haqi qarzi', nom_ru: 'Оплата труда', kontragent_analitika: false }, { kod: '9420', nom_uz: 'Maʼmuriy', nom_ru: 'Адм.', kontragent_analitika: false }] };
let ishlar: { qatorlar: unknown[]; jami: number };
const soro: Array<Record<string, unknown>> = []; const yozuv: Array<Record<string, unknown>> = [];
beforeEach(() => {
  soro.length = 0; yozuv.length = 0; orderlar = [order(1, 'kirim', 700, 'Mijoz MChJ'), order(2, 'chiqim', 200, null, 'Aliyev A.: avans')]; kitobXato = false; ishlar = { qatorlar: [], jami: 0 };
  kont.k.joriy.permissions = ['company.read', 'cash.read', 'cash.write'];
  yozJavob = () => { orderlar = [...orderlar, order(3, 'chiqim', 150, null, 'Aliyev A.')]; return { ok: true, id: 3, raqam: 3 }; };
  chop.mockReset(); chop.mockResolvedValue({ ok: true, xabar: '' });
  vi.stubGlobal('fetch', vi.fn(async (u: string, o?: { body?: string }) => {
    if (String(u).startsWith('/api/kutilmoqda')) return Response.json({ ok: true, ...ishlar, oqilmagan: 0 });
    const b = JSON.parse(o?.body ?? '{}');
    if (String(u).includes('sb-yoz')) { yozuv.push(b); return Response.json(yozJavob(yozuv.length)); }
    soro.push(b);
    if (b.soro === 'bux_kassa_royxat_v1') return Response.json({ ok: true, natija: royxat });
    if (b.soro === 'bux_kassa_kitob_v1') return Response.json(kitobXato ? { ok: false, error: 'Baza javob bermadi' } : { ok: true, natija: kitob() });
    throw new Error('KASSIRGA ORTIQCHA SO‘ROV: ' + b.soro);
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); sinovUlagichOrnat(null); });
const och = () => render(<MemoryRouter><KassirBugun /></MemoryRouter>);
const raqam = (el: HTMLElement) => (el.textContent ?? '').replace(/[\s\u00a0\u202f]/g, '');

describe('kassir ekrani', () => {
  it('qoldiq, kun boshi, kirim, chiqim kitobdan; faqat kassa so‘rovlari ketadi; storno tugmasi yo‘q', async () => {
    och();
    const q = raqam(await screen.findByTestId('kassir-qoldiq'));
    for (const x of ['Kassadahozir1500', 'Kunboshida1000', 'Bugunkirim700', 'Bugunchiqim200']) expect(q).toContain(x);
    expect(screen.getByText('Aliyev A.: avans')).toBeTruthy();
    expect(soro.map((x) => x.soro)).toEqual(['bux_kassa_kitob_v1']);
    expect(screen.queryByText(/storno/i)).toBeNull(); expect(screen.queryByText('Sizdan kutilmoqda')).toBeNull();
  });
  it('chiqim: tugma, summa va maqsad, yozish; ism asosga tushadi; order darrov ko‘rinadi va bosmaga diskka yozmay chiqadi', async () => {
    och(); fireEvent.click(await screen.findByRole('button', { name: 'Chiqim' }));
    const f = await screen.findByTestId('kassir-order');
    fireEvent.change(within(f).getByLabelText('Summa'), { target: { value: '150' } });
    fireEvent.click(within(f).getByRole('radio', { name: 'Ish haqi' }));
    fireEvent.change(within(f).getByLabelText('Kimga'), { target: { value: 'ali' } });
    fireEvent.click(within(within(f).getByTestId('kim-taklif')).getByRole('button', { name: /Aliyev A\./ }));
    fireEvent.click(within(f).getByRole('button', { name: 'Chiqimni yozish' }));
    const k = await screen.findByTestId('kassa-korinish');
    expect(yozuv).toHaveLength(1);
    expect(yozuv[0]).toMatchObject({ amal: 'bux_kassa_yoz_v1', kompaniya_id: 1, tur: 'chiqim', sana: B, summa: 150, qarshi: '6710', kontragent_id: null, shartnoma_id: null, asos: 'Aliyev A.' });
    fireEvent.click(within(k).getByRole('button', { name: /Excel/ }));
    await waitFor(() => expect(chop).toHaveBeenCalledTimes(1));
    expect(chop.mock.calls[0][0]).toMatchObject({ kompaniyaId: 1, hujjat: 'KASSA_ORDER' }); expect(chop.mock.calls[0][0].disk).toBeUndefined();
  });
  it('kirim: kontragent nomi to‘liq yozilsa o‘zi bog‘lanadi, tanlanmasa ogohlantiriladi', async () => {
    och(); fireEvent.click(await screen.findByRole('button', { name: 'Kirim' }));
    const f = await screen.findByTestId('kassir-order');
    fireEvent.click(within(f).getByRole('radio', { name: 'Mijozdan tushum' })); expect(within(f).getByText(/kontragentni tanlang/)).toBeTruthy();
    expect((within(f).getByRole('button', { name: 'Kirimni yozish' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(within(f).getByLabelText('Kimdan'), { target: { value: 'mijoz mchj' } }); expect(within(f).queryByText(/kontragentni tanlang/)).toBeNull();
    fireEvent.change(within(f).getByLabelText('Summa'), { target: { value: '5' } }); fireEvent.click(within(f).getByRole('button', { name: 'Kirimni yozish' }));
    await waitFor(() => expect(yozuv[0]).toMatchObject({ tur: 'kirim', kontragent_id: 5, qarshi: '4010', asos: null }));
  });
  it('takror: tasdiqsiz yozilmaydi; tasdiqda o‘sha operation_id; kassa yetmasa sababi aytiladi', async () => {
    let rozi = false; sinovUlagichOrnat({ tasdiq: () => rozi });
    yozJavob = (n) => (yozuv[n - 1].tasdiq ? { ok: true, id: 3, raqam: 3 } : { ok: false, code: 'DUBLIKAT_OGOH', hujjatlar: [], boshqa_yozuv: true });
    och(); fireEvent.click(await screen.findByRole('button', { name: 'Chiqim' }));
    const f = await screen.findByTestId('kassir-order'); const tugma = () => within(f).getByRole('button', { name: 'Chiqimni yozish' });
    fireEvent.change(within(f).getByLabelText('Summa'), { target: { value: '50' } }); fireEvent.click(within(f).getByRole('radio', { name: 'Ish haqi' }));
    fireEvent.click(tugma()); await waitFor(() => expect((tugma() as HTMLButtonElement).disabled).toBe(false)); expect(yozuv).toHaveLength(1);
    yozJavob = () => ({ ok: false, code: 'KASSA_MANFIY', hisob: '5010', sana: B, mavjud: 1500, summa: 50 });
    fireEvent.click(tugma()); expect((await within(f).findByRole('alert')).textContent).toMatch(/mablag‘ yetmaydi/);
    rozi = true; yozJavob = (n) => (yozuv[n - 1].tasdiq ? { ok: true, id: 9, raqam: 3 } : { ok: false, code: 'DUBLIKAT_OGOH', hujjatlar: [], boshqa_yozuv: true });
    fireEvent.click(tugma()); await waitFor(() => expect(yozuv.at(-1)!.tasdiq).toBe(true));
    expect(new Set(yozuv.map((x) => x.operation_id)).size).toBe(1);
  });
  it('xato — qayta urinish, 0 ko‘rsatilmaydi; o‘z topshiriqlari havola bilan; faqat ko‘rish ruxsatida tugma yo‘q', async () => {
    kitobXato = true; ishlar = { jami: 1, qatorlar: [{ tur: 'yuklash', manba_jadval: 't2_topshiriq', manba_id: 4, obyekt_id: null, sarlavha: 'Kassa sanog‘i', kimdan: null, muddat: null, holat: 'yuborildi', amallar: ['ochish'], summa: null, yaratilgan: '', kechikkan: false, oqilmagan: false, bildirishnoma_idlar: [] }] };
    kont.k.joriy.permissions = ['company.read', 'cash.read'];
    och(); const xato = await screen.findByRole('alert'); expect(screen.queryByTestId('kassir-qoldiq')).toBeNull();
    expect((await screen.findByRole('link', { name: /Kassa sanog‘i/ })).getAttribute('href')).toBe('/admin/topshiriqlar');
    kitobXato = false; fireEvent.click(within(xato).getByRole('button', { name: 'Qayta urinish' }));
    await screen.findByTestId('kassir-qoldiq'); expect(screen.queryByRole('button', { name: 'Kirim' })).toBeNull();
  });
  it('kassa daftari: kun bosilsa shu kun orderlari, oldingi oy alohida so‘raladi', async () => {
    och(); const d = await screen.findByTestId('kassir-daftar');
    fireEvent.click(within(d).getByRole('button', { name: B.split('-').reverse().join('.') })); expect(within(d).getByText('Mijoz MChJ')).toBeTruthy();
    fireEvent.click(within(d).getByRole('button', { name: 'Oldingi oy' })); await waitFor(() => expect(soro).toHaveLength(2));
    expect(String(soro[1].dan) < B.slice(0, 7)).toBe(true); expect(String(soro[1].dan)).toMatch(/-01$/);
  });
});
