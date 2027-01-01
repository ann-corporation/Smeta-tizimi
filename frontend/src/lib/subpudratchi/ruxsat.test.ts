import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { AMALLAR } from '../reestr/amal';
import { amalRoyxati, ruxsatBormi } from '../reestr/amal-motor';
import { sahifaVaAmalQidir } from '../reestr/qidiruv';
import { SUB_BOSHQARUV_ROLLARI, subBoshqaraOladi } from './ruxsat';

const dir = resolve(__dirname, '../../../../supabase/migrations');
/** Funksiyaning eng oxirgi migratsiyadagi `when '<amal>' then p_rol in (...)` ro'yxati. */
function sqlRollari(fn: string, amal: string): string[] {
  const topilgan = readdirSync(dir).filter((f) => f.endsWith('.sql') && !/rollback|acceptance/.test(f)).sort()
    .flatMap((f) => [...readFileSync(resolve(dir, f), 'utf8').matchAll(new RegExp(`function public\\.${fn}\\(p_rol text, p_amal text\\)[\\s\\S]*?when '${amal}'\\s+then p_rol in \\(([^)]*)\\)`, 'g'))].map((m) => m[1]));
  return [...(topilgan.at(-1) ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]).sort();
}

describe('subpudrat amallari: server rad etadigan rolga ochiq emas', () => {
  const sub = AMALLAR.filter((a) => a.kalit.startsWith('sub.') && a.turi === 'yozish');
  const prorab = { permissions: ['f2.prepare', 'narx.read'], superadmin: false, rol: 'prorab' };

  it('ekran ro‘yxati = server IKKALA ro‘yxatda ham ruxsat bergan rollar', () => {
    const boshqarish = sqlRollari('_t2_sub_rol_ok', 'boshqarish'), taqdim = sqlRollari('_t2_tomon_rol_ok', 'taqdim');
    expect(boshqarish.length).toBeGreaterThan(3); expect(taqdim.length).toBeGreaterThan(3);
    expect(boshqarish).toEqual([...SUB_BOSHQARUV_ROLLARI].sort());
    // Bosh muhandis texnik hujjatni tomonga taqdim etadi, subpudratni boshqarmaydi: tugma unga chiqmaydi.
    expect(taqdim.filter((r) => !boshqarish.includes(r))).toEqual(['bosh_muhandis']);
    expect(boshqarish.filter((r) => !taqdim.includes(r))).toEqual([]);
  });
  it('prorab, brigadir, usta — yo‘q; PTO va rahbar — ha; noma‘lum rol va superadmin yashirilmaydi', () => {
    for (const r of ['prorab', 'brigadir', 'usta', 'bugalter', 'kuzatuvchi']) expect(subBoshqaraOladi(r), r).toBe(false);
    for (const r of ['pto', 'boss', 'rahbar', null, undefined]) expect(subBoshqaraOladi(r), String(r)).toBe(true);
    expect(subBoshqaraOladi('prorab', true)).toBe(true);
  });
  it('reestrdagi HAR subpudrat yozuvida rol ro‘yxati bor', () => {
    expect(sub.length).toBeGreaterThanOrEqual(9);
    for (const a of sub) expect(a.rollar, a.kalit).toEqual(SUB_BOSHQARUV_ROLLARI);
  });
  it('yordamchi, tezkor amal va qidiruv prorabga taklif qilmaydi, PTO ga qiladi', () => {
    for (const a of sub) {
      expect(ruxsatBormi(a, prorab), a.kalit).toBe(false);
      expect(ruxsatBormi(a, { ...prorab, rol: 'pto' }), a.kalit).toBe(true);
    }
    expect(amalRoyxati(prorab).some((a) => a.kalit.startsWith('sub.'))).toBe(false);
    const band = [{ yol: '/admin/subpudratchi', nom: 'Ishlarim', guruh: 'Subpudrat' }];
    const top = (rol: string) => sahifaVaAmalQidir('sub aktni yubor', band, ['f2.prepare'], rol).some((x) => x.kalit === 'amal:sub.akt_yubor');
    expect(top('prorab')).toBe(false); expect(top('pto')).toBe(true);
  });
});
