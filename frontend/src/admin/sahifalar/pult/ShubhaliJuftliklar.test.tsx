import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const m = vi.hoisted(() => ({ matnSora: vi.fn() }));
vi.mock('../../../umumiy/ui/Tasdiq', () => ({ matnSora: m.matnSora, tasdiqSora: vi.fn() }));
import { ShubhaliJuftliklar, kochadiganlar } from './ShubhaliJuftliklar';
import { boshqaruvNatija, boshqaruvOqi } from '../../../api/t2-boshqaruv';

const A = { id: 41, ism: 'Sinov Odam', yaratildi: '2026-10-01T00:00:00Z', telefon: '+998 ** *** 11 22', telefon_tasdiqlangan: true, usullar: ['telegram'], kompaniya_soni: 2, baho_ortacha: 4.8, baho_soni: 12, superadmin: false };
const B = { id: 57, ism: 'Odam Sinov', yaratildi: '2026-12-20T00:00:00Z', telefon: null, usullar: ['email'], kompaniya_soni: 0, baho_ortacha: null, baho_soni: 0, superadmin: false };
const ROYXAT = { ok: true, jami: 1, qatorlar: [{ a: A, b: B, belgilar: ['telefon_toqnash', 'yangi_noma_lum'], kuch: 'kuchli' }], birlashtirilgan: [] as unknown[] };
const SINOV = { ok: true, dry_run: true, azoliklar: [{ kompaniya_id: 3, rol: 'usta' }], rad: [], domenlar: { logistika: { kochdi: { 't2_yb_bron.tashuvchi_id': 4, 't2_yb_baho.kimdan_id': 2 }, qoldi: { 't2_yb_mashina.tashuvchi_id': 3 }, rad: [] } }, ozini_baholagan: 1, qaytarish_muddati: '2027-01-22T00:00:00Z' };

let post: Record<string, unknown>[] = [];
const server = (oqi: unknown, yoz: (so: Record<string, unknown>) => unknown = () => ({ ok: true, natija: SINOV })) => {
  post = [];
  vi.stubGlobal('fetch', vi.fn(async (_u: string, i?: RequestInit) => {
    if (!i?.body) return { json: async () => oqi };
    const so = JSON.parse(String(i.body)) as Record<string, unknown>; post.push(so);
    return { json: async () => yoz(so) };
  }));
};
beforeEach(() => { m.matnSora.mockResolvedValue('Telegram bir xil'); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe('Shubhali juftliklar', () => {
  it('sabab odam tilida, ikkala akkaunt xulosasi; sukutda eski akkaunt asosiy', async () => {
    server({ ok: true, natija: ROYXAT });
    render(<ShubhaliJuftliklar />);
    const j = await screen.findByTestId('juftlik-41-57');
    expect(j.textContent).toMatch(/telefonini o‘ziniki deb tasdiqladi/);
    expect(j.textContent).toMatch(/Boshqa belgi/);
    expect(j.textContent).not.toMatch(/telefon_toqnash|yangi_noma_lum/);
    expect(within(screen.getByTestId('akkaunt-41')).getByRole('radio')).toHaveProperty('checked', true);
    expect(screen.getByTestId('akkaunt-57').textContent).toMatch(/baholanmagan/);
  });

  it('birlashtirish: avval SINOV (dry_run), natija ko‘rinadi, tasdiqdan keyin haqiqiy; bir xil tanlov va sabab', async () => {
    server({ ok: true, natija: ROYXAT });
    render(<ShubhaliJuftliklar />);
    fireEvent.click(await screen.findByRole('button', { name: /Bir odam — birlashtirish/ }));
    const s = await screen.findByTestId('sinov-41-57');
    expect(post).toHaveLength(1);
    expect(post[0]).toMatchObject({ amal: 'akkaunt_birlashtir', asosiy_id: 41, ikkinchi_id: 57, dry_run: true });
    expect(s.textContent).toMatch(/Reyslar va haydovchi profili: 4/);
    expect(s.textContent).toMatch(/3 ta yozuv ikkinchi akkauntda qoladi/);
    expect(s.textContent).toMatch(/Orada qilingan yangi ishlar asosiy akkauntda qoladi/);
    expect(within(screen.getByTestId('akkaunt-57')).getByRole('radio')).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', { name: /Birlashtirishni tasdiqlash/ }));
    await waitFor(() => expect(post).toHaveLength(2));
    expect(post[1]).toMatchObject({ asosiy_id: 41, ikkinchi_id: 57, dry_run: false, sabab: 'Telegram bir xil' });
    expect(post[1].operation_id).not.toBe(post[0].operation_id);
  });

  it('to‘siq bo‘lsa: har biri odam tilida, tasdiqlash tugmasi yo‘q; begona kod xom ko‘rinmaydi', async () => {
    server({ ok: true, natija: ROYXAT }, () => ({ ok: true, natija: { ...SINOV, qaytarish_muddati: null, rad: [{ kod: 'AZOLIK_IKKALASIDA', domen: 'platforma', soni: 1, kompaniya_id: 9 }, { kod: 'SINOV_BONUS', domen: 'pul', soni: 1 }, { kod: 'YANGI_KOD', domen: 'kadr', soni: 2 }] } }));
    render(<ShubhaliJuftliklar />);
    fireEvent.click(await screen.findByRole('button', { name: /Bir odam — birlashtirish/ }));
    const x = await screen.findByTestId('tosiq-41-57');
    expect(x.textContent).toMatch(/#9 kompaniyada/); expect(x.textContent).toMatch(/sinov bonusini/); expect(x.textContent).toMatch(/platforma egasi hal qiladi/); expect(x.textContent).toMatch(/Boshqa to‘siq bor \(2 ta\)/);
    expect(x.textContent).not.toMatch(/AZOLIK|YANGI_KOD/);
    expect(screen.queryByRole('button', { name: /Birlashtirishni tasdiqlash/ })).toBeNull();
    fireEvent.click(within(x).getByRole('button', { name: /Yopish/ }));
    expect(await screen.findByRole('button', { name: /Bir odam — birlashtirish/ })).toBeTruthy();
    expect(post).toHaveLength(1);
  });

  it('sabab yozilmasa hech narsa yuborilmaydi; superadmin akkauntida birlashtirish yopiq', async () => {
    m.matnSora.mockResolvedValue('');
    server({ ok: true, natija: { ...ROYXAT, qatorlar: [{ a: { ...A, superadmin: true }, b: B, belgilar: ['email'], kuch: 'orta' }] } });
    render(<ShubhaliJuftliklar />);
    expect(((await screen.findByRole('button', { name: /Bir odam — birlashtirish/ })) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /Boshqa odam — belgilash/ }));
    await waitFor(() => expect(m.matnSora).toHaveBeenCalled());
    expect(post).toHaveLength(0);
  });

  it('server funksiyasi yo‘q: ochiq aytiladi; faqat { ok: true }: xato, sahifa yiqilmaydi', async () => {
    server({ ok: false, code: 'FUNKSIYA_YOQ', error: 'x' });
    render(<ShubhaliJuftliklar />);
    expect((await screen.findByTestId('juftlik-yoq')).textContent).toMatch(/hali yoqilmagan/);
    cleanup();
    server({ ok: true });
    render(<ShubhaliJuftliklar />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/Noto‘g‘ri javob/);
    expect((await boshqaruvOqi('akkaunt_juftlik')).ok).toBe(false);
  });

  it('boshqaruvNatija: faqat { ok: true } muvaffaqiyat deb olinmaydi; bazaning rad kodi odam tilida', async () => {
    server({}, () => ({ ok: true }));
    expect(await boshqaruvNatija('akkaunt_birlashtir', {})).toEqual({ ok: false, error: 'Noto‘g‘ri javob' });
    server({}, () => ({ ok: false, code: 'SUPERADMIN_HISOB' }));
    expect(await boshqaruvNatija('akkaunt_birlashtir', {})).toMatchObject({ ok: false, code: 'SUPERADMIN_HISOB', error: 'Platforma superadmini akkaunti birlashtirilmaydi.' });
  });

  it('kochadiganlar: texnik nom ko‘rinmaydi, guruhlanadi', () => {
    expect(kochadiganlar({ logistika: { kochdi: { 't2_yb_bron.tashuvchi_id': 2, 't2_yb_mashina.tashuvchi_id': 1, 't2_yb_baho.bekor_vaqt': 1 } }, bozor: { kochdi: { 't2_reyting_baho.kimga_id': 5 } }, platforma: { kochdi: { 't2_azolik.foydalanuvchi_id': 2 } }, yangi_domen: { kochdi: { 't2_nimadir.x': 1 } } }))
      .toEqual([['Reyslar va haydovchi profili', 3], ['Baholar', 5], ['Boshqa yozuvlar', 1]]);
    expect(kochadiganlar(undefined)).toEqual([]);
  });
});
