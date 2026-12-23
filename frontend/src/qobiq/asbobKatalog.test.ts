import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LUGAT_EN as en, LUGAT_RU as ru } from '../i18n/lugat';
import { SAHIFALAR } from '../lib/reestr/sahifa';
import type { NavKontekst } from '../lib/nav/navFiltr';
import { ASBOB_KATALOG, asbobKatalogi, asbobMos, katalogIkoni, rangUslubi } from './asbobKatalog';

const SUPER: NavKontekst = { superadmin: true, rol: 'superadmin' };
const KUZATUVCHI: NavKontekst = { superadmin: false, rol: 'kuzatuvchi' };

describe('Asboblar katalogi (Variant A, 08 §1.7)', () => {
  it('6 guruh prototip tartibida; har asbob mavjud guruhda; kodlar takrorlanmaydi', () => {
    expect(ASBOB_KATALOG.guruhlar.map((g) => g.kod)).toEqual(['smeta', 'ijro', 'moliya', 'ombor', 'kadr', 'ai']);
    const kodlar = ASBOB_KATALOG.asboblar.map((a) => a.kod);
    expect(new Set(kodlar).size).toBe(kodlar.length);
    expect(ASBOB_KATALOG.asboblar).toHaveLength(39);
    for (const a of ASBOB_KATALOG.asboblar) expect(ASBOB_KATALOG.guruhlar.some((g) => g.kod === a.guruh), a.kod).toBe(true);
  });

  it('har asbobning ikoni, tavsifi bor; sahifa kalitlari sahifa reestrida mavjud; `keyin` da sahifa yo‘q', () => {
    for (const a of ASBOB_KATALOG.asboblar) {
      expect(a.tavsif.length, a.kod).toBeGreaterThan(5);
      expect(katalogIkoni(a.ikon), a.kod).toBeTruthy();
      for (const k of a.sahifalar) expect(SAHIFALAR.some((s) => s.kalit === k), `${a.kod}: ${k}`).toBe(true);
      if (a.keyin) expect(a.sahifalar).toEqual([]);
      else expect(a.sahifalar.length, a.kod).toBeGreaterThan(0);
    }
    for (const g of ASBOB_KATALOG.guruhlar) expect(Object.keys(rangUslubi(g.rang)).length).toBe(2);
  });

  it('guruh va asbob nomlari ru/en tarjimaga ega', () => {
    const matn = [...ASBOB_KATALOG.guruhlar.map((g) => g.nom), ...ASBOB_KATALOG.asboblar.flatMap((a) => [a.nom, a.tavsif])];
    expect(matn.filter((m) => !(m in ru) || !(m in en))).toEqual([]);
  });

  // Arxitektura o'zgardi: Windows/Android `AsbobKatalog.kt` endi guruh va asboblarni o'zi yozmaydi, shu reestrning `asbobKatalog` bo'limidan o'qiydi.
  // Eski tekshiruv (Kotlin matnida literal `AsbobGuruh("kod", "nom")`) o'rniga: Kotlin manbasi reestrdan o'qishini va qattiq ro'yxat yo'qligini tasdiqlaymiz;
  // mazmuniy paritet (guruh, asbob, ikon, tartib) Kotlin tomonida `QobiqParitetTest` (sayt JSON ini o'zi o'qiydi).
  it('AsbobKatalog.kt reestrdagi asbobKatalog dan o\u2018qiydi va qattiq guruh/asbob ro\u2018yxati yo\u2018q', () => {
    const kt = readFileSync(resolve(__dirname, '../../../android-native/shared/src/main/kotlin/uz/anncorp/smeta/core/qobiq/AsbobKatalog.kt'), 'utf8');
    expect(kt).toContain('asbobKatalog');
    expect(kt).toContain('QobiqIlova.reestr');
    expect(kt, 'qattiq guruh ro\u2018yxati qaytmasin').not.toMatch(/AsbobGuruh\(\s*"/);
    expect(kt, 'qattiq asbob ro\u2018yxati qaytmasin').not.toMatch(/AsbobTavsif\(\s*"/);
    for (const g of ASBOB_KATALOG.guruhlar) expect(kt.includes(`"${g.nom}"`), `${g.kod}: guruh nomi Kotlinda yozilgan bo\u2018lmasligi kerak`).toBe(false);
  });

  it('superadmin: hamma guruh va asbob (sahifasi bor — havola, yo‘q — Keyin); ruxsatsiz rol: faqat sahifasi ko‘rinadiganlar', () => {
    const hamma = asbobKatalogi(SUPER);
    expect(hamma.map((g) => g.kod)).toEqual(['smeta', 'ijro', 'moliya', 'ombor', 'kadr', 'ai']);
    const asboblar = hamma.flatMap((g) => g.asboblar);
    expect(asboblar.filter((a) => a.sahifa == null).map((a) => a.kod).sort()).toEqual(['kalk', 'normativ', 'sxema']);
    expect(asboblar.find((a) => a.kod === 'f2')?.sahifa?.qobiqYol.startsWith('/q/a/')).toBe(true);
    const oz = asbobKatalogi(KUZATUVCHI).flatMap((g) => g.asboblar);
    expect(oz.length).toBeLessThan(asboblar.length);
    for (const a of oz) if (!a.keyin) expect(a.sahifa, a.kod).toBeTruthy();
  });

  it('qidiruv nom yoki tavsif bo‘yicha', () => {
    const a = { nom: 'Ombor qoldig‘i', tavsif: 'Material qoldig‘i' };
    expect(asbobMos(a, '', (s) => s)).toBe(true);
    expect(asbobMos(a, 'MATERIAL', (s) => s)).toBe(true);
    expect(asbobMos(a, 'xyz', (s) => s)).toBe(false);
  });
});