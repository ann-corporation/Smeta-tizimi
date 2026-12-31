/** M-29 svod keshi: qaysi yozish eskirtiradi, kimga beriladi, nima keshlanmaydi. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const M = vi.hoisted(() => ({ kirish: vi.fn() }));
vi.mock('../oylik-hujjat/m29', () => ({ m29KirishOl: M.kirish }));

import { qatlamYarat, yozishBelgisi } from '../../api/tarmoq-qatlam';
import { ogirNavbatTozala, ogirYozildi } from '../og-ir-rpc-navbat';
import { M29_SVOD_KESH_MS, m29SvodKeshda, m29SvodKeshdan, m29YozishTasiri } from './svod-kesh';

const K = { foydalanuvchiId: 5, kompaniyaId: 1 };
const yuk = (x: object = {}) => ({ kirish: { smeta: [], f2: [], sklad: [] }, oylar: ['2026-09'], ogoh: '', davrlar: null, ...x });
beforeEach(() => { ogirNavbatTozala(); M.kirish.mockReset().mockResolvedValue(yuk()); vi.useRealTimers(); });

describe('m29YozishTasiri', () => {
  it('noma’lum yozish — hammasi; o‘z obyekti aniq bo‘lsa — bittasi; hujjat va ombor o‘qishi — hech qaysi', () => {
    const b = (yol: string, amal: string | null, obyektId: number | null = null) => m29YozishTasiri({ yol, amal, obyektId });
    expect(m29YozishTasiri()).toBe('hammasi'); expect(b('sb-yoz', 'akt_tasdiq_v3', 7)).toBe('hammasi'); expect(b('ombor-buyruq', 'yoz', 7)).toBe('hammasi'); expect(b('sb-yoz', null)).toBe('hammasi');
    expect(b('sb-yoz', 'm29_bajar_v2', 7)).toBe(7); expect(b('sb-yoz', 'm29_bekor_v1')).toBe('hammasi'); expect(b('sb-yoz', 'skladga_yozish', 8)).toBe(8);
    expect(b('sb-yoz', 'token_sarfla_v1')).toBe('yoq'); expect(b('sb-yoz', 'osuvchi_yoz_v1')).toBe('yoq'); expect(b('ombor-buyruq', 'qoldiq')).toBe('yoq'); expect(b('hujjat-yukla', null)).toBe('yoq'); expect(b('imzo', 'nashr_tayyor')).toBe('yoq'); expect(b('imzo', 'imzola')).toBe('hammasi');
  });
  it('belgi so‘rov tanasidan: yo‘l, amal, obyekt (boshqa kalitdagi obyekt emas)', () => {
    expect(yozishBelgisi('sb-yoz', JSON.stringify({ amal: 'm29_bajar_v2', kompaniya_id: 1, obyekt_id: 80, davr: '2026-09' }))).toEqual({ yol: 'sb-yoz', amal: 'm29_bajar_v2', obyektId: 80 });
    expect(yozishBelgisi('ombor-buyruq', JSON.stringify({ amal: 'kochirish_yoz', beruvchi_obyekt_id: 80 }))).toEqual({ yol: 'ombor-buyruq', amal: 'kochirish_yoz', obyektId: null });
    expect(yozishBelgisi('hujjat-yukla', new Blob())).toEqual({ yol: 'hujjat-yukla', amal: null, obyektId: null });
  });
});

describe('m29SvodKeshdan', () => {
  it('ikkinchi so‘rov o‘qimaydi; muddat o‘tsa — o‘qiydi; foydalanuvchi noma’lum — keshlanmaydi', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    await m29SvodKeshdan(K, 7); await m29SvodKeshdan(K, 7); expect(M.kirish).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + M29_SVOD_KESH_MS + 1); expect(m29SvodKeshda(K, 7)).toBeUndefined(); await m29SvodKeshdan(K, 7); expect(M.kirish).toHaveBeenCalledTimes(2);
    const x = { foydalanuvchiId: null, kompaniyaId: 1 }; await m29SvodKeshdan(x, 7); await m29SvodKeshdan(x, 7); expect(M.kirish).toHaveBeenCalledTimes(4); expect(m29SvodKeshda(x, 7)).toBeUndefined();
  });
  it('kalit odam va kompaniya bilan; 7-obyekt yozuvi 17-obyektga tegmaydi', async () => {
    await m29SvodKeshdan(K, 7); await m29SvodKeshdan(K, 17);
    expect(m29SvodKeshda({ ...K, foydalanuvchiId: 6 }, 7)).toBeUndefined(); expect(m29SvodKeshda({ ...K, kompaniyaId: 2 }, 7)).toBeUndefined();
    ogirYozildi({ yol: 'sb-yoz', amal: 'm29_bajar_v2', obyektId: 7 }); expect(m29SvodKeshda(K, 7)).toBeUndefined(); expect(m29SvodKeshda(K, 17)).toBeTruthy();
    ogirYozildi(); expect(m29SvodKeshda(K, 17)).toBeUndefined();
  });
  it('chala natija va xato keshlanmaydi; o‘qish paytida yozilgan bo‘lsa ham', async () => {
    M.kirish.mockResolvedValueOnce(yuk({ chala: true })); await m29SvodKeshdan(K, 7); expect(m29SvodKeshda(K, 7)).toBeUndefined();
    M.kirish.mockRejectedValueOnce(new Error('uzildi')); await expect(m29SvodKeshdan(K, 7)).rejects.toThrow('uzildi'); expect(m29SvodKeshda(K, 7)).toBeUndefined();
    let tugat: (x: unknown) => void = () => {}; M.kirish.mockImplementationOnce(() => new Promise((r) => { tugat = r; }));
    const p = m29SvodKeshdan(K, 7); await vi.waitFor(() => expect(M.kirish).toHaveBeenCalledTimes(3)); ogirYozildi(); tugat(yuk()); await p; expect(m29SvodKeshda(K, 7)).toBeUndefined();
  });
  it('qo‘lda yangilash yiqilsa eski nusxa keshda qolmaydi; 7 ni yangilash 70 ga tegmaydi', async () => {
    await m29SvodKeshdan(K, 7); await m29SvodKeshdan(K, 70);
    M.kirish.mockRejectedValueOnce(new Error('uzildi')); await expect(m29SvodKeshdan(K, 7, true)).rejects.toThrow('uzildi');
    expect(m29SvodKeshda(K, 7)).toBeUndefined(); expect(m29SvodKeshda(K, 70)).toBeTruthy();
  });
  it('tarmoq qatlami: haqiqiy yozish so‘rovi keshni unutadi, ombor o‘qishi (POST) — yo‘q', async () => {
    const q = qatlamYarat((async () => new Response('{}')) as typeof fetch, () => 'https://x');
    const post = (yol: string, b: object) => q.fetch('/api/' + yol, { method: 'POST', body: JSON.stringify(b) });
    await m29SvodKeshdan(K, 7); await post('ombor-buyruq', { amal: 'qoldiq' }); expect(m29SvodKeshda(K, 7)).toBeTruthy();
    await post('sb-yoz', { amal: 'm29_bajar_v2', kompaniya_id: 1, obyekt_id: 8 }); expect(m29SvodKeshda(K, 7)).toBeTruthy();
    await post('ombor-buyruq', { amal: 'yoz', obyekt_id: 7 }); expect(m29SvodKeshda(K, 7)).toBeUndefined();
  });
});
