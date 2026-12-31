import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const m = vi.hoisted(() => ({ param: vi.fn(), hisob: vi.fn(), qabul: vi.fn(), paramYoz: vi.fn(), qabulYoz: vi.fn(), toast: vi.fn() }));
vi.mock('../../api/t2-tolov-shart', () => ({ tolovParamOl: m.param, shartnomaHisobiOl: m.hisob, yakuniyQabulOl: m.qabul, tolovParamYoz: m.paramYoz, yakuniyQabulYoz: m.qabulYoz }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../lib/aosr-sana', async (o) => ({ ...(await o<typeof import('../../lib/aosr-sana')>()), bugunToshkent: () => '2026-12-30' }));
import { ShartnomaTolovShart } from './ShartnomaTolovShart';
import type { ShartnomaHisob, TolovParam, YakuniyQabul } from '../../lib/tolov-zanjir/shart';

const P: TolovParam = { versiya: 3, retention_foiz: null, retention_baza: null, avans_zachet_foiz: null, kafolat_oy: null, yakuniy_qabul_sana: null };
const H: ShartnomaHisob = { yonalish: 'debitor', baza: 'f3_qqs', retentionFoiz: null, zachetFoiz: null, ushlanmaJami: null, ushlanmaNomalumAkt: 1, qaytarishSanasi: null, avansSoni: 0, avans: null, zachetJami: null, zachetNomalumAkt: 0, avansQoldiq: null,
  aktlar: [{ id: 1, raqam: '1', oy: '2026-01-01', ushlanma: { summa: null, holat: 'nomalum', qaytarishSanasi: null, bazaSabab: null }, zachet: { summa: null, sabab: 'AVANS_YOQ' }, tolangan: null }] };
const Y: YakuniyQabul = { versiya: 3, sana: null, hujjatRef: null, kafolatOy: null, kafolatTugash: null, kafolatTugagan: null, yopiqObyektSoni: 0, obyektSanalari: [], tarix: [] };
const ok = <T,>(data: T) => ({ ok: true as const, data });
beforeEach(() => { m.param.mockResolvedValue(ok(P)); m.hisob.mockResolvedValue(ok(H)); m.qabul.mockResolvedValue(ok(Y)); m.paramYoz.mockResolvedValue({ ok: true, versiya: 4 }); m.qabulYoz.mockResolvedValue({ ok: true, versiya: 4 }); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const chiz = (p: Partial<Parameters<typeof ShartnomaTolovShart>[0]> = {}) => render(<ShartnomaTolovShart kompaniyaId={1} shartnomaId={9} ochiq {...p} />);
const yoz = (nom: string | RegExp, v: string) => fireEvent.change(screen.getByLabelText(nom), { target: { value: v } });

describe('ShartnomaTolovShart', () => {
  it('yopiq bo‘lsa hech narsa so‘ralmaydi', () => { chiz({ ochiq: false }); expect(m.param).not.toHaveBeenCalled(); expect(m.hisob).not.toHaveBeenCalled(); });

  it('belgilanmagan shart — «belgilanmagan», hisobda birorta raqam yo‘q (0 ham)', async () => {
    chiz();
    const h = await screen.findByTestId('shart-hisob');
    expect(within(h).getByTestId('shart-ushlanma').dataset.holat).toBe('belgilanmagan');
    for (const k of ['ushlanma', 'qaytarish', 'avans', 'zachet', 'qoldiq']) expect(within(h).getByTestId(`shart-${k}`).textContent).not.toMatch(/\d/);
    expect((screen.getByLabelText('Ushlanma, %') as HTMLInputElement).value).toBe('');
    expect(screen.getByTestId('qabul-sana').textContent).toBe('belgilanmagan');
    expect(screen.getByTestId('qabul-kafolat').textContent).toContain('noma‘lum');
  });

  it('obyektlarining bir qismi yopiq: sana ko‘rinadi, yozish shakli va tuzatish yo‘q, sababi aytiladi', async () => {
    m.qabul.mockResolvedValue(ok({ ...Y, sana: '2026-06-30', yopiqObyektSoni: 2 })); chiz();
    expect((await screen.findByTestId('qabul-yopiq-obyekt')).textContent).toContain('2 ta obyekti sizga biriktirilmagan'); expect(screen.getByTestId('qabul-sana').textContent).toBe('2026-06-30');
    expect(screen.queryByRole('button', { name: 'Sanani tuzatish' })).toBeNull(); cleanup();
    m.qabul.mockResolvedValue(ok({ ...Y, yopiqObyektSoni: 1 })); chiz(); await screen.findByTestId('qabul-yopiq-obyekt'); expect(screen.queryByRole('button', { name: 'Qabul sanasini saqlash' })).toBeNull();
  });
  it('hamma obyekti yopiq (DOIRA_YOQ): sana boshqa yo‘l bilan ham ko‘rsatilmaydi', async () => {
    m.param.mockResolvedValue(ok({ ...P, yakuniy_qabul_sana: '2026-06-30' })); m.qabul.mockResolvedValue({ ok: false, code: 'DOIRA_YOQ', error: 'DOIRA_YOQ' }); chiz();
    const q = await screen.findByTestId('shart-qabul-yoq'); await screen.findByLabelText('Ushlanma, %'); expect(q.textContent).toBe('Shartnoma obyektlari sizga biriktirilmagan: yakuniy qabulni ularning hammasi ochiq xodim yuritadi.');
  });

  it('server hisobi o‘zi ko‘rsatiladi: 84 / 56 / 300 / 120 / 180', async () => {
    m.hisob.mockResolvedValue(ok({ ...H, retentionFoiz: 5, zachetFoiz: 30, ushlanmaJami: 84, ushlanmaNomalumAkt: 0, avansSoni: 1, avans: 300, zachetJami: 120, avansQoldiq: 180, aktlar: [
      { ...H.aktlar[0], ushlanma: { summa: 56, holat: 'qaytarish_vaqti', qaytarishSanasi: '2026-01-31', bazaSabab: null } }, { ...H.aktlar[0], id: 2, ushlanma: { summa: 28, holat: 'ushlanmoqda', qaytarishSanasi: '2099-01-31', bazaSabab: null } }] }));
    chiz(); await screen.findByTestId('shart-hisob');
    const q = (k: string) => screen.getByTestId(`shart-${k}`).querySelector('b')!.textContent;
    expect(['ushlanma', 'qaytarish', 'avans', 'zachet', 'qoldiq'].map(q)).toEqual([expect.stringMatching(/^84/), expect.stringMatching(/^56/), expect.stringMatching(/^300/), expect.stringMatching(/^120/), expect.stringMatching(/^180/)]);
  });

  it('faqat o‘zgargan shart yuboriladi; versiya kartaga uzatiladi; qayta o‘qiladi', async () => {
    const onVersiya = vi.fn(); chiz({ onVersiya });
    await screen.findByLabelText('Ushlanma, %');
    expect((screen.getByRole('button', { name: 'Shartlarni saqlash' }) as HTMLButtonElement).disabled).toBe(true);
    yoz('Ushlanma, %', '2,5'); fireEvent.click(screen.getByRole('button', { name: 'Shartlarni saqlash' }));
    await waitFor(() => expect(m.paramYoz).toHaveBeenCalledTimes(1));
    expect(m.paramYoz.mock.calls[0][0]).toMatchObject({ kompaniyaId: 1, shartnomaId: 9, versiya: 3, param: { retention_foiz: 2.5 } });
    await waitFor(() => expect(m.hisob).toHaveBeenCalledTimes(2)); expect(onVersiya).toHaveBeenCalledWith(3, 4);
  });
  it('noto‘g‘ri foiz yuborilmaydi; xatodan keyin qayta bosish — o‘sha operation_id', async () => {
    chiz(); await screen.findByLabelText('Ushlanma, %');
    const bos = () => fireEvent.click(screen.getByRole('button', { name: 'Shartlarni saqlash' }));
    yoz('Ushlanma, %', '150'); bos(); expect(m.paramYoz).not.toHaveBeenCalled(); expect(m.toast).toHaveBeenCalledWith(expect.stringContaining('Ushlanma, %'), 'danger');
    m.paramYoz.mockResolvedValue({ ok: false, code: 'SERVER', error: 'x' });
    yoz('Ushlanma, %', '5'); bos(); await waitFor(() => expect(m.toast).toHaveBeenCalledTimes(2)); bos(); await waitFor(() => expect(m.paramYoz).toHaveBeenCalledTimes(2));
    expect(m.paramYoz.mock.calls[0][0].operationId).toBe(m.paramYoz.mock.calls[1][0].operationId);
  });

  it('birinchi qabul sanasi: hujjat asossiz yuborilmaydi', async () => {
    chiz(); await screen.findByTestId('qabul-sana');
    const bos = () => fireEvent.click(screen.getByRole('button', { name: 'Qabul sanasini saqlash' }));
    yoz('Yakuniy qabul sanasi', '2026-06-30'); bos(); expect(m.qabulYoz).not.toHaveBeenCalled();
    yoz(/^Hujjat asosi/, 'Акт № 5 от 30.06.2026'); bos();
    await waitFor(() => expect(m.qabulYoz).toHaveBeenCalledTimes(1));
    expect(m.qabulYoz.mock.calls[0][0]).toMatchObject({ versiya: 3, sana: '2026-06-30', hujjatRef: 'Акт № 5 от 30.06.2026', sabab: null });
  });
  it('yozilgan sanani tuzatish va olib tashlash — faqat sabab bilan', async () => {
    m.qabul.mockResolvedValue(ok({ ...Y, versiya: 5, sana: '2026-06-30', hujjatRef: 'Акт № 5', kafolatOy: 12, kafolatTugash: '2027-06-30', kafolatTugagan: false }));
    chiz(); expect((await screen.findByTestId('qabul-kafolat')).textContent).toBe('2027-06-30');
    expect(screen.queryByRole('button', { name: 'Qabul sanasini saqlash' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sanani tuzatish' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sanani olib tashlash' })); expect(m.qabulYoz).not.toHaveBeenCalled();
    yoz('O‘zgartirish sababi', 'акт не подписан'); fireEvent.click(screen.getByRole('button', { name: 'Sanani olib tashlash' }));
    await waitFor(() => expect(m.qabulYoz).toHaveBeenCalledTimes(1));
    expect(m.qabulYoz.mock.calls[0][0]).toMatchObject({ versiya: 5, sana: null, hujjatRef: null, sabab: 'акт не подписан' });
  });

  it('migratsiya qo‘llanmagan: shartlar shakli ishlaydi, hisob va qabul sababi bilan aytiladi, sahifa yiqilmaydi', async () => {
    const yoq = { ok: false as const, code: 'FUNKSIYA_YOQ', error: 'x' };
    m.hisob.mockResolvedValue(yoq); m.qabul.mockResolvedValue(yoq); m.param.mockResolvedValue(ok({ ...P, yakuniy_qabul_sana: '2026-06-30' }));
    chiz(); expect((await screen.findByTestId('shart-qabul-yoq')).textContent).toContain('2026-06-30');
    expect(screen.getByTestId('shart-hisob-yoq').textContent).toContain('hali yoqilmagan');
    expect(screen.getByLabelText('Ushlanma, %')).toBeTruthy(); expect(screen.queryByRole('button', { name: 'Qabul sanasini saqlash' })).toBeNull();
  });
});
