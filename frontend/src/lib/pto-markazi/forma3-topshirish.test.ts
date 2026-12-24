import { describe, expect, it } from 'vitest';
import type { KompaniyaAzo } from '../../api/t2-men';
import type { Topshiriq } from '../../api/t2-topshiriq';
import { f3Havola, f3Tasdiqlaydi, f3Yaratadi, matnVaHavola, oluvchilar, topshirilgan } from './forma3-topshirish';

const azo = (id: number, rol: string, holat = 'faol') => ({ azolik_id: id, foydalanuvchi_id: id, rol, holat, login: `u${id}`, ism: null }) as KompaniyaAzo;
const ish = { shartnomaId: 3, oy: '2026-11', obyektId: 5, forma3Id: 9 };
const top = (matn: string | null, holat = 'berildi') => ({ id: 1, matn, holat }) as unknown as Topshiriq;

describe('Forma 3 ni topshirish: sof qism', () => {
  it('oluvchilar: faqat faol buxgalter va direktor, buxgalter birinchi (rahbar rolida yozish ruxsati yo‘q)', () => {
    expect(oluvchilar([azo(1, 'boss'), azo(2, 'pto'), azo(3, 'bugalter', 'bloklangan'), azo(4, 'rahbar'), azo(5, 'bugalter')]).map((a) => a.foydalanuvchi_id)).toEqual([5, 1]);
  });
  it('tasdiqlash PTO da yo‘q; noma‘lum rolda server hal qiladi', () => {
    expect(f3Tasdiqlaydi('pto')).toBe(false);
    expect(f3Tasdiqlaydi('bugalter')).toBe(true);
    expect(f3Yaratadi('prorab')).toBe(false);
    expect(f3Yaratadi(null)).toBe(true);
    expect(f3Tasdiqlaydi('pto', true)).toBe(true);
  });
  it('havola matndan qaytib o‘qiladi; tashqi manzil va javascript hech qachon havola bo‘lmaydi', () => {
    expect(matnVaHavola(`Shartnoma № 1\n${f3Havola(ish)}`)).toEqual({ matn: 'Shartnoma № 1', havola: '/admin/nakopitelniy?f3=shartnoma&shartnoma=3&davr=2026-11&obyekt=5&forma3=9' });
    for (const x of ['https://evil.test/admin/x', '//evil.test/admin/x', 'javascript:alert(1)', '/admin/../x', '/boshqa']) expect(matnVaHavola(`a\n${x}`).havola).toBeNull();
    expect(matnVaHavola(null)).toEqual({ matn: '', havola: null });
  });
  it('topshirilgani aynan shu Forma 3 bo‘yicha taniladi; bekor va rad hisobga kirmaydi', () => {
    const m = `x\n${f3Havola(ish)}`;
    expect(topshirilgan([top(m)], ish)).not.toBeNull();
    expect(topshirilgan([top(m, 'bekor'), top(m, 'rad')], ish)).toBeNull();
    expect(topshirilgan([top(m)], { ...ish, forma3Id: 10 })).toBeNull();
    expect(topshirilgan([top(m)], { ...ish, forma3Id: null })).toBeNull();
    expect(topshirilgan([top(m)], { ...ish, oy: '2026-10' })).toBeNull();
    expect(topshirilgan([top(null)], ish)).toBeNull();
  });
});
