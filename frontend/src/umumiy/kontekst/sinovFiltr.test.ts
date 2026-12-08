import { describe, expect, it } from 'vitest';
import { korinadiganlar, sinovNomiMi } from './sinovFiltr';

const j = (id: number, nom: string, turi: 'shaxsiy' | 'tashkilot' = 'tashkilot') => ({ id, nom, turi });

describe('sinovFiltr', () => {
  it('SINOV/test so‘zi bor nom — sinov; oddiy nom — emas', () => {
    expect(sinovNomiMi('SINOV Pudratchi 3')).toBe(true);
    expect(sinovNomiMi('Test kompaniya')).toBe(true);
    expect(sinovNomiMi('NEW TIMES BUILDINGS')).toBe(false);
    expect(sinovNomiMi('Kontestant MChJ')).toBe(false);
  });
  it('oddiy foydalanuvchi: sinov va takroriy shaxsiylar yashirin, joriy joy hech qachon', () => {
    const l = [j(1, 'Shaxsiy — A', 'shaxsiy'), j(2, 'Shaxsiy — B', 'shaxsiy'), j(3, 'SINOV 1'), j(4, 'Haqiqiy MChJ')];
    expect(korinadiganlar(l, {}).korinadi.map((x) => x.id)).toEqual([1, 4]);
    expect(korinadiganlar(l, { joriyId: 3 }).korinadi.map((x) => x.id)).toEqual([1, 3, 4]);
    expect(korinadiganlar(l, { joriyId: 2 }).korinadi.map((x) => x.id)).toEqual([2, 4]);
  });
  it('superadmin tugmasi (hammasi) — hammasi ko‘rinadi; natija bo‘sh bo‘lsa filtr qo‘llanmaydi', () => {
    const l = [j(3, 'SINOV 1'), j(5, 'SINOV 2')];
    expect(korinadiganlar(l, { hammasi: true }).korinadi).toHaveLength(2);
    expect(korinadiganlar(l, {}).korinadi).toHaveLength(2);
    expect(korinadiganlar(l, {}).yashirin).toBe(0);
  });
});
