import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hujjatKorinishi } from '../hujjat-yozuvchi/korinish';
import { hujjatKodi } from '../hujjat-katalog/turlar';
import { asbobAkti, asbobKartochkasi } from './hujjat';
import { asbobKategoriyalari, asbobYozadi, butunSon, kartochkaQatorlari, kimdaGuruhla, mumkinHarakatlar, olchovmi, qaytarishQatorlari, type AsbobHarakat, type AsbobQolda } from './model';

// Faqat sintetik ma'lumot.
const lot = (p: Partial<AsbobQolda>): AsbobQolda => ({ asbob_id: 1, nom: 'Drel', inv_raqam: 'I-1', zavod_raqam: null, hisob_turi: 'dona', birlik: 'шт', kadr_id: 1, ism: 'Birinchi', lavozim: null, kadr_faol: true, obyekt_id: null, obyekt: null, soni: 1, sana: '2026-12-01', muddat: null, kechikkan: 0, ...p });
const har = (p: Partial<AsbobHarakat>): AsbobHarakat => ({ id: 1, operatsiya_id: 7, asbob_id: 1, nom: 'Drel', inv_raqam: 'I-1', zavod_raqam: 'Z-1', birlik: 'шт', amal: 'berish', soni: 1, dan: 'ombor', ga: 'kadr', sana: '2026-12-01', qaytarish_muddati: '2026-12-10',
  dan_kadr_id: null, dan_ism: null, dan_obyekt: null, ga_kadr_id: 1, ga_ism: 'Birinchi', ga_obyekt: 'Obyekt A', sabab: null, izoh: null, storno_of: null, bekor: false, ...p });
const matn = (b: Uint8Array) => hujjatKorinishi(b).flatMap((v) => v.qatorlar.map((q) => q.kataklar.map((k) => k.matn).join(' | '))).join('\n');

describe('asbob modeli', () => {
  it('kimda: odam va obyekt bo‘yicha; kechikkani bor tepada, obyektsiz alohida', () => {
    const l = [lot({}), lot({ asbob_id: 2, soni: 30, obyekt_id: 8, obyekt: 'Obyekt A' }), lot({ asbob_id: 3, kadr_id: 2, ism: 'Zokir', kadr_faol: false, obyekt_id: 8, obyekt: 'Obyekt A', soni: 4, kechikkan: 3 })];
    expect(kimdaGuruhla(l, 'odam').map((g) => [g.nom, g.jami, g.kechikkan, g.kadrId, g.kadrFaol])).toEqual([['Zokir', 4, 3, 2, false], ['Birinchi', 31, 0, 1, true]]);
    expect(kimdaGuruhla(l, 'obyekt').map((g) => [g.nom, g.jami, g.kadrId])).toEqual([['Obyekt A', 34, null], ['', 1, null]]);
  });
  it('mumkin harakatlar faqat bor joydan; odamdagi asbobga ombordan harakat yo‘q', () => {
    const s = (p: object) => ({ jami: 1, ombor: 0, kadr: 0, yaroqsiz: 0, tamir: 0, yoqolgan: 0, chiqarilgan: 0, ...p });
    const n = (a: Parameters<typeof mumkinHarakatlar>[0]) => mumkinHarakatlar(a).map((x) => `${x.amal}<${x.dan ?? ''}:${x.chegara ?? ''}`);
    expect(n({ hisob_turi: 'dona', soni: s({ kadr: 1 }) })).toEqual([]);
    expect(n({ hisob_turi: 'dona', soni: s({ chiqarilgan: 1 }) })).toEqual([]);
    expect(n({ hisob_turi: 'dona', soni: s({ jami: 0 }) })).toEqual(['kirim<:1']);
    expect(n({ hisob_turi: 'dona', soni: s({ yaroqsiz: 1 }) })).toEqual(['tamirga<yaroqsiz:1', 'chiqarish<yaroqsiz:1']);
    expect(n({ hisob_turi: 'dona', soni: s({ tamir: 1 }) })).toEqual(['tamirdan<tamir:1']);
    expect(n({ hisob_turi: 'soni', soni: s({ jami: 20, ombor: 5, kadr: 13, yoqolgan: 2 }) })).toEqual(['berish<ombor:5', 'kirim<:', 'topildi<yoqolgan:2', 'shikast<ombor:5', 'tamirga<ombor:5', 'yoqotish<ombor:5', 'chiqarish<yoqolgan:2', 'chiqarish<ombor:5']);
  });
  it('butun son: kasr, nol, manfiy, matn rad', () => { expect(['12', ' 7 ', '0', '-1', '1,5', '1.5', 'abc', '', '1000001'].map(butunSon)).toEqual([12, 7, null, null, null, null, null, null, null]); });
  it('qaytarish: faqat belgilangani; ortiq son yoki sababsiz shikast — yozilmaydi', () => {
    const l = [lot({ asbob_id: 1 }), lot({ asbob_id: 2, soni: 30, obyekt_id: 8 })]; const x = { olindi: true, soni: '1', holat: 'yaroqli' as const, sabab: '' };
    expect(qaytarishQatorlari(l, { '1:': { ...x, olindi: false }, '2:8': { ...x, soni: '12' } })).toEqual([{ asbob_id: 2, obyekt_id: 8, soni: 12, holat: 'yaroqli' }]);
    expect(qaytarishQatorlari(l, { '2:8': { ...x, soni: '31' } })).toBeNull();
    expect(qaytarishQatorlari(l, { '1:': { ...x, holat: 'yoqolgan', sabab: ' x ' } })).toBeNull();
    expect(qaytarishQatorlari(l, { '1:': { ...x, holat: 'shikastlangan', sabab: ' Singan ' } })).toEqual([{ asbob_id: 1, obyekt_id: null, soni: 1, holat: 'shikastlangan', sabab: 'Singan' }]);
    expect(qaytarishQatorlari(l, {})).toBeNull();
  });
  it('kategoriyalar material katalogidan; bazadagi qolipga mos', () => {
    const l = asbobKategoriyalari('ru'); const sql = readFileSync(join(process.cwd(), '../supabase/migrations/20270303161000_t2_ombor_asbob_v1.sql'), 'utf8');
    const qolip = new RegExp(/kategoriya ~ '([^']+)'/.exec(sql)![1]);
    expect(l[0]).toEqual({ kod: 'asbob_sarf', nom: 'Инструмент, инвентарь и расходники' }); expect(l.every((x) => qolip.test(x.kod))).toBe(true);
    expect(l.filter((x) => olchovmi(x.kod)).map((x) => x.nom)).toEqual(['Измерительный инструмент']);
  });
});

describe('asbob hujjatlari (ruscha, namuna)', () => {
  it('berish akti: tomonlar, muddat, qatorlar; bekor qilingani kirmaydi; pul yo‘q', () => {
    const b = asbobAkti({ tashkilot: 'Sinov MCHJ', sklad: 'Sinov sklad', harakatlar: [har({ id: 2, asbob_id: 2, nom: 'Xomut', inv_raqam: null, soni: 30 }), har({}), har({ id: 3, nom: 'Bekor asbob', bekor: true })] })!;
    const m = matn(b);
    for (const s of ['АКТ ПРИЁМА-ПЕРЕДАЧИ ИНСТРУМЕНТА (namuna)', '№ 7 от 01.12.2026', 'Sinov MCHJ', 'Birinchi', '10.12.2026', 'Obyekt A', 'Xomut', 'СДАЛ', 'ПРИНЯЛ']) expect(m).toContain(s);
    expect(m.indexOf('Drel')).toBeLessThan(m.indexOf('Xomut')); expect(m).not.toContain('Bekor asbob'); expect(m).not.toMatch(/сум|цена|стоимость/i);
  });
  it('akt ombori — harakatning o‘zidan: asbob keyin boshqa omborga o‘tsa ham eski akt o‘zgarmaydi', () => {
    const m = matn(asbobAkti({ sklad: 'Yangi ombor', harakatlar: [har({ sklad: 'Eski ombor' })] })!);
    expect(m).toContain('Eski ombor'); expect(m).not.toContain('Yangi ombor');
  });
  it('yozish: omborchi yoki prorab ruxsati; hujjat o‘qiydigan rol — yo‘q', () => {
    expect([['warehouse.write'], ['warehouse.receive'], ['document.read', 'document.write', 'warehouse.read'], [], null].map(asbobYozadi)).toEqual([true, true, false, false, true]);
  });
  it('qaytarish aktida holat yoziladi; faqat ombor ichidagi harakatdan akt yo‘q', () => {
    const q = { dan: 'kadr', dan_kadr_id: 1, dan_ism: 'Birinchi', ga_kadr_id: null, ga_ism: null, ga_obyekt: null, qaytarish_muddati: null };
    const m = matn(asbobAkti({ sklad: 'S', harakatlar: [har({ ...q, amal: 'qaytarish' }), har({ ...q, id: 2, amal: 'shikast', sabab: 'Patron singan' }), har({ ...q, id: 3, amal: 'yoqotish', sabab: 'Topilmadi' })] })!);
    for (const s of ['исправен', 'повреждён', 'утерян', 'Patron singan']) expect(m).toContain(s);
    expect(m).not.toContain('Срок возврата');
    expect(asbobAkti({ sklad: 'S', harakatlar: [har({ amal: 'tamirga', dan: 'yaroqsiz', ga: 'tamir', ga_kadr_id: null, ga_ism: null })] })).toBeNull();
  });
  it('kartochka: berildi/topshirdi ustunlari, qolgani, to‘liq emasligi', () => {
    const h = [har({ id: 1, soni: 10 }), har({ id: 2, amal: 'qaytarish', dan_kadr_id: 1, ga_kadr_id: null, soni: 4 }), har({ id: 3, bekor: true }), har({ id: 4, amal: 'storno', ga_kadr_id: null, storno_of: 3 }), har({ id: 5, amal: 'topshirish', dan_kadr_id: 2, ga_kadr_id: 1 })];
    expect(kartochkaQatorlari(h, 1).map((x) => [x.h.id, x.berildi, x.qaytdi])).toEqual([[1, 10, null], [2, null, 4], [5, 1, null]]);
    const d = { bugun: '2026-12-26', kadr: { kadr_id: 1, ism: 'Birinchi', lavozim: 'Usta' }, asboblar: [{ ...lot({ soni: 6, muddat: '2026-12-10', kechikkan: 6 }), sklad_id: 9, sklad: 'S' }], harakatlar: h, harakatlar_jami: 700 };
    const m = matn(asbobKartochkasi({ d }));
    for (const s of ['КАРТОЧКА УЧЁТА ВЫДАННОГО ИНСТРУМЕНТА', 'Числится за работником на 26.12.2026', 'срок истёк', 'Показаны последние 5 из 700 записей.']) expect(m).toContain(s);
    expect(matn(asbobKartochkasi({ d: { ...d, asboblar: [] } }))).toContain('инструмент не числится');
  });
  it('hujjat turlari katalogda', () => { expect(['asbob_qabul_akti', 'asbob_kartochka'].map(hujjatKodi)).toEqual(['asbob_qabul_akti', 'asbob_kartochka']); });
});
