import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BIRLIKLAR, AMALIY_KOD } from '../birlik/reestr';
import { HUJJAT_TURLARI_KATALOG } from '../hujjat-katalog/turlar';
import { MATERIAL_DARAXT } from '../material-katalog/daraxt';
import { TEXNIKALAR } from '../texnika/reestr';
import { KASBLAR, ESKI_KASB_KODLARI } from '../kasb/reestr';
import { BIRLIK_MANBA, KASB_MANBA, MATERIAL_MANBA, TEXNIKA_MANBA, hujjatManba } from './manba';
import { royxatQur, bandlarniQidir } from './royxat';

const MIG = readFileSync(resolve(process.cwd(), '../supabase/migrations/20270212013700_t2_variant_kengaytma_v1.sql'), 'utf8'); // vitest cwd = frontend
const ESKI_AMALIY = ['м', 'м²', 'м³', 'шт', 'комплект', 'т', 'кг'];

describe('tanlov manbalari', () => {
  it('har manbada takror kod yo‘q, har band guruhi bor, uz/ru/en to‘liq', () => {
    for (const m of [hujjatManba(), MATERIAL_MANBA, KASB_MANBA, TEXNIKA_MANBA, BIRLIK_MANBA]) {
      const kodlar = m.royxat.map((b) => b.kod);
      expect(new Set(kodlar).size).toBe(kodlar.length);
      const guruhlar = new Set(m.guruhlar.map((g) => g.kod));
      for (const b of m.royxat) { expect(guruhlar.has(b.guruh), b.kod).toBe(true); expect(b.uz && b.ru && b.en, b.kod).toBeTruthy(); }
    }
  });

  it('eski saqlangan qiymatlar hal bo‘ladi', () => {
    expect(hujjatManba().kodHal('f3')).toBeTruthy();
    expect(MATERIAL_MANBA.kodHal('agregat.qum')).toBe('agregat.qum');
    for (const k of ESKI_KASB_KODLARI) expect(KASB_MANBA.kodHal(k), k).toBe(k);
    expect(KASB_MANBA.kodHal('Prorab (ish yurituvchi)')).toBe('prorab');
    expect(KASB_MANBA.kodHal('Руководитель (директор)')).toBe('rahbar');
    expect(KASB_MANBA.kodHal('mening noyob lavozimim')).toBeNull();
    expect(TEXNIKA_MANBA.kodHal('Ekskavator')).toBe('ekskavator');
    expect(BIRLIK_MANBA.kodHal('м³')).toBe('m3');
    expect(BIRLIK_MANBA.kodHal('dona')).toBe('dona');
    expect(BIRLIK_MANBA.kodHal('100М3')).toBeNull(); // smeta normativ birligi bu manbaga tegishli emas
  });

  it('qidiruv: lotin, kirill, ru, apostrofsiz', () => {
    expect(bandlarniQidir(KASB_MANBA.royxat, 'payvandchi').length).toBeGreaterThan(2);
    expect(bandlarniQidir(KASB_MANBA.royxat, 'сварщик').length).toBeGreaterThan(2);
    expect(bandlarniQidir(MATERIAL_MANBA.royxat, 'арматур').length).toBeGreaterThan(0);
    expect(bandlarniQidir(TEXNIKA_MANBA.royxat, 'ekskavator').length).toBeGreaterThan(1);
    expect(bandlarniQidir(BIRLIK_MANBA.royxat, 'kub').some((b) => b.kod === 'm3')).toBe(true);
  });

  it('royxatQur: oxirgi + chastota birinchi, birlikda «Ko‘p ishlatiladigan», qidiruvda ikkalasi yo‘q', () => {
    const r = royxatQur(BIRLIK_MANBA, { qidiruv: '', oxirgilar: ['kg'], chastota: { m2: 5, kg: 1 } });
    expect(r[0].kod).toBe('_oxirgi');
    expect(r[0].bandlar.map((b) => b.kod)).toEqual(['kg', 'm2']);
    expect(r[1].kod).toBe('_odatiy');
    expect(royxatQur(BIRLIK_MANBA, { qidiruv: 'kg', oxirgilar: ['kg'], chastota: {} })[0].kod).not.toBe('_oxirgi');
    expect(royxatQur(hujjatManba(['shartnoma']), { qidiruv: '', oxirgilar: [], chastota: {} })).toHaveLength(1);
  });
});

describe('migratsiya 20270212013700 <-> frontend katalog (drift)', () => {
  const chek = /check \(birlik in \((.*?)\)\);/.exec(MIG)![1];
  const royxat = [...chek.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  it('ish kartasi birligi: eski 7 + har reestr ruscha belgisi, xarita to‘g‘ri', () => {
    for (const b of ESKI_AMALIY) expect(royxat).toContain(b);
    for (const b of BIRLIKLAR) expect(royxat, b.kod).toContain(b.belgi.ru);
    expect(new Set(royxat).size).toBe(royxat.length);
    for (const [belgi, kod] of Object.entries(AMALIY_KOD)) expect(MIG).toContain(`('${belgi}', '${kod}')`);
    for (const b of BIRLIKLAR) { const k = BIRLIKLAR.find((x) => x.belgi.ru === b.belgi.ru)!.kod; if (!ESKI_AMALIY.includes(b.belgi.ru)) expect(MIG).toContain(`('${b.belgi.ru}', '${k}')`); }
  });
  it('kod shakllari: material, hujjat, texnika kodlari yangi ustun cheklovlariga sig‘adi', () => {
    const mat = /^[a-z0-9_]{2,40}(\.[a-z0-9_]{2,40})?$/;
    for (const g of MATERIAL_DARAXT) { expect(g.kod).toMatch(mat); for (const k of g.kichik) expect(`${g.kod}.${k.kod}`).toMatch(mat); }
    for (const t of HUJJAT_TURLARI_KATALOG) expect(t.kod, t.kod).toMatch(/^[a-z0-9_]{2,60}$/);
    for (const t of TEXNIKALAR) expect(t.kod, t.kod).toMatch(/^[a-z0-9_]{2,60}$/);
    expect(KASBLAR.length).toBeGreaterThan(100);
  });
  it('faqat qo‘shish: o‘chirish buyruqlari yo‘q (drop column/table, delete, truncate)', () => {
    expect(MIG).not.toMatch(/drop\s+(column|table)|delete\s+from|truncate/i);
  });
});
