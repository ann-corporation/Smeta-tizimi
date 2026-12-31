import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { sinovUlagichOrnat } from '../../umumiy/ui/tasdiq-yadro';
import type { Asbob, AsbobHarakat, AsbobQolda } from '../../lib/ombor-asbob/model';
import type { AsbobServis } from './ombor-asbob-umumiy';
import { OmborAsbob } from './OmborAsbob';
import { HrAsboblar } from '../../admin/hr/HrAsboblar';

// Faqat sintetik ma'lumot.
vi.mock('../../lib/aosr-sana', () => ({ bugunToshkent: () => '2026-12-26' }));
vi.mock('../f2-hujjat/BepulKorish', () => ({ BepulKorish: ({ sarlavha }: { sarlavha: string }) => <div data-testid="hujjat">{sarlavha}</div> }));
const S0 = { jami: 1, ombor: 0, kadr: 0, yaroqsiz: 0, tamir: 0, yoqolgan: 0, chiqarilgan: 0 };
const asb = (p: Partial<Asbob>): Asbob => ({ id: 1, nom: 'Drel', kategoriya: 'asbob_sarf.elektr_asbob', inv_raqam: 'I-1', zavod_raqam: null, hisob_turi: 'dona', birlik: 'шт', qiyoslash_muddat: null, qiyoslash_hujjat: null, qiyoslash_otgan: null, os_inv_raqam: null, izoh: null, versiya: 1, kechikkan: 0, soni: { ...S0, ombor: 1 }, kimda: [], ...p });
const XOMUT = asb({ id: 2, nom: 'Xomut', inv_raqam: null, hisob_turi: 'soni', birlik: 'dona', soni: { ...S0, jami: 200, ombor: 170, kadr: 30 }, kimda: [{ kadr_id: 1, ism: 'Birinchi', obyekt: 'Obyekt A', soni: 30 }] });
const NIVELIR = asb({ id: 3, nom: 'Nivelir', inv_raqam: null, kategoriya: 'asbob_sarf.olchov_asbob', qiyoslash_muddat: '2026-12-01', qiyoslash_otgan: true });
const LOT: AsbobQolda = { asbob_id: 2, nom: 'Xomut', inv_raqam: null, zavod_raqam: null, hisob_turi: 'soni', birlik: 'dona', kadr_id: 1, ism: 'Birinchi', lavozim: 'Usta', kadr_faol: true, obyekt_id: 8, obyekt: 'Obyekt A', soni: 30, sana: '2026-12-10', muddat: '2026-12-20', kechikkan: 30 };
const LOT2: AsbobQolda = { ...LOT, asbob_id: 1, nom: 'Drel', inv_raqam: 'I-1', hisob_turi: 'dona', soni: 1, obyekt_id: null, obyekt: null, muddat: null, kechikkan: 0 };
const HAR: AsbobHarakat = { id: 11, operatsiya_id: 7, asbob_id: 1, nom: 'Drel', inv_raqam: 'I-1', zavod_raqam: null, birlik: 'шт', amal: 'berish', soni: 1, dan: 'ombor', ga: 'kadr', sana: '2026-12-10', qaytarish_muddati: null, dan_kadr_id: null, dan_ism: null, dan_obyekt: null, ga_kadr_id: 1, ga_ism: 'Birinchi', ga_obyekt: null, sabab: null, izoh: null, storno_of: null, bekor: false };
const XULOSA = { asboblar: 3, mavjud: 202, qolda: 30, kechikkan: 30, yaroqsiz: 0, qiyoslash_otgan: 1 };

type Ish = (...a: unknown[]) => unknown;
function servis(p: Partial<Record<keyof AsbobServis, unknown>> = {}) {
  let n = 0;
  return {
    kimda: vi.fn(async () => ({ ok: true, bugun: '2026-12-26', qatorlar: [LOT2, LOT], xodimlar: [{ kadr_id: 1, ism: 'Birinchi', lavozim: 'Usta' }, { kadr_id: 2, ism: 'Ikkinchi', lavozim: null }] })),
    royxat: vi.fn(async () => ({ ok: true, bugun: '2026-12-26', jami: 3, xulosa: XULOSA, qatorlar: [asb({}), XOMUT, NIVELIR] })),
    tarix: vi.fn(async () => ({ ok: true, jami: 1, qatorlar: [HAR] })), kadr: vi.fn(async () => ({ ok: true, bugun: '2026-12-26', kadr: { kadr_id: 1, ism: 'Birinchi', lavozim: null }, asboblar: [], harakatlar_jami: 0, harakatlar: [] })),
    yoz: vi.fn(async () => ({ ok: true, takror: false, operatsiya_id: 41 })), operationId: vi.fn(() => `op-${++n}`), foto: vi.fn(async () => ({ ok: true, id: 77 })), ...p,
  };
}
const och = (s = servis(), yozish = true) => { render(<OmborAsbob kompaniyaId={1} kompaniyaNomi="Sinov" skladId={9} skladNomi="Markaziy" skladlar={[{ id: 9, nom: 'Markaziy' }]} obyektlar={[{ id: 8, nom: 'Obyekt A' }]} yozishMumkin={yozish} servis={s as unknown as AsbobServis} />); return s; };
const tanla = (yorliq: string, variant: string) => { fireEvent.click(within(screen.getAllByRole('dialog')[0]).getByRole('combobox', { name: yorliq })); fireEvent.click(screen.getByRole('option', { name: variant })); };
afterEach(() => { cleanup(); sinovUlagichOrnat(null); });

describe('OmborAsbob', () => {
  it('kimda: odam, asboblari, kechikkani; bir nechtasi birga har xil holat bilan qaytariladi; keyin akt', async () => {
    const s = och(); const k = await screen.findByTestId('kimda-k1');
    expect(k.textContent).toContain('20.12.2026 da qaytishi kerak edi'); expect(within(k).getByText('muddati o‘tgan')).toBeTruthy();
    fireEvent.click(within(k).getByRole('button', { name: 'Qaytarishni qabul qilish' }));
    const o = screen.getByRole('dialog'); const saqla = within(o).getByRole('button', { name: 'Qabul qilish' }) as HTMLButtonElement;
    expect(saqla.disabled).toBe(true); // hech narsa belgilanmagan
    fireEvent.click(within(o).getByRole('button', { name: 'Hammasini belgilash' }));
    fireEvent.change(within(o).getByLabelText('Xomut: nechta'), { target: { value: '31' } }); expect(saqla.disabled).toBe(true); // qo'lidagidan ko'p
    fireEvent.change(within(o).getByLabelText('Xomut: nechta'), { target: { value: '25' } });
    fireEvent.change(within(o).getByLabelText('Drel: holati'), { target: { value: 'shikastlangan' } }); expect(saqla.disabled).toBe(true); // sabab majburiy
    fireEvent.change(within(o).getByLabelText('Drel: nima bo‘ldi'), { target: { value: 'Patron singan' } });
    fireEvent.click(saqla);
    await screen.findByText('Yozildi: akt № 41');
    expect(s.yoz).toHaveBeenCalledWith(1, 9, 'qaytarish', { kadr_id: 1, sana: '2026-12-26', qatorlar: [{ asbob_id: 1, soni: 1, holat: 'shikastlangan', sabab: 'Patron singan' }, { asbob_id: 2, soni: 25, obyekt_id: 8, holat: 'yaroqli' }] }, 'op-1');
    expect(s.kimda).toHaveBeenCalledTimes(2); // ro'yxat yangilandi
    fireEvent.click(screen.getByRole('button', { name: 'Aktni ko‘rish' })); expect((await screen.findByTestId('hujjat')).textContent).toBe('Qabul-topshirish akti (namuna)');
    expect(s.tarix).toHaveBeenCalledWith(1, 9, { operatsiyaId: 41, limit: 500 });
  });
  it('berish: qiyoslashi o‘tgani tanlanmaydi; javob kelmasa qayta bosish O‘SHA operation_id bilan', async () => {
    const yoz = vi.fn().mockResolvedValueOnce({ ok: false, code: 'NETWORK' }).mockResolvedValueOnce({ ok: false, code: 'OMBORDA_YETMAYDI', nom: 'Xomut', bor: 3 }).mockResolvedValue({ ok: true, operatsiya_id: 42 });
    const s = och(servis({ yoz })); await screen.findByTestId('kimda-k1');
    fireEvent.click(screen.getByRole('button', { name: 'Asbob berish' })); const o = screen.getByRole('dialog');
    expect((await within(o).findByRole('checkbox', { name: 'Nivelir' }) as HTMLInputElement).disabled).toBe(true); expect(o.textContent).toContain('Qiyoslash muddati o‘tgan: 01.12.2026');
    expect(s.royxat).toHaveBeenCalledWith(1, 9, { joy: 'ombor' }, 50, 0);
    const ber = within(o).getByRole('button', { name: 'Berish' }) as HTMLButtonElement;
    fireEvent.click(within(o).getByRole('checkbox', { name: 'Xomut' })); fireEvent.change(within(o).getByLabelText('Xomut: nechta'), { target: { value: '20' } }); expect(ber.disabled).toBe(true); // odam tanlanmagan
    tanla('Kimga', 'Ikkinchi'); tanla('Obyekt', 'Obyekt A'); fireEvent.change(within(o).getByLabelText('Qaytarish kuni (ixtiyoriy)'), { target: { value: '2027-01-05' } });
    fireEvent.click(ber); expect((await within(o).findByRole('alert')).textContent).toContain('Aloqa yo‘q');
    fireEvent.click(ber); await waitFor(() => expect(within(o).getByRole('alert').textContent).toContain('«Xomut»: omborda 3 ta bor'));
    fireEvent.click(ber); await screen.findByText('Yozildi: akt № 42');
    const yuk = { kadr_id: 2, obyekt_id: 8, sana: '2026-12-26', qaytarish_muddati: '2027-01-05', qatorlar: [{ asbob_id: 2, soni: 20 }] };
    expect(yoz.mock.calls).toEqual([[1, 9, 'berish', yuk, 'op-1'], [1, 9, 'berish', yuk, 'op-1'], [1, 9, 'berish', yuk, 'op-1']]);
  });
  it('ro‘yxat: holat, kimda, belgilar; hisobdan chiqarish sababsiz bo‘lmaydi', async () => {
    const s = och(); fireEvent.click(screen.getByRole('tab', { name: 'Ro‘yxat' }));
    const x = await screen.findByTestId('asbob-2'); expect(x.textContent).toContain('omborda 170 · odamlarda 30'); expect(x.textContent).toContain('Birinchi — 30 (Obyekt A)');
    const n = screen.getByTestId('asbob-3'); expect(within(n).getByText('qiyoslash o‘tgan')).toBeTruthy(); expect(within(n).queryByRole('button', { name: 'Berish' })).toBeNull();
    fireEvent.click(within(screen.getByTestId('asbob-1')).getByRole('button', { name: 'Harakat' })); const o = screen.getByRole('dialog');
    fireEvent.change(within(o).getByLabelText('Nima bo‘ldi'), { target: { value: '3' } }); // berish chiqarilgan ro'yxatda: shikast, ta'mirga, yo'qotish, chiqarish
    expect(o.textContent).toContain('buxgalteriyaga hech narsa yozilmaydi'); const saqla = within(o).getByRole('button', { name: 'Saqlash' }) as HTMLButtonElement; expect(saqla.disabled).toBe(true);
    fireEvent.change(within(o).getByLabelText('Sababi'), { target: { value: 'Eskirgan' } }); fireEvent.click(saqla);
    await waitFor(() => expect(s.yoz).toHaveBeenCalledWith(1, 9, 'chiqarish', { sana: '2026-12-26', sabab: 'Eskirgan', qatorlar: [{ asbob_id: 1, soni: 1, dan: 'ombor' }] }, 'op-1'));
  });
  it('yangi o‘lchov asbobi: qiyoslash maydonlari chiqadi, bo‘sh maydon yuborilmaydi', async () => {
    const s = och(); await screen.findByTestId('kimda-k1'); fireEvent.click(screen.getByRole('button', { name: 'Yangi asbob' })); const o = screen.getByRole('dialog');
    expect(within(o).queryByLabelText('Qiyoslash (poverka) shu kungacha')).toBeNull();
    fireEvent.change(within(o).getByLabelText('Turi'), { target: { value: 'asbob_sarf.olchov_asbob' } }); fireEvent.change(within(o).getByLabelText('Asbob nomi'), { target: { value: ' Nivelir ' } });
    fireEvent.change(within(o).getByLabelText('Qiyoslash (poverka) shu kungacha'), { target: { value: '2027-06-01' } }); fireEvent.click(within(o).getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(s.yoz).toHaveBeenCalledWith(1, 9, 'qosh', { nom: 'Nivelir', kategoriya: 'asbob_sarf.olchov_asbob', birlik: 'шт', qiyoslash_muddat: '2027-06-01', hisob_turi: 'dona', sana: '2026-12-26' }, 'op-1'));
  });
  it('tarix: sabab bilan bekor qilinadi; keyingi harakat bo‘lsa sababi ko‘rinadi', async () => {
    sinovUlagichOrnat({ matn: () => 'Xato bosildi' });
    const s = och(servis({ yoz: vi.fn(async () => ({ ok: false, code: 'KEYINGI_HARAKAT_BOR', nom: 'Drel' })) })); fireEvent.click(screen.getByRole('tab', { name: 'Tarix' }));
    fireEvent.click(within(await screen.findByTestId('harakat-11')).getByRole('button', { name: 'Bekor qilish' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Avval keyingilarini bekor qiling'); expect(s.yoz).toHaveBeenCalledWith(1, 9, 'storno', { harakat_id: 11, sabab: 'Xato bosildi' }, 'op-1');
  });
  it('faqat ko‘rish huquqi: yozuv tugmalari yo‘q; server yangilanmagan — aytiladi, sahifa yiqilmaydi', async () => {
    och(servis(), false); await screen.findByTestId('kimda-k1');
    for (const n of ['Asbob berish', 'Yangi asbob', 'Qaytarishni qabul qilish', 'Boshqaga topshirish']) expect(screen.queryByRole('button', { name: n })).toBeNull();
    expect(screen.getByRole('button', { name: 'Kartochka' })).toBeTruthy(); cleanup();
    och(servis({ kimda: vi.fn(async () => ({ ok: false, code: 'MIGRATSIYA_YOQ' })) })); expect((await screen.findByRole('status')).textContent).toContain('serverda hali yoqilmagan'); expect(screen.queryByRole('button', { name: 'Asbob berish' })).toBeNull();
  });
});

describe('OmborAsbob — o‘qish xatosi bo‘limni qulflamaydi', () => {
  const X = { ok: false, code: 'NETWORK' }; const qayta = () => fireEvent.click(screen.getByRole('button', { name: 'Qayta urinish' }));
  it('ro‘yxat: xatodan keyin qidiruv maydoni va matni joyida, qayta urinish ishlaydi', async () => {
    const asl = servis().royxat as Ish; const s = och(servis({ royxat: vi.fn().mockImplementationOnce(asl).mockResolvedValueOnce(X).mockImplementation(asl) }));
    fireEvent.click(screen.getByRole('tab', { name: 'Ro‘yxat' })); await screen.findByTestId('asbob-1');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'dre' } }); await screen.findByRole('alert');
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('dre'); qayta(); await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(s.royxat).toHaveBeenLastCalledWith(1, 9, { qidir: 'dre' }, 50, 0);
  });
  it('kimda va tarix: qayta urinish', async () => {
    const b = servis(); och(servis({ kimda: vi.fn().mockResolvedValueOnce(X).mockImplementation(b.kimda as Ish), tarix: vi.fn().mockResolvedValueOnce(X).mockImplementation(b.tarix as Ish) }));
    await screen.findByRole('alert'); qayta(); expect(await screen.findByTestId('kimda-k1')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Tarix' })); await screen.findByRole('alert'); qayta(); expect(await screen.findByTestId('harakat-11')).toBeTruthy();
  });
});

describe('OmborAsbob — shaxs ma’lumoti va yopilgan ombor', () => {
  it('ombor/kadr ruxsatisiz: «hech kimda yo‘q» deyilmaydi — sababi aytiladi, kartochka tugmasi yo‘q', async () => {
    och(servis({ kimda: vi.fn(async () => ({ ok: true, bugun: '2026-12-26', shaxs: false, qatorlar: [], xodimlar: [] })) }), false);
    expect(await screen.findByText(/faqat o‘zingiz olgan asboblar/)).toBeTruthy(); expect(screen.queryByText('Hozir hech kimda asbob yo‘q.')).toBeNull(); cleanup();
    och(servis({ kimda: vi.fn(async () => ({ ok: true, bugun: '2026-12-26', shaxs: false, qatorlar: [LOT], xodimlar: [] })) }), false);
    await screen.findByTestId('kimda-k1'); expect(screen.queryByRole('button', { name: 'Kartochka' })).toBeNull();
  });
  it('yopilgan ombordagi asbob: kimdada belgi, ro‘yxatda shu omborga o‘tkazish', async () => {
    const s = och(servis({ kimda: vi.fn(async () => ({ ok: true, bugun: '2026-12-26', shaxs: true, qatorlar: [{ ...LOT, sklad: 'Eski', sklad_yopiq: true }], xodimlar: [] })),
      royxat: vi.fn(async () => ({ ok: true, bugun: '2026-12-26', jami: 1, xulosa: XULOSA, qatorlar: [asb({ versiya: 4, sklad: 'Eski' })] })) }));
    expect((await screen.findByTestId('kimda-k1')).textContent).toContain('ombori yopilgan: Eski');
    fireEvent.click(screen.getByRole('tab', { name: 'Ro‘yxat' })); fireEvent.change(await screen.findByLabelText('Holat bo‘yicha'), { target: { value: 'yopiq_ombor' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Shu omborga o‘tkazish' }));
    await waitFor(() => expect(s.yoz).toHaveBeenCalledWith(1, 9, 'tahrir', { asbob_id: 1, versiya: 4, yangi_sklad_id: 9 }, 'op-1'));
    expect(s.royxat).toHaveBeenCalledWith(1, 9, { belgi: 'yopiq_ombor' }, 50, 0); expect(screen.queryByRole('button', { name: 'Harakat' })).toBeNull();
  });
});

describe('HR kartasi: qo‘lidagi asboblar', () => {
  const A = { ...LOT, sklad_id: 9, sklad: 'Markaziy' }; const hr = (r: unknown, bosh = '') => render(<HrAsboblar kid={1} kadrId={1} boshSana={bosh} ol={(async () => r) as never} />);
  it('bo‘shash sanasi qo‘yilsa ogohlantiradi (ro‘yxat bilan); sana yo‘q — faqat ro‘yxat', async () => {
    hr({ ok: true, asboblar: [A] }, '2026-12-30'); const o = await screen.findByRole('alert'); expect(o.textContent).toContain('30.12.2026'); expect(o.textContent).toContain('Xomut — 30 dona'); cleanup();
    hr({ ok: true, asboblar: [A] }); expect((await screen.findByRole('listitem')).textContent).toContain('Markaziy · Obyekt A'); expect(screen.queryByRole('alert')).toBeNull();
  });
  it('server yo‘q yoki ruxsat yo‘q — blok yo‘q; aloqa xatosi «asbob yo‘q» deb ko‘rsatilmaydi', async () => {
    hr({ ok: false, code: 'MIGRATSIYA_YOQ' }); await waitFor(() => expect(screen.queryByTestId('hr-asboblar')).toBeNull()); cleanup();
    hr({ ok: false, code: 'NETWORK' }); const x = await screen.findByRole('status'); expect(x.textContent).toContain('olib bo‘lmadi'); expect(screen.queryByText('Ombor hisobida bu xodimda asbob yo‘q.')).toBeNull();
  });

  it('foto: avval yuklanadi, raqami yozuvga tushadi; yozuv yiqilsa qayta bosishda foto ikkinchi marta yuklanmaydi; foto yiqilsa yozuv yozilmaydi', async () => {
    const yoz = vi.fn<Ish>().mockResolvedValueOnce({ ok: false, code: 'NETWORK' }).mockResolvedValue({ ok: true, takror: false, operatsiya_id: 41 });
    const foto = vi.fn<Ish>().mockResolvedValueOnce({ ok: false, xato: 'Fayl katta' }).mockResolvedValue({ ok: true, id: 77 });
    const s = och(servis({ yoz, foto })); const k = await screen.findByTestId('kimda-k1');
    fireEvent.click(within(k).getByRole('button', { name: 'Qaytarishni qabul qilish' }));
    const o = screen.getByRole('dialog'); fireEvent.click(within(o).getByRole('button', { name: 'Hammasini belgilash' }));
    fireEvent.change(within(o).getByLabelText(/Foto olish/), { target: { files: [new File(['x'], 'singan.jpg', { type: 'image/jpeg' })] } });
    expect(within(o).getByTestId('asbob-foto').textContent).toBe('singan.jpg');
    const saqla = within(o).getByRole('button', { name: 'Qabul qilish' });
    fireEvent.click(saqla); expect((await within(o).findByRole('alert')).textContent).toContain('Foto yuklanmadi: Fayl katta'); expect(yoz).not.toHaveBeenCalled();
    fireEvent.click(saqla); await waitFor(() => expect(yoz).toHaveBeenCalledTimes(1)); await waitFor(() => expect((saqla as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(saqla); await waitFor(() => expect(yoz).toHaveBeenCalledTimes(2));
    expect(foto).toHaveBeenCalledTimes(2); expect(yoz.mock.calls.map((c) => (c[3] as { document_id: number }).document_id)).toEqual([77, 77]);
    expect(yoz.mock.calls[0][4]).toBe(yoz.mock.calls[1][4]); void s;
  });
  it('tarix: fotosi bor yozuvda «Foto» tugmasi bor, fotosizda yo‘q', async () => {
    och(servis({ tarix: vi.fn(async () => ({ ok: true, jami: 2, qatorlar: [{ ...HAR, document_id: 77 }, { ...HAR, id: 12, document_id: null }] })) })); await screen.findByTestId('kimda-k1');
    fireEvent.click(screen.getByRole('tab', { name: 'Tarix' }));
    expect(within(await screen.findByTestId('harakat-11')).getByRole('button', { name: 'Foto' })).toBeTruthy();
    expect(within(screen.getByTestId('harakat-12')).queryByRole('button', { name: 'Foto' })).toBeNull();
  });
});
