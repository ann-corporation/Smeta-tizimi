import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { sinovUlagichOrnat } from '../../umumiy/ui/tasdiq-yadro';
import type { MashinaKartasi, ParkMashina, Tamir, ToQoida } from '../../lib/texnika-tamir/model';
import type { TamirServis } from './texnika-tamir-umumiy';

// Faqat sintetik ma'lumot.
const ruxsat = vi.hoisted(() => ({ yozadi: true }));
vi.mock('../../umumiy/kontekst/useRuxsat', () => ({ useRuxsat: () => ruxsat.yozadi }));
vi.mock('../../api/t2-obyektlar-kesh', () => { const obyektlar = [{ id: 8, nom: 'Obyekt A' }]; return { useT2ObyektlarRoyxati: () => ({ obyektlar }) }; });
vi.mock('../../components/f2-hujjat/BepulKorish', () => ({ BepulKorish: ({ sarlavha }: { sarlavha: string }) => <div data-testid="hujjat">{sarlavha}</div> }));
const xabar = vi.hoisted(() => ({ toast: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: xabar.toast }));
import { TexnikaTamir } from './TexnikaTamir';
import { TexnikaTamirBelgisi } from './TexnikaTamirBelgisi';

const Q = (p: Partial<ToQoida>): ToQoida => ({ id: 1, mashina_id: 1, nom: 'TO-1', izoh: null, versiya: 2, interval_km: null, interval_soat: 250, interval_kun: null, yaqin_km: null, yaqin_soat: 20, yaqin_kun: null, oxirgi: { id: 1, sana: '2027-01-10', km: null, motosoat: 1000, boshlangich: false },
  muddat: { holat: 'otgan', mezonlar: [{ tur: 'soat', keyingi: 1250, qoldi: -1, holat: 'otgan', sabab: null, chegara_yoq: false }] }, ...p });
const M = (p: Partial<ParkMashina>): ParkMashina => ({ id: 1, nomi: 'Ekskavator S', davlat_raqami: '01S001', turi: 'ekskavator', tur_kod: null, egalik: 'oz', holat: 'faol', texnika_id: 500, versiya: 4, km: null, km_sana: null, km_manba: null, motosoat: 1251, soat_sana: '2027-02-28', soat_manba: 'karta', qoidalar: [Q({})], ochiq: [], ...p });
const OCHIQ: Tamir = { id: 7, mashina_id: 2, obyekt_id: 8, obyekt: 'Obyekt A', prostoy_id: null, prostoy: null, buzilgan_sana: '2027-02-26', xabar_bergan: 'Mashinist', tavsif: 'Gidravlika oqdi', yopiq: false, km: null, motosoat: null, toxtagan_dan: '2027-02-27', toxtagan_gacha: null, toxtagan_kun: 3, nima_qilindi: null, bajaruvchi_turi: null, bajaruvchi: null, tugagan_sana: null, holat: 'xabar', bekor_sabab: null, versiya: 1, qismlar: [] };
const SAM = M({ id: 2, nomi: 'Samosval S', davlat_raqami: null, holat: 'remontda', texnika_id: null, motosoat: null, soat_sana: null, soat_manba: null, ochiq: [{ id: 7, buzilgan_sana: '2027-02-26', tavsif: 'Gidravlika oqdi', holat: 'xabar', toxtagan_dan: '2027-02-27', obyekt: 'Obyekt A', yopiq: false }],
  qoidalar: [Q({ id: 2, nom: 'Moy', oxirgi: null, muddat: { holat: 'nomalum', mezonlar: [{ tur: 'soat', keyingi: null, qoldi: null, holat: 'nomalum', sabab: 'oxirgi_yoq', chegara_yoq: true }] } })] });
const BUGUN = '2027-03-01';
const karta = (m: ParkMashina, p: Partial<MashinaKartasi> = {}) => ({ ok: true, bugun: BUGUN, mashina: m, tamirlar: [], tamirlar_jami: 0, yozuvlar: [], yozuvlar_jami: 0, hisoblagich: [], ...p });
function servis(p: Partial<Record<keyof TamirServis, unknown>> = {}) {
  let n = 0;
  return {
    park: vi.fn(async () => ({ ok: true, bugun: BUGUN, mashinalar: [M({}), SAM] })), mashina: vi.fn(async (_k: number, id: number) => (id === 2 ? karta(SAM, { tamirlar: [OCHIQ], tamirlar_jami: 1 }) : karta(M({}), { yozuvlar: [{ id: 31, qoida_id: 1, nom: 'TO-1', sana: '2027-01-10', km: null, motosoat: 1000, boshlangich: false, bajaruvchi: null, izoh: null, holat: 'amalda', bekor_sabab: null }], yozuvlar_jami: 1 }))),
    chiqimlar: vi.fn(async () => ({ ok: true, jami: 1, qatorlar: [{ id: 41, sana: '2027-02-27', nomi: 'Шланг РВД', birligi: 'шт', miqdor: 2, qaytgan: 0, kimga: null, izoh: null, ombor: 'Markaziy', obyekt: null }] })), prostoylar: vi.fn(async () => ({ ok: true, qatorlar: [] })),
    yoz: vi.fn(async () => ({ ok: true })), mashinaQosh: vi.fn(async () => ({ ok: true, id: 9 })), eskiRoyxat: vi.fn(async () => [{ id: 500, nomi: 'Ekskavator S', davlat_raqami: '01S001' }, { id: 501, nomi: 'Kran S', davlat_raqami: null }]), operationId: vi.fn(() => `op-${++n}`), ...p,
  };
}
const och = (s = servis()) => { render(<TexnikaTamir kompaniyaId={1} kompaniyaNomi="Sinov" servis={s as unknown as TamirServis} />); return s; };
const yoz = (o: HTMLElement, yorliq: string | RegExp, value: string) => fireEvent.change(within(o).getByLabelText(yorliq), { target: { value } });
const tugma = (o: HTMLElement, name: string) => within(o).getByRole('button', { name }) as HTMLButtonElement;
afterEach(() => { cleanup(); xabar.toast.mockReset(); sinovUlagichOrnat(null); ruxsat.yozadi = true; });

describe('TexnikaTamir', () => {
  it('avval navbat: o‘tgan tepada, noma’lum yashirilmaydi; ta’mirdagi mashina va kunlari', async () => {
    och(); await screen.findByTestId('navbat-1');
    expect(screen.getAllByTestId(/^navbat-\d/).map((x) => x.getAttribute('data-testid'))).toEqual(['navbat-1', 'navbat-2']);
    expect(screen.getByTestId('navbat-1').textContent).toContain('1 moto-soat o‘tib ketdi');
    expect(screen.getByTestId('navbat-2').textContent).toContain('oxirgi TO dagi ko‘rsatkich yozilmagan');
    expect(screen.getByTestId('ochiq-7').textContent).toContain('ishlamayapti: 3 kun'); // 27, 28 fevral, 1 mart
    fireEvent.click(tugma(document.body, 'noma’lum: 1')); expect(screen.queryByTestId('navbat-1')).toBeNull();
  });
  it('TO bajarildi: ko‘rsatkich yozilmasa ogohlantiradi; javob kelmasa qayta bosish O‘SHA operation_id bilan', async () => {
    const y = vi.fn().mockResolvedValueOnce({ ok: false, code: 'NETWORK' }).mockResolvedValueOnce({ ok: false, code: 'KORSATKICH_KICHIK', km: null, motosoat: 1251 }).mockResolvedValue({ ok: true });
    const s = och(servis({ yoz: y })); fireEvent.click(await screen.findByTestId('navbat-1'));
    fireEvent.click(within(await screen.findByTestId('qoida-1')).getByRole('button', { name: 'Bajarildi' }));
    const o = screen.getByRole('dialog'); expect(within(o).getByTestId('korsatkichsiz')).toBeTruthy();
    yoz(o, 'O‘shandagi moto-soat', '125'); expect(within(o).getByTestId('korsatkich-farqi').textContent).toBe('moto-soat: kartada 1 251, farq -1 126');
    fireEvent.click(tugma(o, 'Yozish')); await within(o).findByRole('alert');
    fireEvent.click(tugma(o, 'Yozish')); await waitFor(() => expect(within(o).getByRole('alert').textContent).toContain('kartadagidan kichik (— km, 1 251 moto-soat)'));
    expect(y.mock.calls.map((c) => c[3])).toEqual(['op-1', 'op-1']);
    yoz(o, 'O‘shandagi moto-soat', '1252,5'); fireEvent.click(tugma(o, 'Yozish')); await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(y).toHaveBeenLastCalledWith(1, 'to_bajarildi', { mashina_id: 1, qoida_idlar: [1], sana: BUGUN, km: null, motosoat: 1252.5, bajaruvchi: null, izoh: null }, 'op-2');
    await waitFor(() => expect(s.mashina).toHaveBeenCalledTimes(2)); expect(s.park).toHaveBeenCalledTimes(2);
  });
  it('qoida: oraliq bo‘sh — tizim taklif qilmaydi; oldindan hisob; saqlash', async () => {
    const s = och(); fireEvent.click(await screen.findByTestId('mashina-1')); fireEvent.click(await screen.findByRole('button', { name: 'Qoida qo‘shish' }));
    const o = screen.getByRole('dialog'); const saqla = tugma(o, 'Saqlash');
    expect(within(o).getAllByRole('textbox').every((x) => (x as HTMLInputElement).value === '')).toBe(true);
    yoz(o, 'Xizmat turi', 'TO-2'); expect(saqla.disabled).toBe(true);
    yoz(o, 'Har necha moto-soatda', '500'); yoz(o, 'Kuni', '2027-02-01'); yoz(o, 'O‘shandagi moto-soat', '1100');
    expect(within(o).getByTestId('qoida-oldindan').textContent).toBe('349 moto-soat qoldi'); // 1100 + 500 - 1251
    fireEvent.click(saqla); await waitFor(() => expect(s.yoz).toHaveBeenCalled());
    expect(s.yoz).toHaveBeenCalledWith(1, 'qoida_saqla', { mashina_id: 1, oxirgi_sana: '2027-02-01', km: null, motosoat: 1100, nom: 'TO-2', interval_km: null, interval_soat: 500, interval_kun: null, yaqin_km: null, yaqin_soat: null, yaqin_kun: null, izoh: null }, 'op-1');
  });
  it('ta’mirni tugatish: oxirgi kun majburiy, kunlar hisobi; ombor chiqimini bog‘lash (soni kiritilmaydi); vedomost', async () => {
    const s = och(); fireEvent.click(await screen.findByTestId('ochiq-7')); const k = await screen.findByTestId('tamir-7');
    fireEvent.click(tugma(k, 'Nuqsonlar vedomosti')); expect(screen.getByTestId('hujjat').textContent).toContain('nuqsonlar vedomosti');
    fireEvent.click(tugma(k, 'Ehtiyot qism')); let o = screen.getByRole('dialog'); fireEvent.click(await within(o).findByRole('checkbox')); expect(within(o).queryByRole('textbox')).toBeNull();
    fireEvent.click(tugma(o, 'Bog‘lash')); await waitFor(() => expect(s.yoz).toHaveBeenCalledWith(1, 'qism_bogla', { id: 7, harakat_idlar: [41] }, 'op-1')); await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(tugma(screen.getByTestId('tamir-7'), 'Ta’mir tugadi')); o = screen.getByRole('dialog');
    yoz(o, 'Nima qilindi', 'Shlang almashdi'); expect(tugma(o, 'Ta’mirni yopish').disabled).toBe(true);
    yoz(o, /Ishlamagan oxirgi kun/, '2027-02-28'); expect(within(o).getByTestId('toxtagan-kunlar').textContent).toBe('Ishlamagan kunlar: 2');
    fireEvent.click(tugma(o, 'Ta’mirni yopish'));
    await waitFor(() => expect(s.yoz).toHaveBeenLastCalledWith(1, 'tamir_tugat', { id: 7, versiya: 1, tugagan_sana: BUGUN, nima_qilindi: 'Shlang almashdi', toxtagan_gacha: '2027-02-28', bajaruvchi_turi: null, bajaruvchi: null }, 'op-2'));
  });
  it('nosozlik: «ishlamayapti» belgilanmasa to‘xtagan kun yuborilmaydi', async () => {
    const s = och(); fireEvent.click(await screen.findByRole('button', { name: 'Nosozlik yozish' })); const o = screen.getByRole('dialog');
    yoz(o, 'Mashina', '1'); yoz(o, 'Nima buzildi', 'Chiroq yonmaydi'); fireEvent.click(tugma(o, 'Yozish'));
    await waitFor(() => expect(s.yoz).toHaveBeenCalled());
    expect(vi.mocked(s.yoz as TamirServis['yoz']).mock.calls[0][2]).toMatchObject({ mashina_id: 1, buzilgan_sana: BUGUN, toxtagan_dan: null, km: null, motosoat: null, holat: 'xabar', tavsif: 'Chiroq yonmaydi' });
  });
  it('ko‘rsatkich: oldingi kun bilan kichik qiymat — sabab so‘ralmaydi, kartaga o‘tmagani aytiladi va tarixda belgilanadi', async () => {
    const y = vi.fn(async () => ({ ok: true, faqat_tarix: true }));
    och(servis({ yoz: y, mashina: vi.fn(async () => karta(M({}), { hisoblagich: [{ id: 2, sana: '2027-02-20', km: null, motosoat: 1200, eski_km: null, eski_motosoat: 1251, karta_km: null, karta_motosoat: 1251, izoh: null }, { id: 1, sana: '2027-02-28', km: null, motosoat: 1251, eski_km: null, eski_motosoat: 1100, karta_km: null, karta_motosoat: 1251, izoh: null }] })) }));
    fireEvent.click(await screen.findByTestId('mashina-1')); const r = (await screen.findByText(/qo‘lda o‘zgartirilgan: 2/)).closest('details')!;
    expect([...r.querySelectorAll('li')].map((x) => x.textContent?.trim())).toEqual(['20.02.2027 · 1 200 moto-soat (faqat tarixda)', '28.02.2027 · 1 100 → 1 251 moto-soat']);
    fireEvent.click(tugma(document.body, 'Ko‘rsatkichni yangilash')); const o = screen.getByRole('dialog');
    yoz(o, 'Moto-soat', '1200'); expect(tugma(o, 'Saqlash').disabled).toBe(true); expect(within(o).getByLabelText('Sabab')).toBeTruthy(); // bugungi sana: kamayish — sabab bilan
    yoz(o, 'Ko‘rilgan kun', '2027-02-20'); expect(within(o).queryByLabelText('Sabab')).toBeNull(); fireEvent.click(tugma(o, 'Saqlash'));
    await waitFor(() => expect(y).toHaveBeenCalledWith(1, 'hisoblagich', { mashina_id: 1, versiya: 4, sana: '2027-02-20', km: null, motosoat: 1200, sabab: null }, 'op-1'));
    await waitFor(() => expect(xabar.toast).toHaveBeenCalledWith(expect.stringContaining('kartadagisi o‘zgarmadi'), 'warn'));
  });
  it('ombor ruxsatisiz yoki boshqa obyekt qismi: nomi ham, soni ham yo‘q, ajratib bo‘lmaydi', async () => {
    const qism = (id: number, p = {}) => ({ id, harakat_id: null, sana: null, nomi: null, birligi: null, miqdor: null, qaytgan: null, ombor: null, yoq: false, bekor: false, yopiq: true, ...p });
    och(servis({ mashina: vi.fn(async () => karta(SAM, { tamirlar: [{ ...OCHIQ, qismlar: [qism(1), qism(2, { harakat_id: 41, nomi: 'Шланг', birligi: 'шт', miqdor: 2, qaytgan: 0, sana: '2027-02-27', yopiq: false })] }], tamirlar_jami: 1 })) }));
    fireEvent.click(await screen.findByTestId('ochiq-7')); const l = within(await screen.findByRole('list', { name: 'Ehtiyot qismlar' })).getAllByRole('listitem');
    expect(l[0].textContent).toBe('ombor yozuvi sizga ochiq emas'); expect(l[1].textContent).toContain('Шланг · 2 шт'); expect(within(l[1]).getByRole('button', { name: 'Ajratish' })).toBeTruthy();
  });
  it('o‘qish xatosidan keyin qayta urinish bor (park va mashina kartasi)', async () => {
    const xatoli = (ok: unknown) => vi.fn().mockResolvedValueOnce({ ok: false, code: 'NETWORK' }).mockResolvedValue(ok);
    och(servis({ park: xatoli({ ok: true, bugun: BUGUN, mashinalar: [M({}), SAM] }), mashina: xatoli(karta(M({}))) }));
    await screen.findByRole('alert'); fireEvent.click(tugma(document.body, 'Qayta urinish')); fireEvent.click(await screen.findByTestId('mashina-1'));
    await screen.findByRole('alert'); fireEvent.click(tugma(document.body, 'Qayta urinish')); expect(await screen.findByTestId('qoida-1')).toBeTruthy(); expect(screen.queryByRole('alert')).toBeNull();
  });
  it('TO yozuvini bekor qilish sabab bilan', async () => {
    sinovUlagichOrnat({ matn: () => 'xato raqam' }); const s = och(); fireEvent.click(await screen.findByTestId('mashina-1'));
    fireEvent.click(tugma(await screen.findByTestId('to-31'), 'TO-1, 10.01.2027: bekor qilish')); await waitFor(() => expect(s.yoz).toHaveBeenCalledWith(1, 'to_bekor', { id: 31, sabab: 'xato raqam' }, 'op-1'));
  });
  it('eski ro‘yxatdagi texnika parkka bog‘lab qo‘shiladi; parkda bori qayta taklif qilinmaydi', async () => {
    och(); const s = await screen.findByText(/TO hisobiga olinmagan: 1/); expect(s.closest('details')!.textContent).toContain('Kran S'); expect(s.closest('details')!.textContent).not.toContain('Ekskavator');
  });
  it('faqat ko‘rish: yozish tugmalari yo‘q', async () => {
    ruxsat.yozadi = false; och(); fireEvent.click(await screen.findByTestId('ochiq-7')); const k = await screen.findByTestId('tamir-7');
    expect(within(k).getAllByRole('button').map((b) => b.textContent)).toEqual(['Nuqsonlar vedomosti']); for (const n of ['Qoida qo‘shish', 'Nosozlik yozish', 'TO bajarildi']) expect(screen.queryByRole('button', { name: n })).toBeNull();
  });
  it('biriktirilmagan obyektdagi ta’mir: mashina band ekani va kunlari ko‘rinadi, tafsilot va tugmalar yo‘q', async () => {
    const yopiq = { ...OCHIQ, yopiq: true, tavsif: null, obyekt: null, obyekt_id: null, xabar_bergan: null }; const sam = { ...SAM, ochiq: [{ ...SAM.ochiq[0], yopiq: true, tavsif: null, obyekt: null }] };
    och(servis({ park: vi.fn(async () => ({ ok: true, bugun: BUGUN, mashinalar: [sam] })), mashina: vi.fn(async () => karta(sam, { tamirlar: [yopiq], tamirlar_jami: 1 })) }));
    const q = await screen.findByTestId('ochiq-7'); expect(q.textContent).toContain('ishlamayapti: 3 kun'); expect(q.textContent).toContain('tafsiloti sizga ochiq emas'); fireEvent.click(q);
    const k = await screen.findByTestId('tamir-7'); expect(k.textContent).toContain('ishlamagan: 3 kun'); expect(within(k).queryAllByRole('button')).toEqual([]);
  });
  it('server yangilanmagan va buzuq javob — sahifa yiqilmaydi, sababi aytiladi', async () => {
    och(servis({ park: vi.fn(async () => ({ ok: false, code: 'FUNKSIYA_YOQ' })) })); expect((await screen.findByRole('status')).textContent).toContain('serverda hali yoqilmagan'); cleanup();
    och(servis({ park: vi.fn(async () => ({ ok: false, code: 'SHAKL' })) })); expect((await screen.findByRole('alert')).textContent).toContain('tushunarsiz');
  });
});

describe('TexnikaTamirBelgisi (obyekt jurnali)', () => {
  const J = [{ sana: '2027-02-28', mashinaId: 2, mashina: 'Samosval S', raqam: null }];
  const chiz = (r: unknown) => { const ol = vi.fn(async () => r); render(<TexnikaTamirBelgisi kompaniyaId={1} obyektId={8} dan="2027-02-23" gacha={BUGUN} jurnal={J} ol={ol as never} />); return ol; };
  it('ta’mirdagi mashina va ta’mir kunidagi reys; boshqa obyektniki chiqmaydi', async () => {
    const b = { nomi: 'Samosval S', davlat_raqami: null, dan: '2027-02-27', gacha: null, ochiq: true };
    chiz({ ok: true, bugun: BUGUN, qatorlar: [{ ...b, tamir_id: 7, mashina_id: 2, obyekt_id: null }, { ...b, tamir_id: 8, mashina_id: 3, nomi: 'Begona obyekt krani', obyekt_id: 9 }] });
    const x = await screen.findByTestId('tamir-belgi'); expect(x.textContent).toContain('01.03.2027 holatiga ta’mirda, ishlamaydi: Samosval S (27.02.2027 dan)'); expect(x.textContent).toContain('Samosval S — 28.02.2027'); expect(x.textContent).not.toContain('Begona');
  });
  it('o‘qilmasa — «noma’lum» deyiladi; ta’mir yo‘q bo‘lsa hech narsa', async () => {
    chiz({ ok: false, code: 'FUNKSIYA_YOQ' }); expect((await screen.findByTestId('tamir-nomalum')).textContent).toContain('noma’lum'); cleanup();
    const ol = chiz({ ok: true, bugun: BUGUN, qatorlar: [] }); await waitFor(() => expect(ol).toHaveBeenCalled()); await Promise.resolve(); expect(screen.queryByTestId('tamir-belgi')).toBeNull();
  });
});
