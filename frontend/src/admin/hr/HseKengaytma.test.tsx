import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const m = vi.hoisted(() => ({ siz: vi.fn(), naryadAmal: vi.fn(), hodisa: vi.fn() }));
vi.mock('../../api/t2-hse', async (orig) => ({ ...(await orig<typeof import('../../api/t2-hse')>()), hseSizYoz: m.siz, hseNaryadAmal: m.naryadAmal, hseHodisaYoz: m.hodisa }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));

import { HseKengaytma, type HseBolim } from './HseKengaytma';
import type { HseKengaytma as Data } from '../../lib/hse/kengaytma';
import { hseChoraDan } from '../../lib/nuqson/royxat';
import { hseBilanBirlashtir } from '../../api/t2-nuqson-royxat';

const guv = (id: number, kadrId: number, tur: string, amalGacha: string | null) => ({ id, kadrId, tur, raqam: null, berilgan: null, amalGacha, guruh: null, tashkilot: null, bekor: false });
const data = (): Data => ({
  bugun: '2026-12-22', takroriyDavrOy: null, obyektlar: [{ id: 1, nom: 'A' }], tabelBor: true, keldi: [10, 11],
  odamlar: [{ kadrId: 10, ism: 'Aliyev A.', lavozim: 'Montajchi', obyektlar: [1] }, { kadrId: 11, ism: 'Botirov B.', lavozim: null, obyektlar: [1] }],
  instruktaj: [10, 11].flatMap((k) => [{ kadrId: k, tur: 'kirish' as const, obyektId: 1, sana: '2026-12-01' }, { kadrId: k, tur: 'birlamchi' as const, obyektId: 1, sana: '2026-12-01' }]),
  guvohnomalar: [guv(1, 10, 'tibbiy', '2027-06-01'), guv(2, 10, 'mm_bilim', '2027-06-01'), guv(3, 11, 'tibbiy', '2026-12-20'), guv(4, 11, 'mm_bilim', '2027-06-01')],
  siz: [], hodisalar: [], choralar: [],
  naryadlar: [{ id: 5, obyektId: 1, raqam: 'НД-2026-001', ishTuri: 'qazish', ishNomi: 'Transheya', ishJoyi: 'Shimol', xavf: null, dan: '2026-12-20', gacha: '2026-12-30', beruvchi: 'B', rahbar: 'R', ishlabChiqaruvchi: 'P',
    choralar: [{ kod: null, matn: 'Ограждение', bajarildi: false }], uzaytirish: [], holat: 'ochiq', yopildi: null, yopishIzoh: null, versiya: 1, azolar: [{ kadrId: 10, faol: true }] }],
});
const qayta = vi.fn(async () => {});
const chiz = (bolim: HseBolim, q: { data?: Data | null; qollanmagan?: boolean; xato?: string | null } = {}) => render(
  <HseKengaytma kid={1} kompaniyaNom="Namuna" bolim={bolim} obyektId={1} obyektNomi="A" data={q.data === undefined ? data() : q.data} qollanmagan={!!q.qollanmagan} xato={q.xato ?? null} qayta={qayta} />);
beforeEach(() => { vi.clearAllMocks(); globalThis.localStorage?.clear(); });

describe('HseKengaytma', () => {
  it('baza yoqilmagan: sababi aytiladi, forma yo‘q (yiqilmaydi)', () => {
    chiz('naryad', { data: null, qollanmagan: true, xato: 'PGRST202' });
    expect(screen.getByTestId('keng-qollanmagan').textContent).toContain('yoqilmagan');
    expect(screen.queryByRole('button', { name: 'Yangi naryad-dopusk' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('«Bugun»: ochiq naryad va tibbiy ko‘rigi o‘tgan ishchi sababi bilan', () => {
    chiz('bugun');
    expect(screen.getByTestId('bugun-naryad').textContent).toContain('НД-2026-001');
    const o = screen.getByTestId('bugun-odam').textContent ?? '';
    expect(o).toContain('Botirov B.'); expect(o).toContain('2026-12-20'); expect(o).not.toContain('Aliyev');
  });
  it('tabel belgilanmagan bo‘lsa «hammasi joyida» demaydi', () => {
    chiz('bugun', { data: { ...data(), tabelBor: false, keldi: [] } });
    expect(screen.getByTestId('tabel-yoq')).toBeTruthy();
    expect(screen.getByTestId('bugun-odam').textContent).not.toContain('Kelganlarning hammasida');
  });
  it('brigadaga qo‘shish: muddati o‘tgan xodim — sabab ko‘rinadi, tugma o‘chiq', () => {
    chiz('naryad');
    const karta = screen.getByTestId('naryad-karta');
    fireEvent.change(within(karta).getByLabelText('Brigadaga qo‘shish'), { target: { value: '11' } });
    expect(karta.textContent).toContain('muddati 2026-12-20 da tugaydi');
    expect((within(karta).getByRole('button', { name: 'Qo‘shish' }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('ikki marta bosish: chora bitta operation_id bilan ketadi', async () => {
    let hal: (v: unknown) => void = () => {};
    m.naryadAmal.mockReturnValue(new Promise((r) => { hal = r; }));
    chiz('naryad');
    const c = screen.getByLabelText('Ограждение');
    fireEvent.click(c); fireEvent.click(c);
    expect(m.naryadAmal).toHaveBeenCalledTimes(1);
    expect(m.naryadAmal.mock.calls[0].slice(2)).toEqual([5, 'chora', { bajarildi: [true] }]);
    hal({ ok: true });
    await waitFor(() => expect(qayta).toHaveBeenCalled());
  });
  it('СИЗ: xodim imzosi oldindan belgilanmaydi va xodim almashsa bekor bo‘ladi', () => {
    chiz('siz');
    const imzo = screen.getByLabelText('Xodim kartochkaga imzo qo‘ydi') as HTMLInputElement;
    expect(imzo.checked).toBe(false);
    fireEvent.click(imzo);
    expect(imzo.checked).toBe(true);
    fireEvent.change(screen.getByLabelText('Xodim'), { target: { value: '11' } });
    expect(imzo.checked).toBe(false);
  });
  it('hodisa: bir nechta jabrlanuvchi, ism bo‘yicha xodimga bog‘lanadi', async () => {
    m.hodisa.mockResolvedValue({ ok: true, id: 9 });
    const d = data();
    d.hodisalar = [{ id: 9, obyektId: 1, raqam: 'Н1-2026-001', turi: 'baxtsiz', sana: '2026-12-20', soat: null, joy: 'Xandaq', hodisaTuri: 'tuproq_qulashi', ogirlik: null, tavsif: null,
      jabrlanuvchilar: [{ ism: 'Aliyev A.', kadrId: 10, lavozim: 'Montajchi', tashxis: 'Lat', buzilish: null }], guvohlar: [], sabablar: [], sababIzoh: null, buzilganTalab: null, javobgarlar: [], komissiya: [], mast: null, uskuna: null, holat: 'tergov', versiya: 2 }];
    chiz('hodisa', { data: d });
    fireEvent.click(within(screen.getByTestId('hodisa-qator')).getByRole('button'));
    fireEvent.change(screen.getByLabelText(/^Jabrlanuvchilar/), { target: { value: 'Aliyev A., Montajchi, Lat\nNoma’lum N.' } });
    expect((screen.getByRole('button', { name: 'Tergovni yopish' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(m.hodisa).toHaveBeenCalledTimes(1));
    const [, , id, versiya, h] = m.hodisa.mock.calls[0];
    expect([id, versiya]).toEqual([9, 2]);
    expect(h.jabrlanuvchilar).toEqual([{ ism: 'Aliyev A.', kadr_id: 10, lavozim: 'Montajchi', tashxis: 'Lat' }, { ism: 'Noma’lum N.' }]);
    expect(h.mast).toBeNull();
  });
});

describe('HSE choralari umumiy kamchilik ro‘yxatida', () => {
  it('chora -> kamchilik; o‘qilmasa yetishmagan manba aytiladi', () => {
    const k = hseChoraDan({ id: 3, obyektId: null, manba: 'hodisa', hodisaId: 9, naryadId: null, matn: 'To‘siq', masul: 'Usta', masulKadrId: null, muddat: '2026-12-25', holat: 'ochiq', bajarildiSana: null, izoh: null }, 1);
    expect(k).toMatchObject({ kalit: 'hse_chora:3', manba: 'hse', obyektId: 1, muddat: '2026-12-25', holat: 'ochiq' });
    const asos = { royxat: [], yetishmaydi: [], toliqEmas: false };
    expect(hseBilanBirlashtir(asos, null)).toBe(asos);
    expect(hseBilanBirlashtir(asos, { royxat: [k], yetishmaydi: null }).royxat).toHaveLength(1);
    expect(hseBilanBirlashtir(asos, { royxat: [], yetishmaydi: { manba: 'hse', sabab: 'x' } }).yetishmaydi).toHaveLength(1);
  });
});
