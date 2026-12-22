import { describe, expect, it } from 'vitest';
import type { Eslatma } from '../../api/t2-nazorat';
import type { Nuqson } from '../bitim/uk-topshirish';
import { birlashtir, eslatmaDan, filtrla, hisoblagich, joylar, kechikkanmi, nuqsonDan, shablonKirishi, tartiblash } from './royxat';

const BUGUN = '2026-12-22';
const e = (o: Partial<Eslatma> = {}): Eslatma => ({
  id: 1, turi: 'remark', sarlavha: 'Armatura qadami', matn: 'Qadam 250', muhimlik: 'oddiy', muddat: '2026-12-30', holat: 'ochiq', raund: 1, obyekt_id: 9, joy: '2-qavat', qator_id: 5, aosr_id: null,
  manba: null, menga: true, kechikkan: false, qator_kod: 'E1', qator_nom: 'Armatura', foto_soni: 3, javob_matn: null, yopish_izoh: null, yaratildi: '2026-12-10T08:00:00Z', ...o,
});
const n = (o: Partial<Nuqson> = {}): Nuqson => ({
  id: 7, sarlavha: 'Yoriq', tavsif: 'Devorda', joy: 'Kv. 12', muddat: '2026-12-15', masul_tomon: 'buyurtmachi', masul_nom: 'Quruvchi MChJ', bildirgan_tomon: 'ijrochi', bildirgan_nom: 'UK',
  holat: 'ochiq', izoh: null, versiya: 1, yaratildi: '2026-12-01T00:00:00Z', kechikkan: true, bitim_id: 4, bitim_nom: 'Topshirish', ...o,
});

describe('eslatmaDan', () => {
  it('remark / predpisaniya / lab manbalari va holatlari', () => {
    expect(eslatmaDan(e(), 9).manba).toBe('remark');
    expect(eslatmaDan(e({ turi: 'predpisaniya' }), 9).manba).toBe('predpisaniya');
    expect(eslatmaDan(e({ manba: 'lab_avto' }), 9).manba).toBe('lab');
    expect(eslatmaDan(e({ holat: 'bajarildi' }), 9).holat).toBe('tekshiruvda');
    expect(eslatmaDan(e({ holat: 'yopildi' }), 9).holat).toBe('yopilgan');
  });
  it('maydonlar, havola va foto soni', () => {
    const k = eslatmaDan(e(), 9);
    expect(k).toMatchObject({ kalit: 'murojaat:1', fotoSoni: 3, qatorId: 5, qatorMatn: 'E1 Armatura', sana: '2026-12-10', muddat: '2026-12-30', menga: true, joy: '2-qavat' });
    expect(k.havola).toBe('/admin/murojaatlar?id=1&yonalish=menga');
    expect(eslatmaDan(e({ menga: false }), 9).havola).toContain('yonalish=mendan');
  });
  it('noma‘lum foto soni 0 emas, null', () => {
    expect(eslatmaDan(e({ foto_soni: undefined as unknown as number }), 9).fotoSoni).toBeNull();
  });
});

describe('nuqsonDan', () => {
  it('holat xaritasi va «menga» (bitimdagi mening rolim bo‘yicha)', () => {
    expect(nuqsonDan(n({ holat: 'jarayonda' }), 'buyurtmachi', 9).holat).toBe('ochiq');
    expect(nuqsonDan(n({ holat: 'bartaraf' }), 'buyurtmachi', 9).holat).toBe('tekshiruvda');
    expect(nuqsonDan(n({ holat: 'tasdiqlandi' }), 'buyurtmachi', 9).holat).toBe('yopilgan');
    expect(nuqsonDan(n({ holat: 'bekor' }), 'buyurtmachi', 9).holat).toBe('rad');
    expect(nuqsonDan(n(), 'buyurtmachi', 9).menga).toBe(true);
    expect(nuqsonDan(n(), 'ijrochi', 9).menga).toBe(false);
    expect(nuqsonDan(n(), 'vakil', 9).menga).toBe(false);          // vakil = nazoratchi tomonda
    expect(nuqsonDan(n(), null, 9).menga).toBeNull();
  });
  it('foto yo‘q manbada null, havola bitimga', () => {
    const k = nuqsonDan(n(), 'buyurtmachi', 9);
    expect(k.fotoSoni).toBeNull();
    expect(k.havola).toBe('/admin/bitimlar?bitim=4');
    expect(k).toMatchObject({ manba: 'nuqson', masul: 'Quruvchi MChJ', bildirgan: 'UK', kalit: 'bitim_nuqson:7' });
  });
});

describe('hisob', () => {
  const royxat = [
    eslatmaDan(e({ id: 1 }), 9),                                                // ochiq, muddatda
    eslatmaDan(e({ id: 2, muddat: '2026-12-01' }), 9),                          // ochiq, o'tgan
    eslatmaDan(e({ id: 3, holat: 'bajarildi', muddat: '2026-12-01', joy: '3-qavat', menga: false }), 9), // tekshiruvda, o'tgan
    eslatmaDan(e({ id: 4, holat: 'yopildi', muddat: '2026-11-01' }), 9),        // yopilgan
    nuqsonDan(n(), 'buyurtmachi', 9),                                           // nuqson, o'tgan
  ];
  it('hisoblagichlar', () => {
    expect(hisoblagich(royxat, BUGUN)).toEqual({ ochiq: 4, kechikkan: 3, tekshiruvda: 1 });
  });
  it('yopilgan va muddatsiz holatlar kechikmaydi', () => {
    expect(kechikkanmi({ holat: 'yopilgan', muddat: '2020-01-01' }, BUGUN)).toBe(false);
    expect(kechikkanmi({ holat: 'ochiq', muddat: null }, BUGUN)).toBe(false);
    expect(kechikkanmi({ holat: 'ochiq', muddat: BUGUN }, BUGUN)).toBe(false);
  });
  it('filtrlar: menga, kechikkan, manba, joy; yopiqlar sukut bo‘yicha yashirin', () => {
    expect(filtrla(royxat, {}, BUGUN)).toHaveLength(4);
    expect(filtrla(royxat, { yopiqlarniKorsat: true }, BUGUN)).toHaveLength(5);
    expect(filtrla(royxat, { menga: true }, BUGUN).map((k) => k.kalit)).toEqual(['murojaat:1', 'murojaat:2', 'bitim_nuqson:7']);
    expect(filtrla(royxat, { kechikkan: true }, BUGUN)).toHaveLength(3);
    expect(filtrla(royxat, { manba: 'nuqson' }, BUGUN)).toHaveLength(1);
    expect(filtrla(royxat, { joy: '3-qavat' }, BUGUN).map((k) => k.kalit)).toEqual(['murojaat:3']);
    expect(joylar(royxat)).toEqual(['2-qavat', '3-qavat', 'Kv. 12']);
  });
  it('tartib: avval muddati o‘tganlar (eng eskisi), keyin qolganlari', () => {
    expect(tartiblash(royxat, BUGUN).map((k) => k.kalit)).toEqual(['murojaat:2', 'murojaat:3', 'bitim_nuqson:7', 'murojaat:4', 'murojaat:1']);
  });
  it('birlashtir: takror kalit bir marta, yetishmagan manba saqlanadi', () => {
    const t = birlashtir([[royxat[0]], [royxat[0], royxat[1]]], [{ manba: 'nuqsonlar', sabab: 'x' }], true);
    expect(t.royxat).toHaveLength(2);
    expect(t.yetishmaydi).toEqual([{ manba: 'nuqsonlar', sabab: 'x' }]);
    expect(t.toliqEmas).toBe(true);
  });
});

describe('shablonKirishi (nuqson_dalolatnoma)', () => {
  it('faqat ochiq va tekshiruvdagilar, ruscha holat belgisi bilan', () => {
    const r = [eslatmaDan(e(), 9), eslatmaDan(e({ id: 2, holat: 'yopildi' }), 9), eslatmaDan(e({ id: 3, holat: 'bajarildi' }), 9)];
    const k = shablonKirishi(r, { obyekt: 'Obyekt A', sana: BUGUN });
    expect(k.obyekt).toBe('Obyekt A');
    expect(k.nuqsonlar).toHaveLength(2);
    expect(k.nuqsonlar[0].matn).toContain('[не устранено]');
    expect(k.nuqsonlar[1].matn).toContain('[устранено, ожидает проверки]');
    expect(k.nuqsonlar[0]).toMatchObject({ joy: '2-qavat / E1 Armatura', muddat: '2026-12-30' });
  });
});
