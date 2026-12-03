import { describe, expect, it } from 'vitest';
import { eskirganYorliq, farq, farqFoiz, hajm, ishonchYorliq, keshYorliq, manbaYorliq, narxKiritishHavolasi, pul, qamrovChizigi, rahbarTozala, sanaMatni } from './korinish';
import { NBSP } from '../format-yagona';
import { sintetikPaket } from './fixture';
import { narxEksportVaraqlari } from './eksport';

describe('narx dinamikasi ko‘rinish qoidalari', () => {
  it('NULL != 0: noma‘lum qiymat «—», haqiqiy nol «0»', () => {
    for (const f of [pul, farq, hajm, farqFoiz]) { expect(f(null)).toBe('—'); expect(f(undefined)).toBe('—'); expect(f(Number.NaN)).toBe('—'); }
    expect(pul(0)).toBe('0');
    expect(farq(0)).toBe('0');
    expect(farq(1234)).toBe('+1' + NBSP + '234');
    expect(farq(-1234)).toBe('-1' + NBSP + '234');
    expect(farqFoiz(12.34)).toBe('+12,3%');
    expect(sanaMatni(null)).toBe('—');
    expect(sanaMatni('2026-12-03')).toBe('03.12.2026');
    expect(eskirganYorliq(null)).toBe('—');
  });

  it('manba va ishonch yorliqlari; noma‘lum — «—» / «Noma‘lum»', () => {
    expect(manbaYorliq('xarid')).toBe('Haqiqiy xarid');
    expect(manbaYorliq(null)).toBe('—');
    expect(ishonchYorliq('taxminiy')).toBe('Taxminiy');
    expect(ishonchYorliq(null)).toBe('Noma‘lum');
    expect(keshYorliq('toza').chip).toContain('accent');
    expect(keshYorliq('eskirgan').chip).toContain('warn');
    expect(keshYorliq('yoq').chip).toContain('danger');
  });

  it('qamrov chizig‘i: ulushlar yig‘indisi 100; taxminiy — ma‘lum ichida; qolgan ish 0 bo‘lsa null (0 emas)', () => {
    const c = qamrovChizigi(sintetikPaket().qamrov)!;
    expect(c.aniq + c.taxminiy + c.nomalum).toBeCloseTo(100, 6);
    expect(c.nomalum).toBeCloseTo(40, 6);
    expect(c.taxminiy).toBeCloseTo(10, 6);
    expect(qamrovChizigi({ ...sintetikPaket().qamrov, jami: 0, malum: 0, nomalum: 0, taxminiy: 0, malum_foiz: null, nomalum_foiz: null })).toBeNull();
    expect(qamrovChizigi(null)).toBeNull();
  });

  it('«narx kiritish» havolasi ombor kirimi sahifasiga (URL parametrsiz) olib boradi', () => {
    expect(narxKiritishHavolasi(7)).toBe('/admin/logistika');
    expect(narxKiritishHavolasi(null)).toBe('/admin/logistika');
  });

  it('rahbarTozala: buzuq javob null; jami yo‘q — null (0 emas); son satr qabul qilinadi', () => {
    expect(rahbarTozala(null)).toBeNull();
    expect(rahbarTozala({ ok: false })).toBeNull();
    const a = rahbarTozala({ ok: true, kompaniya_id: 1, hisob_sana: '2026-12-03', obyekt_soni: 3, toza_soni: 0, eskirgan_soni: 1, yoq_soni: 2, jami: null, obyektlar: [], eskirgan_obyektlar: [] })!;
    expect(a.jami).toBeNull();
    expect(a.eskirgan_soni + a.yoq_soni).toBe(3);
    const b = rahbarTozala({ ok: true, hisob_sana: '2026-12-03', obyekt_soni: 1, toza_soni: 1, eskirgan_soni: 0, yoq_soni: 0,
      jami: { qoldiq_farq_ustamasiz: '1500.50', ustamali_farq_taxminiy: null, ustamali_obyekt_soni: 0, nomalum_baza: null },
      obyektlar: [{ obyekt_id: 4, nom: 'Sintetik', farq: '1500.50', ustamali_farq: null, nomalum_baza: null, malum_foiz: null, hisoblandi: null }], eskirgan_obyektlar: [] })!;
    expect(b.jami?.qoldiq_farq_ustamasiz).toBe(1500.5);
    expect(b.jami?.ustamali_farq_taxminiy).toBeNull();
    expect(b.jami?.nomalum_baza).toBeNull();
    expect(b.obyektlar[0].malum_foiz).toBeNull();
  });
});

describe('Excel varaqlari', () => {
  it('noma‘lum katak null (0 emas); noma‘lum resurslar alohida varaqda; ustamali yo‘q bo‘lsa «hisoblanmadi»', () => {
    const p = sintetikPaket({ qoldiq: { ...sintetikPaket().qoldiq, ustamali: null } });
    p.qamrov = { ...p.qamrov, malum_foiz: null, nomalum_foiz: null };
    const v = narxEksportVaraqlari({ paket: p, obyektNomi: 'Sintetik', hisobSana: '2026-12-03', kesh: 'toza' });
    expect(v.map((x) => x.nom)).toEqual(['Jami', 'Kategoriyalar', 'Resurslar', 'Narxi noma‘lum']);
    const jami = v[0].qatorlar;
    const ustamali = jami.find((q) => String(q[0]).includes('ustamali, taxminiy'))!;
    expect(ustamali[1]).toBeNull();
    expect(ustamali[2]).toBe('hisoblanmadi');
    expect(jami.find((q) => String(q[0]).includes('ma‘lum ulush'))![1]).toBeNull();
    expect(v[2].qatorlar).toHaveLength(2);
    expect(v[2].qatorlar[1][14]).toBe('taxminiy');
    expect(v[3].qatorlar).toHaveLength(1);
    expect(v[1].qatorlar[1][0]).toBe('Kategoriya noma‘lum');
    for (const x of v) for (const q of x.qatorlar) expect(q.length).toBe(x.sarlavha.length);
  });
});
