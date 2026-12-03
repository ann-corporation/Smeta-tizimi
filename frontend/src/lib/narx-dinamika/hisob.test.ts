import { describe, expect, it } from 'vitest';
import { farqBelgi, farqFoiz, kutilayotganOsish, paketOl, qamrovDaraja, resursEskirgan, resursSezgirlik, resurslarFarqBoyicha } from './hisob';
import type { NarxDinamikaJavob, NarxDinamikaPaket, NarxResursQatori } from './tiplar';

const res = (kalit: string, qoldiq_farq: number, qoldiq_joriy = 100): NarxResursQatori => ({
  kalit, kod: null, nom: kalit, birlik: 'tn', kat: 'МАТ', qator_soni: 1, hajm: 1, qoldiq_hajm: 1, baza_narx: 1, baza_narx_har_xil: false,
  joriy_narx: 1, farq: 0, farq_foiz: null, smeta_baza: 0, smeta_joriy: 0, smeta_farq: 0, qoldiq_baza: 0, qoldiq_joriy, qoldiq_farq,
  manba: 'kp_katalog', daraja: 3, ishonch: 'kuzatilgan', taxminiy: false, narx_sana: null, eskirgan_kun: 10,
});
const paket = (o: Partial<NarxDinamikaPaket['qamrov']> = {}, um: boolean = true): NarxDinamikaPaket => ({
  ok: true, versiya: 1, obyekt_id: 1, hisob_sana: '2026-03-15', baza_sana: null,
  pul: { qqs: 'qqs_siz', asosiy: 'ustamasiz', ustamali_taxminiy: true },
  smeta: { baza: 7730, malum: { baza: 4700, joriy: 5500, farq: 800 }, nomalum: { baza: 3030 }, ustamali: null },
  qoldiq: {
    baza: 4730, malum: { baza: 1700, joriy: 2050, farq: 350 }, nomalum: { baza: 3030 }, ortiqcha: { baza_summa: 550, soni: 1 },
    ustamali: um ? { taxminiy: true, baza: 7391, malum_baza: 2155, malum_joriy: 2626.5, malum_farq: 471.5, nomalum_baza: 5236 } : null,
  },
  qamrov: { olchov: 'qoldiq_baza_abs', jami: 5730, malum: 2700, nomalum: 3030, taxminiy: 0, malum_foiz: 47.1, nomalum_foiz: 52.9, resurs_soni: 8, qator_soni: 9,
    qoldiqli_malum_resurs_soni: 5, qoldiqli_nomalum_resurs_soni: 3, qoldiqli_taxminiy_resurs_soni: 0, bazasiz_qator_soni: 1, kalitsiz_qator_soni: 1, yaxlit_qator_soni: 1, ...o },
  kat: [], resurslar: [], nomalum_resurslar: [],
  kesilgan: { malum_jami: 5, malum_royxatda: 5, nomalum_jami: 3, nomalum_royxatda: 3, limit: 75 },
});

describe('narx-dinamika hisob yordamchilari', () => {
  it('farqFoiz: noma\'lum/0 baza => null (0 emas)', () => {
    expect(farqFoiz(20, 25)).toBeCloseTo(25);
    expect(farqFoiz(50, 45)).toBeCloseTo(-10);
    expect(farqFoiz(0, 5)).toBeNull();
    expect(farqFoiz(10, null)).toBeNull();
    expect(farqFoiz(undefined, 3)).toBeNull();
  });
  it('farqBelgi', () => {
    expect(farqBelgi(0.5)).toBe('oshdi'); expect(farqBelgi(-0.5)).toBe('tushdi');
    expect(farqBelgi(0)).toBe('ozgarmadi'); expect(farqBelgi(null)).toBe('nomalum');
  });
  it('qamrovDaraja', () => {
    expect(qamrovDaraja(paket())).toBe('qisman');
    expect(qamrovDaraja(paket({ malum_foiz: 100 }))).toBe('toliq');
    expect(qamrovDaraja(paket({ malum_foiz: 0 }))).toBe('yoq');
    expect(qamrovDaraja(paket({ malum_foiz: null }))).toBe('malumotYoq');
  });
  it('kutilayotganOsish: ustamasiz asosiy, ustamali taxminiy, noma\'lum qism ALOHIDA', () => {
    const k = kutilayotganOsish(paket());
    expect(k.ustamasiz).toBe(350); expect(k.ustamali).toBe(471.5); expect(k.ustamaliTaxminiy).toBe(true);
    expect(k.nomalumQismBaza).toBe(3030);
    expect(k.ustamasiz + k.nomalumQismBaza).not.toBe(k.ustamasiz); // noma'lum qism farqqa qo'shilmaydi
    expect(kutilayotganOsish(paket({}, false)).ustamali).toBeNull();
  });
  it('resurslarFarqBoyicha / eskirgan / sezgirlik', () => {
    expect(resurslarFarqBoyicha([res('a', 5), res('b', -50), res('c', 20)]).map((x) => x.kalit)).toEqual(['b', 'c', 'a']);
    expect(resursEskirgan({ eskirgan_kun: 40 }, 30)).toBe(true);
    expect(resursEskirgan({ eskirgan_kun: null }, 30)).toBe(false);
    expect(resursSezgirlik(res('a', 0, 2000), 10)).toBe(200);
    expect(resursSezgirlik(res('a', 0, 2000), Number.NaN)).toBeNull();
  });
  it('paketOl', () => {
    const j: NarxDinamikaJavob = { ok: true, obyekt_id: 1, hisob_sana: '2026-03-15', kesh: 'eskirgan', paket: paket() };
    expect(paketOl(j)?.eskirgan).toBe(true);
    expect(paketOl({ ...j, kesh: 'yoq', paket: null })).toBeNull();
  });
});
