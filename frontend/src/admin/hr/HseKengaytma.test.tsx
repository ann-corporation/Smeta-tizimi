import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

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
  it('shaxsiy qismi yopiq hodisa: raqami ko‘rinadi, sababi yozilgan, shakl ochilmaydi (bo‘sh maydon saqlanib yozuvni o‘chirmasin)', () => {
    const d = data();
    d.hodisalar = [{ id: 9, obyektId: 1, raqam: 'Н1-2026-001', turi: 'baxtsiz', sana: '2026-12-20', soat: null, joy: 'Xandaq', hodisaTuri: 'tuproq_qulashi', ogirlik: null, tavsif: null, jabrlanuvchilar: [], guvohlar: [],
      sabablar: [], sababIzoh: null, buzilganTalab: null, javobgarlar: [], komissiya: [], mast: null, uskuna: null, holat: 'tergov', versiya: 2, yopiq: true }];
    chiz('hodisa', { data: d });
    const q = screen.getByTestId('hodisa-qator'); expect(q.textContent).toContain('Н1-2026-001'); expect(within(q).getByTestId('hodisa-yopiq')).toBeTruthy();
    fireEvent.click(within(q).getByRole('button')); expect(screen.queryByTestId('hodisa-forma')).toBeNull();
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

describe('muhandis kuni: havola, xavf xabari, rasm, oynani yopish', () => {
  const X = { yozuv_id: 41, obyekt_id: 1, obyekt: 'Sinov obyekt', vaqt: '2026-12-22T05:15:00Z', matn: 'Ochiq shit', foto: true, kim: 'Sinov Qorovul', kim_rol: 'qorovul', holat: 'yangi', hodisa_id: null, hodisa_raqam: null, izoh: null };
  const soro: Array<Record<string, unknown>> = [];
  const server = (xabarlar: unknown[], fotolar: unknown[] = []) => vi.stubGlobal('fetch', vi.fn(async (_u: string, o: { body: string }) => {
    const b = JSON.parse(o.body) as Record<string, unknown>; soro.push(b);
    return Response.json(b.soro === 'hse_xabarlar_v1' ? { ok: true, natija: { ok: true, yopa_oladi: true, ochiq_soni: 1, xabarlar, fotolar } } : { ok: true, id: 9 });
  }));
  const ber = (bolim: HseBolim, h: Partial<{ obyekt: number; kadr: number; yangi: boolean; xabar: number }>, d: Data = data()) => render(
    <HseKengaytma kid={1} kompaniyaNom="Namuna" bolim={bolim} obyektId={1} obyektNomi="A" data={d} qollanmagan={false} xato={null} qayta={qayta} havola={{ obyekt: null, kadr: null, yangi: false, xabar: null, ...h }} />);
  beforeEach(() => { soro.length = 0; });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('xavf xabaridan hodisa shakli to‘ldirilgan ochiladi; saqlansa hodisa va bog‘ BITTA buyruqda ketadi', async () => {
    server([X]); ber('hodisa', { xabar: 41 });
    const k = await screen.findByTestId('hodisa-xabar');
    expect(k.textContent).toContain('Ochiq shit'); expect(k.textContent).toContain('Sinov Qorovul'); expect(k.textContent).toContain('10:15');
    expect(screen.getByDisplayValue('Sinov obyekt')).toBeTruthy(); expect(screen.getByDisplayValue('10:15')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hodisa turi' })); fireEvent.click((await screen.findAllByRole('option'))[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(soro.find((s) => s.amal === 'hse_xabar_yoz_v1')).toMatchObject({ yozuv_id: 41, xabar_amal: 'hodisa', hodisa: { tavsif: 'Ochiq shit' } }));
    expect(m.hodisa).not.toHaveBeenCalled();
  });
  it('topilmagan xabar — sababi aytiladi, bo‘sh shakl ochilib qolmaydi', async () => {
    server([]); ber('hodisa', { xabar: 41 });
    expect((await screen.findByRole('alert')).textContent).toContain('topilmadi');
    expect(screen.queryByTestId('hodisa-xabar')).toBeNull();
  });
  it('naryadni yopish: oynada «Bekor» bosilsa naryad YOPILMAYDI; tasdiqlansa yopiladi', async () => {
    server([]); const oyna = vi.spyOn(window, 'prompt').mockReturnValue(null); m.naryadAmal.mockResolvedValue({ ok: true });
    ber('naryad', {});
    fireEvent.click(screen.getByRole('button', { name: 'Ish tugadi — yopish' }));
    await waitFor(() => expect(oyna).toHaveBeenCalledTimes(1)); await Promise.resolve();
    expect(m.naryadAmal).not.toHaveBeenCalled();
    oyna.mockReturnValue('');
    fireEvent.click(screen.getByRole('button', { name: 'Ish tugadi — yopish' }));
    await waitFor(() => expect(m.naryadAmal.mock.calls[0]?.slice(2)).toEqual([5, 'yop', { izoh: null }]));
  });
  it('yangi naryad havoladan ochiladi, mas’ullar shu obyektdagi oxirgi naryaddan (manbasi bilan)', () => {
    server([]); const d = data(); d.naryadlar[0] = { ...d.naryadlar[0], beruvchi: 'Beruvchi B.', rahbar: 'Rahbar R.', ishlabChiqaruvchi: 'Ijrochi I.' };
    ber('naryad', { yangi: true }, d);
    expect(screen.getByDisplayValue('Beruvchi B.')).toBeTruthy(); expect(screen.getByTestId('manba-masul').textContent).toContain('НД-2026-001');
  });
});
