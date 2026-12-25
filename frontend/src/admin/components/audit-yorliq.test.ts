import { describe, expect, it } from 'vitest';
import { LUGAT_EN, LUGAT_RU } from '../../i18n/lugat';
import { AMAL_YORLIQ, FEL_YORLIQ, HOLAT_YORLIQ, MODUL_YORLIQ, amalNomi, hujjatMatni, modulNomi } from './audit-yorliq';

describe('audit yorliqlari', () => {
  it('ichki kod hech qachon ekranga chiqmaydi', () => {
    expect(amalNomi('bux_storno')).toBe('Provodka storno qilindi');
    expect(amalNomi('hr_xodim_saqla')).toBe('Xodim saqlandi');
    expect(amalNomi('yangi_narsa_saqla')).toBe('Saqlandi');
    expect(amalNomi('mutlaqo_nomalum')).toBe('O‘zgarish');
    expect(amalNomi('holat: faol → bekor')).toBe('Holat: faol → bekor qilingan');
    expect(amalNomi(null)).toBe('—');
    expect(modulNomi('buxgalteriya')).toBe('Buxgalteriya');
    expect(modulNomi('yangi_modul')).toBe('Boshqa');
  });
  it('hujjat ustuni: kalit=qiymat tafsilot yashiriladi, odam yozgan nom qoladi', () => {
    for (const x of ['id=373', 'kadr=6 amal=x', 'provodka=1 storno=2', 'order=5', '{"a":1}', 'bux_kassa_order']) expect(hujjatMatni(x)).toBe('—');
    expect(hujjatMatni('akt #12')).toBe('Akt №12');
    expect(hujjatMatni('F2-11/2026')).toBe('F2-11/2026');
    expect(hujjatMatni(null)).toBe('—');
  });
  it('har yorliqning ru/en tarjimasi bor', () => {
    const hammasi = [AMAL_YORLIQ, FEL_YORLIQ, MODUL_YORLIQ, HOLAT_YORLIQ].flatMap((x) => Object.values(x));
    expect(hammasi.filter((x) => !(x in LUGAT_RU) || !(x in LUGAT_EN))).toEqual([]);
  });
});
