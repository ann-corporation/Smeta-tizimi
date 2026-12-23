// Imzo yo'li: tartib, kutilayotganlar, yozilmagan vaqt o'ylab topilmaydi, eski hujjat halol aytiladi. Sintetik ma'lumot.
import { describe, expect, it } from 'vitest';
import { qrImzoYoli, YOLI_MATNI } from './qr-dalil';

const O = { tomon: null, kompaniya: 'Pudrat MChJ', chiqarilgan: '2027-01-02T00:00:00Z' };
const D = (o: Record<string, unknown> = {}) => ({ ok: true, boglangan: true, yoli: [], yol: [], summa: null, chiqargan: { kim: null, tashkilot: 'Pudrat MChJ', vaqt: '2027-01-02T00:00:00Z' }, ...o });
const q = (o: Record<string, unknown>) => ({ tur: 'zanjir', holat: 'bajarildi', usul: 'hisob', rol: 'pto', vaqt: '2027-02-03T07:15:00Z', ...o });
const imzo = { imzolovchi: 'Sinov Boss', rol: 'boss', nomidan_kompaniya: 'Pudrat MChJ', usul: 'tizim', vaqt: '2027-02-01T05:00:00Z', holat: 'haqiqiy' };

describe('qrImzoYoli', () => {
  it('bajarilganlar vaqt bo\'yicha, keyin navbatdagi, keyin kutilayotgan; elektron imzo ham shu ro\'yxatda', () => {
    const y = qrImzoYoli(D({ yoli: [q({ holat: 'kutilmoqda', rol: 'buyurtmachi', vaqt: null }), q({ holat: 'navbatda', rol: 'boss', vaqt: null }), q({}), q({ tur: 'qogoz_imzo', usul: 'qogoz', vaqt: null, sana: '2027-02-02' })] }), [imzo], O);
    expect(y.qadamlar.map((x) => [x.nom, x.holat, x.rol])).toEqual([['Elektron imzo', 'bajarildi', 'Rahbar'], ['Qog‘ozda imzolangan', 'bajarildi', 'PTO'], ['Tasdiqlash', 'bajarildi', 'PTO'], ['Tasdiqlash', 'navbatda', 'Rahbar'], ['Tasdiqlash', 'kutilmoqda', 'Buyurtmachi']]);
    expect(y.holat).toBe('qisman'); expect(y.qadamlar[2].vaqt).toBe('2027-02-03T07:15:00Z'); expect(y.qadamlar[1]).toMatchObject({ vaqt: null, sana: '2027-02-02' });
  });
  it('holatlar: bor, kutilmoqda, yo\'q, eski, o\'qilmadi, nashrsiz imzo', () => {
    const h = (d: Record<string, unknown> | null, o = {}) => qrImzoYoli(d, [], { ...O, ...o }).holat;
    expect([h(D({ yoli: [q({})] })), h(D({ yoli: [q({ holat: 'kutilmoqda' })] })), h(D()), h(D({ boglangan: false })), h(null), h(null, { nashrsiz: true })]).toEqual(['bor', 'kutilmoqda', 'yoq', 'eski', 'oqilmadi', 'yoq']);
    expect(YOLI_MATNI.eski).toContain('tekshiruv tizimidan oldin'); expect(YOLI_MATNI.oqilmadi).toContain('imzo yo‘q degani emas');
  });
  it('buzilgan imzo bajarilgan hisoblanmaydi; imzodan keyin o\'zgargan fayl alohida aytiladi', () => {
    expect(qrImzoYoli(D(), [{ ...imzo, holat: 'xesh_mos_emas' }], O).qadamlar[0].holat).toBe('yaroqsiz');
    expect(qrImzoYoli(D(), [{ ...imzo, holat: 'hujjat_ozgargan' }], O).qadamlar[0].holat_nom).toBe('Imzodan keyin fayl o‘zgargan yoki o‘chirilgan');
  });
  it('eski tasdiq: ism va vaqt null, sababi usulda; notanish bosqich va buzuq vaqt tashlanadi', () => {
    const y = qrImzoYoli(D({ yoli: [{ tur: 'tasdiqladi', holat: 'bajarildi', usul: 'yozilmagan', vaqt: 'kecha', kim: '' }, { tur: 'yangi', holat: 'bajarildi' }, { tur: 'zanjir', holat: 'x' }] }), [], O);
    expect(y.qadamlar).toHaveLength(1); expect(y.qadamlar[0]).toMatchObject({ kim: null, vaqt: null, usul: 'Kim va qachon tasdiqlagani yozilmagan (eski akt)' });
  });
  it('SQL hali yo\'q: tomonning tasdiqlash yo\'li ishlatiladi; summa null 0 bo\'lmaydi', () => {
    const tomon = { chiqargan: 'Sinov Pto', zanjir: { holat: 'jarayonda', raund: 1, qadamlar: [{ tartib: 1, rol: 'pto', kompaniya: 'A', holat: 'tasdiqlandi', kim: 'Sinov Pto', vaqt: '2027-02-03T07:15:00Z' }, { tartib: 2, rol: 'boss', kompaniya: 'A', holat: 'navbat', kim: null, vaqt: null }] } };
    const y = qrImzoYoli(null, [], { ...O, tomon: tomon as never });
    expect(y.qadamlar.map((x) => x.holat)).toEqual(['bajarildi', 'navbatda']); expect(y.chiqargan).toEqual({ kim: 'Sinov Pto', tashkilot: 'Pudrat MChJ', vaqt: O.chiqarilgan });
    expect(y.summa).toBeNull(); expect(qrImzoYoli(D({ summa: 0 }), [], O).summa?.qiymat).toBe(0);
  });
});
