import { describe, expect, it } from 'vitest';
import { hujjatTekshir } from '../hujjat-yozuvchi';
import { formulalarniQaytaHisobla } from '../hujjat-yozuvchi/test-formula';
import { korrektirovkaKelishuvHujjat, korrektirovkaModeli, korrektirovkaVedomostHujjat } from './korrektirovka';
import type { Korrektirovka, KorrektirovkaQator, ShartnomaQismlar } from '../../api/t2-korrektirovka';
import type { SummaPaket } from '../summa-paket';

/* Hamma ma'lumot o'ylab topilgan. */
const satr = (x: Partial<KorrektirovkaQator>): KorrektirovkaQator => ({ id: 1, tur: 'qoshimcha', qator_id: 1, asl_qator_id: null, asl_nom: null, asl_birlik: null, kod: 'Е-1', nom: 'Тестовая работа', birlik: 'м3', joy: null, farq_hajm: 10,
  asl_farq_hajm: null, sabab_tur: 'smetada_yoq', asos_matn: 'письмо 5', hujjat_id: null, hujjat_nom: null, smeta_hajm: null, ...x });
const jami = { ustamasiz: 1500, ustamali: 1800, qqs: 216, qqs_bilan: 2016, qqs_foiz: 12 } as SummaPaket;
const paket = (x: Partial<Korrektirovka> = {}): Korrektirovka => ({ id: 1, raqam: 'K-1', sana: '2026-05-01', nom: 'Тест', izoh: null, holat: 'kelishildi', versiya: 3, kelishgan_kim: 'Тестов Т.', kelishuv_sana: '2026-05-02', kelishuv_hujjat_id: null,
  kelishuv_hujjat_nom: null, ds: null, qator_soni: 2, qatorlar: [satr({}), satr({ id: 2, tur: 'zamena', nom: 'Новая', asl_nom: 'Старая', asl_farq_hajm: -4, farq_hajm: 4 }), satr({ id: 3, tur: 'kamaygan', nom: 'Исключено', farq_hajm: -2, smeta_hajm: 8 })],
  hisob: { qoshiladi: null, ayriladi: null, jami, narxsiz_soni: 0, smetasiz_soni: 0, toliq: true, qatorlar: { 1: { ustamasiz: 1200, narxsiz: 0 }, 2: { ustamasiz: 500, narxsiz: 0 }, 3: { ustamasiz: -200, narxsiz: 0 } } }, ...x });
const shart: ShartnomaQismlar = { shartnoma_id: 1, jami_nds_bilan: 10000, boshqa_soni: 0, boshqa_nds_bilan: null, qismlar: [] };
const matnlar = (b: Uint8Array) => hujjatTekshir(b).varaqlar.map((v) => v.kataklar.map((k) => String(k.matn ?? k.v ?? '')));

describe('korrektirovka hujjatlari', () => {
  it('pul server yadrosidan; yangi jami = amaldagi + korrektirovka', () => {
    expect(korrektirovkaModeli({ paket: paket(), shartnoma: shart })).toMatchObject({ togri: 1500, ustama: 300, qqs: 216, jami: 2016, oldingiJami: 10000, yangiJami: 12016 });
  });
  it('to‘liq bo‘lmasa jami noma’lum, chala yig‘indi yozilmaydi', () => {
    const p = paket(); p.hisob = { ...p.hisob, toliq: false, narxsiz_soni: 1, qatorlar: { ...p.hisob.qatorlar, 2: { ustamasiz: 5, narxsiz: 1 } } };
    const h = korrektirovkaKelishuvHujjat({ paket: p, shartnoma: shart });
    expect(h.model).toMatchObject({ togri: null, jami: null, yangiJami: null }); expect(h.yetishmaydi.map((x) => x.kalit)).toEqual(expect.arrayContaining(['narx', 'jami', 'raqam']));
    expect(matnlar(h.bytes).flat()).not.toContain('2016');
  });
  it('bog‘langan kelishuv: raqami va yangi jami kelishuvning o‘zidan', () => {
    const h = korrektirovkaKelishuvHujjat({ paket: paket({ ds: { id: 4, raqam: '3', sana: '2026-05-10', jami_nds_bilan: 12000, holat: 'faol' } }), shartnoma: shart });
    expect(h.model).toMatchObject({ yangiJami: 12000, oldingiJami: null }); expect(h.yetishmaydi.some((x) => x.kalit === 'raqam')).toBe(false);
    expect(matnlar(h.bytes)[0].some((x) => x.includes('№ 3 от'))).toBe(true);
  });
  it('kelishilgandan keyin shartnoma summasi o‘zgargan yoki kelishuv bekor: yangi jami taxmin qilinmaydi', () => {
    expect(korrektirovkaModeli({ paket: paket({ asos_shartnoma_jami: 10000 }), shartnoma: shart })).toMatchObject({ shartnomaOzgardi: false, yangiJami: 12016 });
    expect(korrektirovkaModeli({ paket: paket({ asos_shartnoma_jami: 7984 }), shartnoma: shart })).toMatchObject({ shartnomaOzgardi: true, oldingiJami: null, yangiJami: null, jami: 2016 });
    const h = korrektirovkaKelishuvHujjat({ paket: paket({ asos_shartnoma_jami: 10000, ds: { id: 4, raqam: '3', sana: '2026-05-10', jami_nds_bilan: 99999, holat: 'bekor' } }), shartnoma: shart });
    expect(h.model.yangiJami).toBe(12016); expect(h.yetishmaydi.some((x) => x.kalit === 'raqam')).toBe(true); expect(matnlar(h.bytes).flat()).not.toContain('99999');
  });
  it('ro‘yxat: turlar bo‘yicha, asosi va almashtirilgan asl ish bilan; formulalar toza', () => {
    const h = korrektirovkaVedomostHujjat({ paket: paket(), shartnoma: shart }); const m = matnlar(h.bytes)[0].join('\n');
    for (const x of ['Тестовая работа', 'взамен: Старая', 'письмо 5', 'Исключено', 'K-1']) expect(m).toContain(x);
    const f = formulalarniQaytaHisobla(h.bytes); expect(f.xato).toEqual([]); expect(f.farq).toEqual([]); expect(f.soni).toBeGreaterThan(0);
    expect(hujjatTekshir(korrektirovkaKelishuvHujjat({ paket: paket(), shartnoma: shart }).bytes).varaqlar).toHaveLength(2);
  });
  it('kelishilmagan paket «ПРОЕКТ» deb chiqadi', () => { expect(matnlar(korrektirovkaVedomostHujjat({ paket: paket({ holat: 'qoralama' }) }).bytes)[0].some((x) => x.includes('ПРОЕКТ'))).toBe(true); });
});
