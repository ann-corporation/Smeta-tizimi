/**
 * Kasb, texnika va birlik reestrlari: takror kod yo'q, har kodda uz/ru/en bor, eski kodlar hal bo'ladi,
 * i18n bo'lagi reestr bilan sinxron. Bo'lakni qayta yig'ish: `VARIANT_LUGAT_YOZ=1 npx vitest run src/lib/variant`.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { KASBLAR, KASB_GURUHLAR, ESKI_KASB_KODLARI, kasbTopish, kasbMatndan, kasbQidir, kasbNomi } from '../kasb/reestr';
import { TEXNIKALAR, TEXNIKA_GURUHLAR, ESKI_TEXNIKA_KODLARI, ERP_ESKI_NOM, SERVER_TURLAR, YUK_SINFLARI, texnikaTopish, serverTuri, yukSinfi, texnikaQidir } from '../texnika/reestr';
import { BIRLIKLAR, BIRLIK_OILALAR, ESKI_BIRLIK_KODLARI, AMALIY_KOD, birlikTopish, birlikOgir, birlikQidir } from '../birlik/reestr';
import { birlikAylantir } from '../ish-kartasi/birlik';
import { takrorKodlar, qidiruvKaliti } from './turi';

const FAYL = resolve(__dirname, '../../i18n/lugat/qism/variant-kasb-texnika-birlik.json');
const hammasi = [...KASB_GURUHLAR, ...KASBLAR, ...TEXNIKA_GURUHLAR, ...TEXNIKALAR, ...BIRLIK_OILALAR, ...BIRLIKLAR];

if (process.env.VARIANT_LUGAT_YOZ === '1') {
  const lugat: Record<string, { ru: string; en: string }> = {};
  for (const x of hammasi) lugat[x.uz] = { ru: x.ru, en: x.en };
  writeFileSync(FAYL, JSON.stringify(lugat, null, 1) + '\n');
}

const lotinKod = /^[a-z][a-z0-9_]*$/;
const aralash = /[A-Za-z\u2018\u2019][\u0400-\u04FF]|[\u0400-\u04FF][A-Za-z]/; // bir so'zda lotin+kirill aralashmasi
const ruMatn = /[\u0400-\u04FF]/;

describe.each([
  ['kasb', KASBLAR], ['texnika', TEXNIKALAR], ['birlik', BIRLIKLAR],
] as const)('%s reestri', (_nom, royxat) => {
  it('takror kod yo‘q, kod lotin ASCII', () => {
    expect(takrorKodlar(royxat.map((x) => x.kod))).toEqual([]);
    for (const x of royxat) expect(x.kod, x.kod).toMatch(lotinKod);
  });
  it('takror o‘zbekcha nom yo‘q (i18n kaliti yagona)', () => {
    expect(takrorKodlar(royxat.map((x) => x.uz))).toEqual([]);
  });
  it('har kodda uz/ru/en to‘ldirilgan, ru kirillda, uz/en lotinda, aralash yozuv yo‘q', () => {
    for (const x of royxat) {
      expect(x.uz.trim(), x.kod).not.toBe('');
      expect(x.ru.trim(), x.kod).not.toBe('');
      expect(x.en.trim(), x.kod).not.toBe('');
      expect(ruMatn.test(x.ru), `${x.kod} ru`).toBe(true);
      expect(ruMatn.test(x.uz), `${x.kod} uz`).toBe(false);
      expect(ruMatn.test(x.en), `${x.kod} en`).toBe(false);
      expect(aralash.test(x.ru), `${x.kod} ru aralash`).toBe(false);
    }
  });
});

describe('i18n bo‘lagi', () => {
  it('har uz nom uchun ru va en tarjima fayli reestr bilan bir xil', () => {
    const j = JSON.parse(readFileSync(FAYL, 'utf8')) as Record<string, { ru: string; en: string }>;
    for (const x of hammasi) {
      expect(j[x.uz], x.uz).toBeDefined();
      expect(j[x.uz].ru, x.uz).toBe(x.ru);
      expect(j[x.uz].en, x.uz).toBe(x.en);
    }
    expect(Object.keys(j).length).toBe(hammasi.length);
  });
});

describe('kasb', () => {
  it('kamida 150 ta, barcha guruhlar to‘ldirilgan', () => {
    expect(KASBLAR.length).toBeGreaterThanOrEqual(150);
    const guruhlar = new Set(KASBLAR.map((k) => k.guruh));
    for (const g of KASB_GURUHLAR) expect(guruhlar.has(g.kod), g.kod).toBe(true);
    expect(guruhlar.size).toBe(KASB_GURUHLAR.length);
  });
  it('eski kodlar (mutaxassis CHECK, taklif rollari) hal bo‘ladi', () => {
    for (const k of ESKI_KASB_KODLARI) expect(kasbTopish(k), k).not.toBeNull();
    expect(kasbNomi('pto', 'ru')).toBe('Инженер ПТО');
    expect(kasbNomi('yoq_kod')).toBe('yoq_kod');
  });
  it('matndan topish: kod, o‘zbekcha, ruscha nom; erkin matn — null', () => {
    expect(kasbMatndan('prorab')?.kod).toBe('prorab');
    expect(kasbMatndan('Prorab (ish yurituvchi)')?.kod).toBe('prorab');
    expect(kasbMatndan('Сварщик')?.kod).toBe('payvandchi');
    expect(kasbMatndan('boshqa kasb')).toBeNull();
  });
  it('qidiruv: o‘zbek, rus, ingliz, sinonim; apostrof farqi ahamiyatsiz', () => {
    expect(kasbQidir('payvand').length).toBeGreaterThanOrEqual(8);
    expect(kasbQidir('сварщик').some((k) => k.kod === 'payvandchi_argon')).toBe(true);
    expect(kasbQidir('rebar')[0].kod).toBe('armaturachi');
    expect(kasbQidir('gisht')[0].kod).toBe('gishtteruvchi');
    expect(kasbQidir('stropalshik').map((k) => k.kod)).toContain('stropalchi');
    expect(kasbQidir('').length).toBe(KASBLAR.length);
    expect(kasbQidir('zzzzqqq')).toEqual([]);
    expect(qidiruvKaliti("G‘isht  o'")).toBe('gisht o');
  });
  it('talab qilingan kasblar mavjud', () => {
    for (const k of ['gishtteruvchi', 'betonchi', 'armaturachi', 'opalubkachi', 'payvandchi_argon', 'suvoqchi', 'plitkachi', 'boyoqchi', 'tom_yopuvchi', 'santexnik', 'elektrik', 'ovk_montajchisi', 'izolyatsiyachi', 'shishachi', 'duradgor', 'stolyar', 'fasadchi', 'yol_ishchisi', 'asfalt_yotqizuvchi', 'landshaft_ishchisi', 'kran_operatori', 'ekskavatorchi', 'buldozerchi', 'yuklagichchi', 'haydovchi_c', 'stropalchi', 'iskalachi', 'geodezist_yordamchisi', 'laborant', 'obyekt_boshlighi', 'prorab', 'pto', 'smetachi', 'geodezist', 'mehnat_muhofaza', 'sifat', 'bosh_muhandis', 'mexanik', 'energetik', 'texnik_nazoratchi', 'mualliflik_nazorati', 'bugalter', 'kadr', 'taminotchi', 'omborchi', 'dispetcher', 'yurist', 'iqtisodchi'])
      expect(kasbTopish(k), k).not.toBeNull();
  });
});

describe('texnika', () => {
  it('server CHECK qiymatlari va eski ERP nomlari reestrda bor', () => {
    for (const k of ESKI_TEXNIKA_KODLARI) expect(texnikaTopish(k), k).not.toBeNull();
    for (const [, kod] of Object.entries(ERP_ESKI_NOM)) expect(texnikaTopish(kod), kod).not.toBeNull();
  });
  it('har yozuvning server ota kodi va sinfi CHECK ro‘yxatida', () => {
    for (const x of TEXNIKALAR) {
      expect(SERVER_TURLAR as readonly string[], x.kod).toContain(x.server);
      if (x.sinf) expect(YUK_SINFLARI as readonly string[], x.kod).toContain(x.sinf);
    }
  });
  it('eski kod o‘z-o‘ziga (ota kodi o‘zi) saqlanadi', () => {
    for (const k of SERVER_TURLAR) expect(serverTuri(k), k).toBe(k);
    expect(serverTuri('samosval_25')).toBe('samosval');
    expect(serverTuri('avtokran_50')).toBe('kran');
    expect(serverTuri('kompressor')).toBe('boshqa');
    expect(serverTuri('noma_lum')).toBe('boshqa');
    expect(serverTuri(null)).toBe('boshqa');
  });
  it('yuk sinfi: tentli → tent, samosval → samosval, kran → null', () => {
    expect(yukSinfi('tent_fura')).toBe('tent');
    expect(yukSinfi('samosval_10')).toBe('samosval');
    expect(yukSinfi('avtokran_25')).toBeNull();
  });
  it('kamida 100 tur, barcha guruhlar to‘ldirilgan; qidiruv', () => {
    expect(TEXNIKALAR.length).toBeGreaterThanOrEqual(100);
    for (const g of TEXNIKA_GURUHLAR) expect(TEXNIKALAR.some((x) => x.guruh === g.kod), g.kod).toBe(true);
    expect(texnikaQidir('samosval').length).toBeGreaterThanOrEqual(6);
    expect(texnikaQidir('bobcat')[0].kod).toBe('mini_yuklagich');
    expect(texnikaQidir('экскаватор').length).toBeGreaterThanOrEqual(5);
  });
});

describe('birlik', () => {
  it('eski bozor kodlari va kirill amaliy birliklar hal bo‘ladi', () => {
    for (const k of ESKI_BIRLIK_KODLARI) expect(birlikTopish(k), k).not.toBeNull();
    for (const kod of Object.values(AMALIY_KOD)) expect(birlikTopish(kod), kod).not.toBeNull();
  });
  it('aniq o‘girish (qo‘lda hisoblangan)', () => {
    expect(birlikOgir(2500, 'mm', 'm')).toBe(2.5);
    expect(birlikOgir(3, 'km', 'm')).toBe(3000);
    expect(birlikOgir(1.5, 'tonna', 'kg')).toBe(1500);
    expect(birlikOgir(250, 'kg', 'tonna')).toBe(0.25);
    expect(birlikOgir(2, 'ga', 'm2')).toBe(20000);
    expect(birlikOgir(3, 'sotix', 'm2')).toBe(300);
    expect(birlikOgir(2000, 'litr', 'm3')).toBe(2);
    expect(birlikOgir(90, 'daqiqa', 'soat')).toBe(1.5);
    expect(birlikOgir(5, 'm', 'm')).toBe(5);
  });
  it('aniq bo‘lmasa null: boshqa oila, nisbatsiz birlik, noma‘lum kod, null kirish', () => {
    expect(birlikOgir(1, 'qop', 'kg')).toBeNull();
    expect(birlikOgir(1, 'kun', 'soat')).toBeNull();
    expect(birlikOgir(1, 'm', 'm2')).toBeNull();
    expect(birlikOgir(1, 'dona', 'komplekt')).toBeNull();
    expect(birlikOgir(1, 'yoq', 'm')).toBeNull();
    expect(birlikOgir(1, 'yoq', 'yoq')).toBeNull();
    expect(birlikOgir(null, 'm', 'sm')).toBeNull();
    expect(birlikOgir(Number.NaN, 'm', 'sm')).toBeNull();
  });
  it('ish-kartasi birlikAylantir bilan mos (asos birliklar)', () => {
    const juft: Array<[string, string, string, string]> = [['tonna', 'kg', 'Т', 'КГ'], ['kg', 'tonna', 'КГ', 'Т'], ['m3', 'm3', 'М3', 'М3'], ['m', 'm', 'М', 'М']];
    for (const [a, b, A, B] of juft) expect(birlikOgir(7, a, b), `${a}->${b}`).toBe(birlikAylantir(7, A, B));
  });
  it('oilalar to‘liq, qidiruv', () => {
    for (const o of BIRLIK_OILALAR) expect(BIRLIKLAR.some((b) => b.oila === o.kod), o.kod).toBe(true);
    expect(birlikTopish(BIRLIK_OILALAR.find((o) => o.kod === 'maydon')!.asos)).not.toBeNull();
    for (const o of BIRLIK_OILALAR) expect(birlikTopish(o.asos), `${o.kod} asos`).not.toBeNull();
    expect(birlikQidir('kubometr')[0].kod).toBe('m3');
    expect(birlikQidir('tkm')[0].kod).toBe('tonna_km');
  });
});
