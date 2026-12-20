import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  bosKesim, foiz2, hisob, kaskad, katAniqla, kesimgaQosh, kop2, qatorSumma, qosh, qqsAjrat2, qqsOshir2, standartPodval, yaxlit2, yigindi2,
  type KatSummalar, type Kesim, type KoefKod,
} from './index';

/**
 * ABADIY PARITET: TS hisob yadrosi == SQL (numeric) ning pglite natijalari. Fixtura
 * `fixtures/paritet-sql.json` SQL funksiyalaridan `scripts/hisob-paritet-fixture.mjs` bilan hosil qilinadi va
 * Kotlin testi (`HisobAniqParityTest`) ham AYNAN shu faylni o'qiydi. Sonlar sun'iy.
 * Qamrov: kaskad (2 500 holat, 1e2..1e11 so'm), qator ro'yxati (5 000 qatorgacha) — har xil tartibda bir xil natija,
 * qator summasi hajm x narx (7 500), QQS ajratish/ustiga/foiz (4 000).
 */
type Fix = {
  katlar: string[]; koef: string[]; keys: string[]; usul: Array<string | null>;
  kaskadlar: Array<{ cs: string[]; tr: string[]; nk: string[]; out: string[] }>;
  qatorli: Array<{ rows: Array<[number, string, number]>; nk: string[]; out: string[] }>;
  qatorSummalar: Array<[string, string, string]>;
  qqslar: Array<[string, string, string, string, string]>;
};
const F: Fix = JSON.parse(readFileSync(join(process.cwd(), 'src/lib/hisob-yadro/fixtures/paritet-sql.json'), 'utf8'));
const podvalOf = (nk: string[]) => standartPodval(Object.fromEntries(F.koef.map((k, i) => [k, Number(nk[i])])) as Record<KoefKod, number>);

describe('aniq pul hisobi == SQL numeric (fixtura)', () => {
  it('kaskad: har maydon SQL bilan aynan', () => {
    const yomon: string[] = [];
    F.kaskadlar.forEach((c, n) => {
      const s: Record<string, number> = {};
      F.katlar.forEach((k, i) => { s[k] = Number(c.cs[i]); });
      s['ТР_МАТ'] = Number(c.tr[0]); s['ТР_КАБ'] = Number(c.tr[1]); s['ТР_ОБ'] = Number(c.tr[2]);
      const q = kaskad(s, podvalOf(c.nk)).qiymat;
      F.keys.forEach((k, j) => { if (q[k] !== Number(c.out[j])) yomon.push(`#${n} ${k}: TS ${q[k]} SQL ${c.out[j]}`); });
    });
    expect(yomon.slice(0, 5)).toEqual([]);
  });

  /** Tartiblar: asl, teskari, saralangan, 2 ta tasodifiy aralashtirish. */
  const tartiblar = (rows: Array<[number, string, number]>): Array<Array<[number, string, number]>> => {
    let seed = 7;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const aralash = () => { const a = rows.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    return [rows, rows.slice().reverse(), rows.slice().sort((x, y) => Number(x[1]) - Number(y[1])), aralash(), aralash()];
  };
  const kesimOf = (rows: Array<[number, string, number]>): Kesim => {
    const k = bosKesim();
    for (const [kat, s, u] of rows) kesimgaQosh(k, F.katlar[kat], Number(s), false, F.usul[u]);
    return k;
  };

  it('qator ro‘yxati: natija SQL bilan aynan va qatorlar tartibiga bog‘liq emas (5 000 qatorgacha)', () => {
    const yomon: string[] = [];
    F.qatorli.forEach((c, n) => {
      const podval = podvalOf(c.nk);
      let birinchi: string | null = null;
      for (const t of tartiblar(c.rows)) {
        const h = hisob(kesimOf(t), { podval });
        const q = h.kaskad!.qiymat;
        F.keys.forEach((k, j) => { if (q[k] !== Number(c.out[j])) yomon.push(`#${n}(${c.rows.length}) ${k}: TS ${q[k]} SQL ${c.out[j]}`); });
        const imzo = JSON.stringify([h.itogo4, h.qqs, h.qqsBilan, h.ustamasiz, h.kategoriyalar]);
        if (birinchi == null) birinchi = imzo; else if (imzo !== birinchi) yomon.push(`#${n} tartibga bog'liq`);
      }
    });
    expect(yomon.slice(0, 5)).toEqual([]);
    expect(F.qatorli.some((c) => c.rows.length >= 5000)).toBe(true);
  });

  it('qator summasi ROUND(hajm x narx, 2) SQL bilan aynan', () => {
    const yomon = F.qatorSummalar.filter(([h, n, e]) => qatorSumma(Number(h), Number(n)) !== Number(e) || kop2(Number(h), Number(n)) !== Number(e)).slice(0, 5);
    expect(yomon).toEqual([]);
  });

  it('QQS ajratish / ustiga / foiz SQL bilan aynan', () => {
    const yomon = F.qqslar.filter(([x, f, aj, os, fo]) =>
      qqsAjrat2(Number(x), Number(f)) !== Number(aj) || qqsOshir2(Number(x), Number(f)) !== Number(os) || foiz2(Number(x), Number(f)) !== Number(fo)).slice(0, 5);
    expect(yomon).toEqual([]);
  });
});

describe('aniq arifmetika: minimal misollar (float xatolari)', () => {
  it('0.1 + 0.2 = 0.3 va katta yig‘indi', () => {
    expect(qosh(0.1, 0.2)).toBe(0.3);
    expect(qosh(1e12 + 0.01, 0.02)).toBe(1e12 + 0.03);
    expect(yigindi2([0.1, 0.2, 0.3])).toBe(0.6);
  });
  it('yarim tiyin noldan uzoqqa; manfiy ham', () => {
    expect(yaxlit2(1.005)).toBe(1.01); expect(yaxlit2(-2.675)).toBe(-2.68); expect(yaxlit2(0.125)).toBe(0.13); expect(yaxlit2(-0.125)).toBe(-0.13);
    expect(yaxlit2(-0.001)).toBe(0); expect(Object.is(yaxlit2(-0.001), 0)).toBe(true);
  });
  it('podval: baza ayirmasi aniq (КАБ 77.8 - ТР_КАБ 71.9 = 5.9; 15 % = 0.885 -> 0.89)', () => {
    const p = standartPodval({ ТРАНСПОРТ_КАБЕЛЬ: 15 } as Record<KoefKod, number>);
    const q = kaskad({ КАБ: 77.8, ТР_КАБ: 71.9 } as Partial<KatSummalar> & Record<string, number>, p).qiymat;
    expect(q.tr_kab).toBe(0.89);
  });
  it('kategoriya qatori summalari tartibga bog‘liq emas: 56 qator teskari tartibda ham bir xil', () => {
    const xs = Array.from({ length: 56 }, (_, i) => 1000 + ((i * 7919) % 5000) / 100 + (i % 3) * 0.07);
    const a = bosKesim(), b = bosKesim();
    xs.forEach((x) => kesimgaQosh(a, katAniqla('МАТ'), x));
    xs.slice().reverse().forEach((x) => kesimgaQosh(b, 'МАТ', x));
    expect(a.summalar.МАТ).toBe(b.summalar.МАТ);
  });
});
