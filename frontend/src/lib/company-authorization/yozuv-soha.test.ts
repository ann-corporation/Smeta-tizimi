import { describe, expect, it } from 'vitest';
import { ROLE_PERMISSIONS } from './effective-authorization';
import { BUYRUQ_SOHASI, WRITE_COMMAND_POLICY, YOZUV_SOHA_RUXSATI, buyruqSohasi, sohaYetadimi, writeCommandPermission, type YozuvSoha } from '../../../functions/_shared/write-command-policy';
import { TAKLIF_ROLLARI } from '../../api/t2-ish-joyi';
import { azoOzgaradimi, beriladiganRollar } from './azo-rollari';

/** Shlyuzdagi ikki qatlam birga: buyruq ruxsati (a|b — ikkalasidan biri) VA soha (document.write ning o'zi yetmaydigan yozuvlar). */
const otadi = (rol: string, amal: string, yuk: Record<string, unknown> = {}): boolean => {
  const r = (ROLE_PERMISSIONS as Record<string, readonly string[]>)[rol] ?? [];
  return writeCommandPermission(amal, yuk).split('|').some((p) => r.includes(p)) && sohaYetadimi(buyruqSohasi(amal, yuk), r, rol);
};
const rollar = Object.keys(ROLE_PERMISSIONS);
const otganlar = (amal: string, yuk: Record<string, unknown> = {}) => rollar.filter((r) => r !== 'superadmin' && r !== 'director' && otadi(r, amal, yuk)).sort();

describe('document.write ning o‘zi shartnoma, AOSR va omborga yetmaydi', () => {
  it('har soha uchun o‘tadigan lavozimlar ro‘yxati', () => {
    expect(otganlar('shartnoma_saqla')).toEqual(['admin', 'boss', 'prorab', 'pto', 'yurist']);
    expect(otganlar('aosr_yoz_v2')).toEqual(['admin', 'bosh_muhandis', 'boss', 'prorab', 'pto']);
    expect(otganlar('sklad_berdim_v1')).toEqual(['admin', 'boss', 'omborchi', 'prorab', 'pto']);
    expect(otganlar('sklad_kirim_import_v1')).toEqual(['admin', 'boss', 'prorab', 'pto']);
    expect(otganlar('sklad_kirish_nazorat_yoz_v1')).toEqual(['admin', 'bosh_muhandis', 'boss', 'inspektor', 'laborant', 'mehnat_muhofaza', 'prorab', 'pto', 'sifat']); // inspektor, sifat: quality.decide (#1358)
  });
  it.each(['geodezist', 'smetachi'])('%s hech bir sohaga document.write bilan kira olmaydi', (rol) => {
    for (const [amal, soha] of Object.entries(BUYRUQ_SOHASI)) if (soha !== 'savdo') expect([amal, otadi(rol, amal)]).toEqual([amal, false]);
  });
  it('smetachi o‘z hujjatini yozaveradi; geodezistda document.write yo‘q (uning yo‘li survey.write)', () => {
    expect(ROLE_PERMISSIONS.geodezist).toEqual(['company.read', 'self.work.read', 'survey.write']);
    expect(otadi('geodezist', 'hujjat_yoz')).toBe(false);
    expect(otadi('smetachi', 'hujjat_yoz')).toBe(true);
  });
  it('shaxsiy ruxsat ikkala tomonga ishlaydi', () => {
    expect(sohaYetadimi('shartnoma', ['document.write', 'project.write'], 'geodezist')).toBe(true);
    expect(sohaYetadimi('shartnoma', ['company.read'], 'yurist')).toBe(false);
    expect(sohaYetadimi('aosr', ['document.write'], 'pto')).toBe(false);
    expect(sohaYetadimi('aosr', undefined, 'pto')).toBe(false);
    expect(sohaYetadimi(null, undefined, undefined)).toBe(true);
  });
  it('tur va jadvalga qarab o‘zgaradigan buyruqlar', () => {
    expect(buyruqSohasi('resurs_yarat_v2', { p_tur: 'sklad' })).toBe('ombor');
    expect(buyruqSohasi('resurs_yarat_v2', { p_tur: 'kadr' })).toBe('xodim');
    expect(buyruqSohasi('korzinkaga_tashlash', { p_jadval: 't2_obyekt' })).toBe('obyekt');
    expect(buyruqSohasi('korzinkaga_tashlash', { p_jadval: 't2_shaxsiy_smeta' })).toBeNull();
    expect(buyruqSohasi('constructor', {})).toBeNull();
  });
});

/** document.write ning o'zi yetadigan va shunday qoladigan yozuvlar. Yangi buyruq shu yerga yoki BUYRUQ_SOHASI ga ataylab yoziladi. */
const HUJJAT_ISHI = /^(hse_|mindmap_|lab_protokol_|aosr_ijro_|arxiv|korzinka|butunlay_ochirish$|resurs_)/;
const HUJJAT_ISHI_NOMI: readonly string[] = [
  'audit_yoz', 'catalog_observation_yoz_v1', 'demo_manba_belgila_v1', 'fayl_amal_v1', 'grafik_sozlama_saqla', 'grafik_yangilash', 'hujjat_ochir', 'hujjat_yoz', 'xato_yoz',
];
describe('to‘liqlik', () => {
  it('document.write ning o‘zi so‘raladigan har buyruq tasniflangan', () => {
    const qolgan = Object.keys(WRITE_COMMAND_POLICY).filter((a) => WRITE_COMMAND_POLICY[a] === 'document.write' && !BUYRUQ_SOHASI[a] && !HUJJAT_ISHI.test(a)).sort();
    expect(qolgan).toEqual([...HUJJAT_ISHI_NOMI].sort());
  });
  it('sohadagi har buyruq reyestrda bor va soha ruxsati bo‘sh emas', () => {
    for (const [amal, soha] of Object.entries(BUYRUQ_SOHASI)) {
      expect([amal, amal in WRITE_COMMAND_POLICY]).toEqual([amal, true]);
      expect(YOZUV_SOHA_RUXSATI[soha as YozuvSoha].length).toBeGreaterThan(0);
    }
  });
});

describe('a‘zoga lavozim berish', () => {
  it('taklif qilinadigan hamma lavozim beriladi; o‘z darajasi va undan yuqorisi — yo‘q', () => {
    expect(beriladiganRollar('admin')).toEqual([...TAKLIF_ROLLARI]);
    expect(beriladiganRollar('boss')).toEqual(['admin', ...TAKLIF_ROLLARI]);
    expect(beriladiganRollar('superadmin')).toEqual(['boss', 'admin', ...TAKLIF_ROLLARI]);
    for (const r of ['rahbar', 'pto', 'kadr', null]) expect(beriladiganRollar(r)).toEqual([]);
  });
  it('kimning lavozimi o‘zgaradi', () => {
    expect(azoOzgaradimi('admin', 'geodezist')).toBe(true);
    expect(azoOzgaradimi('admin', 'admin')).toBe(false);
    expect(azoOzgaradimi('admin', 'boss')).toBe(false);
    expect(azoOzgaradimi('boss', 'admin')).toBe(true);
    expect(azoOzgaradimi('boss', 'boss')).toBe(false);
    expect(azoOzgaradimi('superadmin', 'boss')).toBe(true);
    expect(azoOzgaradimi('superadmin', 'superadmin')).toBe(false);
    expect(azoOzgaradimi('pto', 'ishchi')).toBe(false);
  });
});
