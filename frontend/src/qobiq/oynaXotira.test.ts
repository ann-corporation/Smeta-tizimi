import { describe, expect, it } from 'vitest';
import { oynaXotiraYangila } from './AsbobOyna';
import { OYNA_BOR_XABARI, xabardanOynaYol } from './oynaXabar';

const y = (id: number, manzil: string, joriy = manzil, yuklandi = true) => ({ id, kompKey: '1', manzil, joriy, sarlavha: '', yuklandi, tegdi: id });

describe('Qobiq oyna xotirasi — bir sahifa uchun bitta oyna', () => {
  it('ochiq «Obyektlar» oynasida «+ Yangi obyekt» yangi oyna ochmaydi, ichida ?yangi=1 ga o‘tadi', () => {
    const n = oynaXotiraYangila([y(1, '/admin/obyektlar')], '1', { manzil: '/admin/obyektlar?yangi=1' }, 10, 2);
    expect(n.faolId).toBe(1);
    expect(n.royxat).toHaveLength(1);
    expect(n.yonalt).toBe('/admin/obyektlar?yangi=1');
    expect(n.royxat[0].joriy).toBe('/admin/obyektlar?yangi=1');
  });
  it('ikkinchi «+» bosilishi ham ishlaydi (oyna parametrni olib tashlagan)', () => {
    const n = oynaXotiraYangila([y(1, '/admin/obyektlar?yangi=1', '/admin/obyektlar')], '1', { manzil: '/admin/obyektlar?yangi=1' }, 10, 2);
    expect(n.faolId).toBe(1);
    expect(n.yonalt).toBe('/admin/obyektlar?yangi=1');
  });
  it('oyna aytgan joriy manzil bilan bir xil bo‘lsa hech narsa yuborilmaydi', () => {
    const n = oynaXotiraYangila([y(1, '/admin/obyektlar?yangi=1', '/admin/obyektlar')], '1', { manzil: '/admin/obyektlar' }, 10, 2);
    expect(n.yonalt).toBeNull();
  });
  it('hali yuklanmagan oynaga yo‘l yuborilmaydi; boshqa sahifa — yangi oyna', () => {
    expect(oynaXotiraYangila([y(1, '/admin/obyektlar', '/admin/obyektlar', false)], '1', { manzil: '/admin/obyektlar?yangi=1' }, 10, 2).faolId).toBe(2);
    expect(oynaXotiraYangila([y(1, '/admin/obyektlar')], '1', { manzil: '/admin/tokenlar' }, 10, 2).faolId).toBe(2);
  });
  it('otadan kelgan xabar faqat o‘z origin va /admin ichida', () => {
    const o = 'https://qurai.uz';
    expect(xabardanOynaYol({ tur: OYNA_BOR_XABARI, yol: '/admin/obyektlar?yangi=1' }, o, o)).toBe('/admin/obyektlar?yangi=1');
    expect(xabardanOynaYol({ tur: OYNA_BOR_XABARI, yol: '/admin/obyektlar' }, 'https://evil.example', o)).toBeNull();
    expect(xabardanOynaYol({ tur: OYNA_BOR_XABARI, yol: '/login' }, o, o)).toBeNull();
    expect(xabardanOynaYol({ tur: OYNA_BOR_XABARI, yol: '/admin/../x' }, o, o)).toBeNull();
    expect(xabardanOynaYol({ tur: 'boshqa', yol: '/admin/obyektlar' }, o, o)).toBeNull();
  });
});
