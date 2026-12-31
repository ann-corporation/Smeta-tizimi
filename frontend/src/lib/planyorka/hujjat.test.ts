import { describe, expect, it } from 'vitest';
import { hujjatKorinishi } from '../hujjat-yozuvchi';
import type { PlanyorkaBand, PlanyorkaTafsilot } from '../../api/t2-planyorka';
import { imzoRoli, planyorkaHujjat } from './hujjat';

const band = (o: Partial<PlanyorkaBand>): PlanyorkaBand => ({ id: 1, tartib: 1, matn: 'Beton sinfini tasdiqlash', ijrochi_kompaniya_id: 11, ijrochi_nom: 'Sinov Buyurtmachi', ijrochi_foydalanuvchi_id: null, ijrochi_ism: null,
  muddat: '2027-03-06', topshiriq_id: 5, holat: 'qabul_qilindi', topshiriq_versiya: 2, yonalish: 'mendan', izoh: null, kechikkan: true, ...o });
const d: PlanyorkaTafsilot = {
  bayon: { id: 1, raqam: 3, sana: '2027-03-04', joy: 'Shtab', izoh: 'Kun tartibi', holat: 'yakunlandi', versiya: 2, obyekt_id: 101, obyekt_nom: 'A blok', egasi_id: 1, egasi_nom: 'Sinov Pudrat', egasimi: true, yakunlandi: null },
  tomonlar: [{ kompaniya_id: 1, nom: 'Sinov Pudrat', rol: 'pudratchi', vakillar: 'Prorab' }, { kompaniya_id: 11, nom: 'Sinov Buyurtmachi', rol: 'zakazchik', vakillar: null }, { kompaniya_id: 31, nom: 'Sinov Nazorat', rol: 'texnadzor', vakillar: null }],
  bandlar: [band({}), band({ id: 2, tartib: 2, matn: 'Ma’lumot', ijrochi_kompaniya_id: null, ijrochi_nom: null, muddat: null, holat: null, topshiriq_id: null, kechikkan: false })],
  oldingi: [{ ...band({ id: 9, matn: 'Eski qaror', holat: 'rad', kechikkan: false }), raqam: 2, sana: '2027-02-25' }],
};
const matnlar = (x: PlanyorkaTafsilot) => JSON.stringify(hujjatKorinishi(planyorkaHujjat(x, '2027-03-08').bytes));

describe('Протокол совещания', () => {
  it('qaror, mas’ul, muddat, holat, oldingi qarorlar va qatnashgan tomonlar imzosi chiqadi', () => {
    const m = matnlar(d);
    for (const s of ['ПРОТОКОЛ СОВЕЩАНИЯ № 3', 'Состояние исполнения на 08.03.2027', 'Beton sinfini tasdiqlash', 'Sinov Buyurtmachi', '06.03.2027', 'Принято к исполнению (срок истёк)', 'К сведению',
      'Неисполненные решения предыдущих совещаний', 'Eski qaror (протокол № 2 от 25.02.2027)', 'Отклонено', 'ЗАКАЗЧИК', 'ТЕХНАДЗОР', 'ПОДРЯДЧИК']) expect(m).toContain(s);
    expect(m).not.toContain('СУБПОДРЯДЧИК');
    expect(planyorkaHujjat(d, '2027-03-08').faylNomi).toMatch(/\.xlsx$/);
  });
  it('qoralama tasdiqlangan hujjatga o‘xshamaydi', () => {
    const m = matnlar({ ...d, bayon: { ...d.bayon, holat: 'qoralama', raqam: null }, oldingi: [] });
    expect(m).toContain('(проект, не утверждён)'); expect(m).not.toContain('№ 3'); expect(m).not.toContain('Неисполненные');
  });
  it('noma’lum rol imzo blokiga taxmin bilan qo‘yilmaydi', () => { expect([imzoRoli('bank', false), imzoRoli(null, false), imzoRoli('Zakazchik ', false), imzoRoli(null, true)]).toEqual([null, null, 'ЗАКАЗЧИК', 'ПОДРЯДЧИК']); });
});
