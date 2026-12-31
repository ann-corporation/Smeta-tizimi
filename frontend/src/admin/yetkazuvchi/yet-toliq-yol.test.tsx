// @vitest-environment jsdom
/** Yetkazuvchi yo'li boshidan oxirigacha bitta sahifada: bo'sh holat → prays → so'rov → taklif → buyurtma → jo'natish → nakladnaya → qabul (kam) → hisob → qarz. Server javoblari soxta va holatli; ma'lumot sintetik. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PraysKirim, PraysQator } from '../../api/t2-yetkazuvchi';

type B = { id: number; holat: string; versiya: number; izoh: string | null; olish: Record<string, unknown>; qabul: number | null };
const db = vi.hoisted(() => ({ prays: [] as unknown[], elonlar: [] as Array<Record<string, unknown>>, sorov: false, taklif: null as null | Record<string, unknown>, buyurtma: null as null | Record<string, unknown>, profilToliq: false }));
const m = vi.hoisted(() => ({ toast: vi.fn(), elonSaqla: vi.fn(), taklifBer: vi.fn() }));
const buy = () => db.buyurtma as unknown as B | null;

vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../test02/KompaniyaTanlov', () => { const joriy = { id: 7, nom: 'Yetkazuvchi Sinov' }; return { useKompaniya: () => ({ joriy }) }; });
vi.mock('../../api/kompaniya-profil-yuklovchi', () => ({ kompaniyaProfilOl: async () => ({ id: 7, nom: 'Yetkazuvchi Sinov', toliq_nom: null, inn: db.profilToliq ? '300000001' : null, bank: db.profilToliq ? 'Sinov bank' : null, hisob_raqam: db.profilToliq ? '20208000000000000001' : null, mfo: null, manzil: null, telefon: null }) }));
vi.mock('../../api/t2-yetkazuvchi', async (a) => ({
  ...(await a<typeof import('../../api/t2-yetkazuvchi')>()),
  praysOl: async () => ({ ok: true, qatorlar: [...db.prays] as PraysQator[] }),
  praysSaqla: async (_k: number, qs: PraysKirim[]) => { for (const q of qs) db.prays.push({ id: db.prays.length + 1, ...q }); return { ok: true, soni: qs.length, ozgardi: qs.length }; },
  rekvizitOl: async () => ({ ok: true, xaridor: { nom: 'Xaridor Sinov', toliq_nom: null, inn: '300000002', manzil: null }, tolov_sharti: '10 kunda', valyuta: 'UZS' }),
  qabulQarziOl: async () => ({ ok: true, toliq: true, qatorlar: buy()?.holat === 'qisman' ? [{ buyurtma_id: 49, xaridor_kompaniya_id: 3, xaridor_nom: 'Xaridor Sinov', holat: 'qisman', yaratildi: '2026-12-20T00:00:00Z', qqs_foiz: 12, yetkazish_narx: null, valyuta: 'UZS', tolov_sharti: '10 kunda', qabul_yozilgan: true, qabul: [{ miqdor: buy()!.qabul, narx: 1000 }] }] : [] }),
}));
vi.mock('../../api/t2-bozor', async (a) => ({ ...(await a<typeof import('../../api/t2-bozor')>()), bzKabinet: async () => ({ ok: true, natija: { elonlar: [...db.elonlar], takliflar: [], buyurtmalar: [] } }), bzElonSaqla: m.elonSaqla }));
const SOROV = { id: 5, raqam: null, nom: 'Beton kerak', tur: 'material', effektiv_holat: 'elon', holat: 'elon', muddat: null, egasi_kompaniya_id: 3, egasi_nom: 'Xaridor Sinov', qator_soni: 1 };
vi.mock('../../api/t2-tender', async (a) => ({
  ...(await a<typeof import('../../api/t2-tender')>()),
  tenderRoyxatOl: async (p: { yonalish: string }) => ({ ok: true, natija: { qatorlar: p.yonalish === 'menga' && db.sorov ? [{ ...SOROV, mening_taklifim: db.taklif }] : [], keyingi_id: null } }),
  tenderTafsilotOl: async () => ({ ok: true, natija: { rfq: { id: 5, nom: 'Beton kerak', raqam: null, valyuta: 'UZS', qqs_foiz: 12, tolov_sharti: null, izoh: null, muddat: null }, ruxsat: { taklif: true }, qatorlar: [{ id: 50, nom: 'Бетон М300', birlik: 'м3', miqdor: 180, talab_sana: null, yetkazish_joyi: 'Obyekt 1', spets: null }], takliflar: [] } }),
  tenderTaklifBer: m.taklifBer,
}));
vi.mock('../../api/t2-buyurtma', async (a) => ({
  ...(await a<typeof import('../../api/t2-buyurtma')>()),
  buyurtmalarOl: async () => ({ ok: true, qatorlar: db.buyurtma ? [{ ...db.buyurtma, tur: 'material', xaridor_kompaniya_id: 3, ijrochi_kompaniya_id: 7, qator_soni: 1, summa_nds_siz: null }] : [], keyingi_id: null }),
  buyurtmaTafsilotOl: async () => ({ ok: true, tomon: 'ijrochi', buyurtma: { ...db.buyurtma, qqs_foiz: 12, yetkazish_narx: null, shart: { manzil: 'Obyekt 1' } }, qatorlar: [{ id: 1, nom: 'Beton M300', birlik: 'м3', miqdor: 180, narx: 1000, qabul_miqdor: buy()!.qabul, qabul_holat: buy()!.qabul == null ? null : 'kam' }] }),
  buyurtmaOlishYoz: async (_k: number, p: { olish: Record<string, unknown> }) => { buy()!.olish = p.olish; buy()!.versiya++; return { ok: true, versiya: buy()!.versiya }; },
  buyurtmaOtish: async (_k: number, p: { holat: string; kutilganVersiya: number; izoh?: string }) => {
    const b = buy()!;
    if (p.kutilganVersiya !== b.versiya) return { ok: false, code: 'VERSIYA_ESKI', error: 'eski' };
    if (p.holat === 'tayyor' && !b.olish.manzil) return { ok: false, code: 'OLISH_KERAK', error: 'olish' };
    b.holat = p.holat; b.versiya++; if (p.izoh) b.izoh = p.izoh;
    return { ok: true, versiya: b.versiya };
  },
  buyurtmaTolovHolatiOl: async () => ({ ok: true, qatorlar: [] }),
}));
vi.mock('../../api/t2-tomon', async (a) => ({ ...(await a<typeof import('../../api/t2-tomon')>()), aloqalarOl: async () => ({ ok: true, natija: [] }) }));

import YetkazuvchiBugun from './YetkazuvchiBugun';

beforeEach(() => {
  Object.assign(db, { prays: [], elonlar: [], sorov: false, taklif: null, buyurtma: null, profilToliq: false });
  m.toast.mockReset();
  m.elonSaqla.mockReset().mockImplementation(async (d: Record<string, unknown>) => { db.elonlar = [{ id: 77, ...d }]; return { ok: true, natija: { id: 77, holat: 'faol' } }; });
  m.taklifBer.mockReset().mockImplementation(async () => { db.taklif = { id: 1, holat: 'berildi', versiya: 1, raund: 1 }; return { ok: true }; });
});
afterEach(cleanup);

const bos = (nom: string | RegExp) => fireEvent.click(screen.getByRole('button', { name: nom }));
const tab = (nom: RegExp) => fireEvent.click(screen.getByRole('tab', { name: nom }));
const belgi = (k: string) => screen.getByTestId(`qadam-${k}`).getAttribute('data-holat');

describe('yetkazuvchi: birinchi ekrandan tayyor hujjatgacha', () => {
  it('butun yo‘l bitta sahifada, boshi berk joysiz', async () => {
    render(<MemoryRouter initialEntries={['/admin/yetkazuvchi']}><YetkazuvchiBugun /></MemoryRouter>);
    /* 1. Yangi yetkazuvchi: tartibli birinchi qadamlar, rekvizitga havola. */
    await waitFor(() => expect(['rekvizit', 'prays', 'taklif', 'jonatish', 'qarz'].map(belgi)).toEqual(Array(5).fill('kutmoqda')));
    expect(within(screen.getByTestId('qadam-rekvizit')).getByRole('link').getAttribute('href')).toBe('/admin/kompaniya');

    /* 2. Prays-list. */
    fireEvent.click(within(screen.getByTestId('qadam-prays')).getByRole('link'));
    fireEvent.change(await screen.findByLabelText('Excel’dan qo‘yish', { selector: 'textarea' }), { target: { value: 'Nomi\tBirlik\tNarx\nBeton M300\tм3\t1000' } });
    db.profilToliq = true;
    bos('Saqlash (1 ta)');
    await waitFor(() => expect([belgi('prays'), belgi('rekvizit')]).toEqual(['bajarildi', 'bajarildi']));

    /* 3. Bozorga chiqarish: bir bosishda emas — tasdiq; QQS noma'lum bo'lsa tanlanadi. */
    fireEvent.click(await screen.findByRole('button', { name: 'Bozorga e’lon berish' }));
    const tasdiq = await screen.findByTestId('elon-tasdiq-1');
    expect(tasdiq.textContent).toContain('Beton M300');
    expect(m.elonSaqla).not.toHaveBeenCalled();
    expect((within(tasdiq).getByRole('button', { name: 'Tasdiqlash va chiqarish' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(tasdiq).getByRole('radio', { name: /Ha, narxga QQS/ }));
    fireEvent.click(within(tasdiq).getByRole('button', { name: 'Tasdiqlash va chiqarish' }));
    expect(await screen.findByText('Bozorda')).toBeTruthy();
    expect(m.elonSaqla.mock.calls[0][0]).toMatchObject({ sarlavha: 'Beton M300', birlik: 'м3', narx_qqs_siz: 1000, qqs_bor: true });

    /* 4. So'rov keldi: narx prays-listdan taklif qilinadi, o'zi yuborilmaydi. */
    db.sorov = true;
    bos('Yangilash'); tab(/So‘rovlar/);
    fireEvent.click(await screen.findByRole('button', { name: 'Narx berish' }));
    await screen.findByDisplayValue(/^1\s?000$/);
    expect(screen.getByTestId('narx-manba-50').textContent).toContain('Prays-listingizdan');
    expect(m.taklifBer).not.toHaveBeenCalled();
    bos('Taklif yuborish');
    await waitFor(() => expect(belgi('taklif')).toBe('bajarildi'));
    expect(m.taklifBer.mock.calls[0][1]).toMatchObject({ qatorlar: [{ rfq_qator_id: 50, narx: 1000 }] });

    /* 5. Xaridor tanladi → buyurtma: qabul → bajarish → tayyor (olib ketish joyi) → yuk xati bilan jo'natish. */
    db.taklif = { ...db.taklif, holat: 'golib' };
    db.buyurtma = { id: 49, holat: 'yuborildi', versiya: 1, izoh: null, olish: {}, qabul: null };
    bos('Yangilash'); tab(/^Buyurtma/);
    fireEvent.click(await screen.findByRole('button', { name: 'Qabul qilish' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Bajarishni boshlash' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tayyor' }));
    fireEvent.change(await screen.findByLabelText('Qayerdan olib ketiladi (ombor, manzil)', { selector: 'input' }), { target: { value: 'Zavod ombori' } });
    bos('Saqlash va tayyor');
    fireEvent.click(await screen.findByRole('button', { name: 'Yuk xati bilan jo‘natdim' }));
    fireEvent.change(await screen.findByLabelText('Yuk xati №'), { target: { value: '15' } });
    fireEvent.change(screen.getByLabelText('Transport (davlat raqami)'), { target: { value: '01 A 123 BC' } });
    fireEvent.change(screen.getByLabelText('Haydovchi (F.I.Sh.)'), { target: { value: 'Sinov Haydovchi' } });
    fireEvent.change(screen.getByLabelText('Jo‘natilgan miqdor: Beton M300'), { target: { value: '175' } });
    expect(screen.getByRole('status').textContent).toContain('kam jo‘natilyapti');
    bos('Jo‘natildi deb belgilash');
    await waitFor(() => expect(belgi('jonatish')).toBe('bajarildi'));

    /* 6. Nakladnaya jo'natishda yozilganidan to'ladi. */
    tab(/Jo‘natdim/);
    expect((await screen.findByTestId('keyingi-49')).textContent).toContain('xaridor qabul qilishini kuting');
    bos('Yuk xati');
    const yukXati = await screen.findByTestId('rasmiy-hujjat');
    await waitFor(() => expect(yukXati.textContent).toContain('300000002'));
    for (const x of ['Товарная накладная № 15', '01 A 123 BC', 'Sinov Haydovchi', '175']) expect(yukXati.textContent).toContain(x);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('rasmiy-hujjat')).toBeNull();

    /* 7. Xaridor kam qabul qildi: qoldiq uchun keyingi qadam aniq; hisob — bank, STIR, QQS va farq ogohlantirishi bilan. */
    Object.assign(db.buyurtma!, { holat: 'qisman', qabul: 172 });
    bos('Yangilash'); tab(/Qabul qilingan/);
    expect((await screen.findByTestId('keyingi-49')).textContent).toContain('yangi buyurtma so‘rang');
    bos('To‘lov hisobi');
    const hisob = await screen.findByTestId('rasmiy-hujjat');
    await waitFor(() => expect(hisob.textContent).toContain('20208000000000000001'));
    for (const x of ['Счёт на оплату № 49', 'ОБРАЗЕЦ (намуна)', 'НДС 12%', '10 kunda']) expect(hisob.textContent).toContain(x);
    expect(within(hisob).getByRole('alert').textContent).toContain('qabul qilingan miqdordan chiqdi');
    /* Hisob summasi qarz bilan bir xil: 172 × 1000 + 12%. */
    expect(within(hisob).getByTestId('hujjat-jami').textContent!.replace(/[\s\u00a0\u202f]/g, '')).toContain('192640');
    expect(within(hisob).queryByText(/Rekvizit to‘liq emas/)).toBeNull();
    fireEvent.click(within(hisob).getByRole('button', { name: 'Yopish' }));

    /* 8. Qarz: qabul qilingan miqdor bo'yicha (172 × 1000 + 12%), to'langan noma'lum — qoldiq ham; solishtirma shakli. */
    tab(/^Qarz/);
    const g = await screen.findByTestId('solishtirma-3|UZS');
    expect(g.textContent!.replace(/[\s\u00a0\u202f]/g, '')).toContain('192640');
    expect(g.textContent).toContain('Qoldiq: noma’lum');
    fireEvent.click(within(g).getByRole('button', { name: 'Solishtirma shakli' }));
    const akt = await screen.findByTestId('solishtirma-akti');
    await waitFor(() => expect(akt.textContent).toContain('300000002'));
    for (const x of ['Акт сверки взаимных расчётов', 'ОБРАЗЕЦ (намуна)', 'Оплачено (по данным покупателя): не указано', 'заказ № 49']) expect(akt.textContent).toContain(x);
    /* Hamma qadam bajarildi — boshlang'ich kartasi yo'qoladi. */
    expect(screen.queryByTestId('yet-birinchi-qadamlar')).toBeNull();
  });

  it('uch savol tugmasi AI oynasini tayyor savol bilan ochadi', async () => {
    const f = vi.fn();
    window.addEventListener('ai:ochish', f);
    render(<MemoryRouter><YetkazuvchiBugun /></MemoryRouter>);
    for (const s of ['Bugun nima jo‘natishim kerak?', 'Kim menga to‘lamagan?', 'Menga qaysi so‘rovlar keldi?']) bos(s);
    window.removeEventListener('ai:ochish', f);
    expect(f.mock.calls.map((c) => (c[0] as CustomEvent<{ savol: string }>).detail.savol)).toEqual(['Bugun nima jo‘natishim kerak?', 'Kim menga to‘lamagan?', 'Menga qaysi so‘rovlar keldi?']);
  });

  it('rad etilgan va bekor qilingan buyurtma yo‘qolib qolmaydi; havola kerakli qadamni ochadi', async () => {
    db.buyurtma = { id: 49, holat: 'bekor', versiya: 2, izoh: null, olish: {}, qabul: null };
    render(<MemoryRouter initialEntries={['/admin/yetkazuvchi?qadam=buyurtma']}><YetkazuvchiBugun /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Rad etilgan va bekor qilingan: 1' }));
    expect((await screen.findByTestId('keyingi-49')).textContent).toContain('hech narsa jo‘natmang');
  });
});
