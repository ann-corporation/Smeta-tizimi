import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { shinaRoyxat, shinaYoz } from '../../api/t2-texnika-shina';
import { kmOqi, mashinaBoyicha, qaytarishTuri, resursHolati, shinaTekshir, type Shina, type ShinaXom } from '../../lib/texnika-shina/model';
import { TexnikaShina, type ShinaServis } from './TexnikaShina';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const davr = { mashina: 'KamAZ', joy: 'Old chap', dan: '2026-09-01', km_dan: 50000, gacha: null, km_gacha: null, km: 2000, sabab: null };
const s = (x: Partial<Shina> = {}): Shina => ({ id: 1, olcham: '315/80 R22.5', marka: 'Sinov', seriya: 'S-1', resurs_km: 80000, holat: 'ornatilgan', chiqarilgan_sana: null, sabab: null, versiya: 3, ombordan: false, mashina_id: 7, joy: 'Old chap', dan: '2026-09-01', yurgan_km: 2000, davrlar: [davr], ...x });
const xom = (x: Partial<ShinaXom> = {}): ShinaXom => ({ bugun: '2026-12-31', yozish: true, ombor: true, mashinalar: [{ id: 7, nomi: 'KamAZ', davlat_raqami: '85A111AA', km: 52000, holat: 'faol' }, { id: 8, nomi: 'Kran', davlat_raqami: null, km: null, holat: 'faol' }], shinalar: [s()], ...x });
const servis = (d: ShinaXom, yoz = vi.fn(async () => ({ ok: true as const }))) => ({ royxat: vi.fn(async () => ({ ok: true as const, d })), chiqimlar: vi.fn(async () => ({ ok: true as const, d: [{ id: 50, sana: '2026-09-10', nomi: 'Шина 385/65', birligi: 'шт', qoldi: 2, ombor: 'Asosiy' }] })), yoz, operationId: vi.fn(() => 'op-1') }) as unknown as ShinaServis & { yoz: typeof yoz };
const yozing = (nom: RegExp, v: string) => fireEvent.change(screen.getByLabelText(nom), { target: { value: v } });

describe('shina hisobi: model', () => {
  it('noma’lum km dan xulosa chiqmaydi, me’yordan o‘tgani aniq', () => {
    expect(resursHolati(s({ yurgan_km: null }))).toBeNull(); expect(resursHolati(s({ resurs_km: null }))).toBeNull();
    expect(resursHolati(s({ yurgan_km: 81000 }))).toEqual({ tur: 'otgan', km: 1000 }); expect(resursHolati(s())).toEqual({ tur: 'yetarli', km: 78000 });
    expect([kmOqi(''), kmOqi('52 000,5'), kmOqi('abc'), kmOqi('-1')]).toEqual([null, 52000.5, undefined, undefined]);
  });
  it('almashtirish vaqti kelgan mashina tepada; shakl buzilsa null', () => {
    const d = xom({ shinalar: [s(), s({ id: 2, mashina_id: 8, yurgan_km: 90000 }), s({ id: 3, holat: 'zaxira', mashina_id: null })] });
    expect(mashinaBoyicha(d).map((g) => [g.mashina.id, g.shinalar.length, g.otgan])).toEqual([[8, 1, 1], [7, 1, 0]]);
    expect(shinaTekshir({ ok: true, ...d })).not.toBeNull(); expect(shinaTekshir({ ok: true, ...d, shinalar: [{ id: 1 }] })).toBeNull(); expect(shinaTekshir({ ok: true })).toBeNull();
  });
  it('ortga qaytarish nimani qaytarishi server tartibi bilan bir xil', () => {
    const yopiq = { ...davr, gacha: '2026-10-01', sabab: 'yorildi' };
    expect(qaytarishTuri(s())).toBe('ornatish'); expect(qaytarishTuri(s({ holat: 'zaxira', davrlar: [] }))).toBe('karta'); expect(qaytarishTuri(s({ holat: 'zaxira', davrlar: [yopiq] }))).toBe('yechish');
    expect(qaytarishTuri(s({ holat: 'chiqarilgan', chiqarilgan_sana: '2026-10-01', sabab: 'yorildi', davrlar: [yopiq] }))).toBe('yechish'); expect(qaytarishTuri(s({ holat: 'chiqarilgan', chiqarilgan_sana: '2026-11-01', sabab: 'eski', davrlar: [yopiq] }))).toBe('chiqarish');
  });
});

describe('shina hisobi: ekran', () => {
  it('yechish: km va sabab bilan, versiya va operation_id ketadi, ro‘yxat yangilanadi', async () => {
    const x = servis(xom()); render(<TexnikaShina kompaniyaId={17} servis={x} />);
    fireEvent.click(await screen.findByRole('button', { name: /Old chap/ })); expect(screen.getByTestId('shina-1').textContent).toMatch(/me’yorgacha/);
    fireEvent.click(screen.getByRole('button', { name: 'Yechish' })); const tugma = screen.getByRole('button', { name: 'Yechildi' }) as HTMLButtonElement; expect(tugma.disabled).toBe(true);
    yozing(/O‘sha paytdagi km/, '52 500'); yozing(/Sababi/, 'mavsum almashdi'); fireEvent.click(tugma);
    await waitFor(() => expect(x.yoz).toHaveBeenCalledWith(17, 'yech', { id: 1, versiya: 3, sabab: 'mavsum almashdi', sana: '2026-12-31', km: 52500, chiqar: false }, 'op-1'));
    await waitFor(() => expect(x.royxat).toHaveBeenCalledTimes(2));
  });
  it('yangi shina ombor chiqimidan: chiqim id si ketadi, qoldiqdan ko‘p yozib bo‘lmaydi', async () => {
    const x = servis(xom({ shinalar: [] })); render(<TexnikaShina kompaniyaId={17} servis={x} />);
    fireEvent.click(await screen.findByRole('button', { name: /Shina qo‘shish/ })); fireEvent.click(screen.getByRole('button', { name: /Ombor chiqimidan/ })); fireEvent.click(await screen.findByRole('button', { name: /385\/65/ }));
    yozing(/Nechta/, '3'); expect((screen.getByRole('button', { name: 'Saqlash' }) as HTMLButtonElement).disabled).toBe(true);
    yozing(/Nechta/, '2'); fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(x.yoz).toHaveBeenCalledWith(17, 'qosh', { olcham: 'Шина 385/65', marka: null, seriya: null, resurs_km: null, soni: 2, harakat_id: 50 }, 'op-1'));
  });
  it('server rad etsa sababi oddiy tilda, oyna ochiq qoladi', async () => {
    const x = servis(xom({ shinalar: [s({ holat: 'zaxira', mashina_id: null, joy: null, dan: null, davrlar: [], yurgan_km: null })] }), vi.fn(async () => ({ ok: false, code: 'JOY_BAND' })) as never); render(<TexnikaShina kompaniyaId={17} servis={x} />);
    fireEvent.click(await screen.findByRole('button', { name: /315\/80/ })); fireEvent.click(screen.getByRole('button', { name: 'Mashinaga o‘rnatish' }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '7' } }); yozing(/G‘ildirak joyi/, 'Old chap'); fireEvent.click(screen.getByRole('button', { name: 'O‘rnatildi' }));
    expect((await screen.findByRole('alert')).textContent).toContain('boshqa shina turgan');
  });
  it('faqat o‘qiydigan odamda yozish tugmasi yo‘q; km noma’lum bo‘lsa shunday deyiladi', async () => {
    render(<TexnikaShina kompaniyaId={17} servis={servis(xom({ yozish: false, shinalar: [s({ yurgan_km: null })] }))} />);
    fireEvent.click(await screen.findByRole('button', { name: /Old chap/ })); expect(screen.queryByRole('button', { name: /Shina qo‘shish|Yechish|Tahrirlash/ })).toBeNull(); expect(screen.getByTestId('shina-1').textContent).toContain('yurgan km noma’lum');
  });
});

describe('shina hisobi: mijoz', () => {
  it('server yangilanmagan bo‘lsa kod saqlanadi, buzuq shakl bo‘sh ro‘yxatga aylanmaydi', async () => {
    const js = [{ ok: false, code: 'FUNKSIYA_YOQ' }, { ok: true, natija: { ok: true } }, { ok: true, natija: { ok: false, code: 'PERMISSION_DENIED' } }]; vi.stubGlobal('fetch', vi.fn(async () => Response.json(js.shift())));
    expect(await shinaRoyxat(17)).toEqual({ ok: false, code: 'FUNKSIYA_YOQ' }); expect(await shinaRoyxat(17)).toEqual({ ok: false, code: 'SHAKL' }); expect(await shinaRoyxat(17)).toEqual({ ok: false, code: 'PERMISSION_DENIED' });
  });
  it('yozish: amal nomi va yuk to‘g‘ri', async () => {
    const f = vi.fn(async () => Response.json({ ok: true, id: 1 })); vi.stubGlobal('fetch', f);
    expect(await shinaYoz(17, 'ornat', { id: 1 }, '22222222-2222-4222-8222-222222222222')).toEqual({ ok: true });
    expect(JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toMatchObject({ amal: 'tr_shina_yoz_v1', kompaniya_id: 17, data: { id: 1, amal: 'ornat' } });
  });
});
