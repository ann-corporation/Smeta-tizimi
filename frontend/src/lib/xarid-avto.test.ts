import { describe, expect, it } from 'vitest';
import { aniqTaklif, boshObyekt, materialVariantlari, oxirgiObyektOl, oxirgiObyektSaqla, skladTanla } from './xarid-avto';

describe('xarid: obyektni oldindan tanlash', () => {
  it('ish joyi -> oxirgi -> yagona; ro‘yxatda yo‘q id olinmaydi', () => {
    expect(boshObyekt({ obyektIdlar: [1, 2, 3], ishJoyi: 2, oxirgi: 3 })).toEqual({ id: 2, manba: 'ish_joyi' });
    expect(boshObyekt({ obyektIdlar: [1, 2, 3], ishJoyi: 9, oxirgi: 3 })).toEqual({ id: 3, manba: 'oxirgi' });
    expect(boshObyekt({ obyektIdlar: [7], ishJoyi: null, oxirgi: null })).toEqual({ id: 7, manba: 'yagona' });
    expect(boshObyekt({ obyektIdlar: [1, 2], ishJoyi: null, oxirgi: null })).toBeNull();
  });
  it('oxirgi obyekt saqlanadi va o‘qiladi', () => {
    const m = new Map<string, string>();
    const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } };
    expect(oxirgiObyektOl(5, s)).toBeNull();
    oxirgiObyektSaqla(5, 42, s);
    expect(oxirgiObyektOl(5, s)).toBe(42);
    expect(oxirgiObyektOl(6, s)).toBeNull();
  });
});

describe('xarid: smeta materiallari', () => {
  const q = (nom: string, birlik: string, kat: string, smeta: number | null, qoldiq: number | null) => ({ nom, birlik, kat, smeta_hajm: smeta, qoldiq_hajm: qoldiq });
  it('faqat МАТ, nom+birlik bo‘yicha yig‘iladi, qoldiq katta birinchi', () => {
    const r = materialVariantlari([q('Цемент М400', 'т', 'МАТ', 10, 4), q('цемент  м400', 'т', 'МАТ', 5, 1), q('Кран', 'маш.-ч', 'МАШ', 3, 3), q('Песок', 'м3', 'MAT', 20, 20)]);
    expect(r.map((x) => x.nomi)).toEqual(['Песок', 'Цемент М400']);
    expect(r[1]).toMatchObject({ birligi: 'т', smeta: 15, qoldiq: 5 });
  });
  it('noma‘lum qoldiq 0 bo‘lmaydi', () => {
    const r = materialVariantlari([q('Кирпич', 'шт', 'МАТ', 100, 40), q('Кирпич', 'шт', 'МАТ', 50, null)]);
    expect(r[0]).toMatchObject({ smeta: 150, qoldiq: null });
  });
});

describe('xarid: ombor va taklif', () => {
  it('obyektga bog‘langan ombor, bo‘lmasa birinchi', () => {
    const s = [{ id: 1, obyektlar: [{ obyekt_id: 10 }] }, { id: 2, obyektlar: [{ obyekt_id: 20 }] }];
    expect(skladTanla(s, 20)).toBe(2);
    expect(skladTanla(s, 99)).toBe(1);
    expect(skladTanla([], 1)).toBeNull();
  });
  it('faqat aynan shu nomli taklif', () => {
    const t = [{ nomi: 'Цемент М500', birligi: 'т' }, { nomi: 'Цемент М400', birligi: 'т' }];
    expect(aniqTaklif(t, 'цемент м400', 'т')?.nomi).toBe('Цемент М400');
    expect(aniqTaklif(t, 'Цемент', 'т')).toBeNull();
  });
});
