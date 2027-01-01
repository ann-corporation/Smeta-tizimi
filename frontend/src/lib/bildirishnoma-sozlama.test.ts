import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BILDIRISHNOMA_MATN } from './bildirishnoma-matn';
import {
  GURUHLAR, GURUH_KODLARI, HAQIQIY_MAVZULAR, TINCH_STANDART, mavzuGuruhi, qarorChiqar, sozlamaniOqi, tinchSoatdami, tinchSoatniOtkazadi, tinchTugashi, toshkentDaqiqa,
  type Sozlama, type Tinch,
} from './bildirishnoma-sozlama';

/** Toshkent vaqti (UTC+5) bo'yicha lahza: toshkent('2027-02-14', '22:00'). */
const toshkent = (sana: string, vaqt: string) => new Date(`${sana}T${vaqt}:00+05:00`);
const T: Tinch = { yoqilgan: true, boshi: '22:00', oxiri: '07:00' };

describe('tinch soat', () => {
  it('Toshkent vaqti UTC+5: UTC 17:00 = Toshkent 22:00', () => {
    expect(toshkentDaqiqa(new Date('2027-02-14T17:00:00Z'))).toBe(22 * 60);
    expect(toshkentDaqiqa(new Date('2027-02-14T19:30:00Z'))).toBe(30); // UTC yarim tundan oldin, Toshkentda 00:30
    expect(toshkentDaqiqa(new Date('2027-02-14T00:00:00Z'))).toBe(5 * 60);
  });
  it('yarim tundan oвЂtuvchi oyna: boshi kiradi, oxiri kirmaydi', () => {
    const ichida = (v: string, sana = '2027-02-14') => tinchSoatdami(T, toshkent(sana, v));
    expect(ichida('21:59')).toBe(false);
    expect(ichida('22:00')).toBe(true);
    expect(ichida('23:59')).toBe(true);
    expect(ichida('00:00', '2027-02-15')).toBe(true);
    expect(ichida('06:59', '2027-02-15')).toBe(true);
    expect(ichida('07:00', '2027-02-15')).toBe(false);
    expect(ichida('12:00')).toBe(false);
  });
  it('bir kun ichidagi oyna (13:00вЂ“15:00)', () => {
    const t: Tinch = { yoqilgan: true, boshi: '13:00', oxiri: '15:00' };
    expect(tinchSoatdami(t, toshkent('2027-02-14', '12:59'))).toBe(false);
    expect(tinchSoatdami(t, toshkent('2027-02-14', '13:00'))).toBe(true);
    expect(tinchSoatdami(t, toshkent('2027-02-14', '14:59'))).toBe(true);
    expect(tinchSoatdami(t, toshkent('2027-02-14', '15:00'))).toBe(false);
  });
  it('oвЂchiq, yaroqsiz yoki boshi = oxiri вЂ” tinch soat yoвЂq', () => {
    const h = toshkent('2027-02-14', '23:00');
    expect(tinchSoatdami(null, h)).toBe(false);
    expect(tinchSoatdami({ ...T, yoqilgan: false }, h)).toBe(false);
    expect(tinchSoatdami({ yoqilgan: true, boshi: '25:00', oxiri: '07:00' }, h)).toBe(false);
    expect(tinchSoatdami({ yoqilgan: true, boshi: '22:00', oxiri: '22:00' }, h)).toBe(false);
  });
  it('vaqt zonasi: server UTC da, foydalanuvchi Toshkentda вЂ” UTC 17:00 dan tinch', () => {
    expect(tinchSoatdami(T, new Date('2027-02-14T16:59:00Z'))).toBe(false);
    expect(tinchSoatdami(T, new Date('2027-02-14T17:00:00Z'))).toBe(true);
    expect(tinchSoatdami(T, new Date('2027-02-15T01:59:00Z'))).toBe(true);
    expect(tinchSoatdami(T, new Date('2027-02-15T02:00:00Z'))).toBe(false);
  });
  it('tinch soat tugashi: keyingi 07:00 (Toshkent), aynan chegarada ham KEYINGISI', () => {
    expect(tinchTugashi(T, toshkent('2027-02-14', '23:30')).toISOString()).toBe(toshkent('2027-02-15', '07:00').toISOString());
    expect(tinchTugashi(T, toshkent('2027-02-15', '03:00')).toISOString()).toBe(toshkent('2027-02-15', '07:00').toISOString());
    expect(tinchTugashi(T, toshkent('2027-02-15', '06:59')).toISOString()).toBe(toshkent('2027-02-15', '07:00').toISOString());
    expect(tinchTugashi(T, toshkent('2027-02-15', '07:00')).toISOString()).toBe(toshkent('2027-02-16', '07:00').toISOString());
  });
  it('standart: 22:00вЂ“07:00', () => { expect(TINCH_STANDART).toEqual({ yoqilgan: true, boshi: '22:00', oxiri: '07:00' }); });
});

describe('guruhlar haqiqiy mavzulardan', () => {
  it('har haqiqiy mavzu aynan bitta guruhga tushadi', () => {
    for (const m of HAQIQIY_MAVZULAR) {
      const mos = GURUH_KODLARI.filter((g) => GURUHLAR[g].prefikslar.some((p) => m.startsWith(p)));
      // Xavfsizlik xabari hech bir guruhda emas: uni o'chirib bo'lmaydi va tinch soat ham ushlamaydi.
      if (tinchSoatniOtkazadi(m)) { expect(mos, m).toHaveLength(0); expect(mavzuGuruhi(m)).toBeNull(); continue; }
      expect(mos, m).toHaveLength(1);
      expect(mavzuGuruhi(m)).toBe(mos[0]);
    }
    expect(HAQIQIY_MAVZULAR.length).toBe(Object.keys(BILDIRISHNOMA_MATN).length);
  });
  it('har guruhda kamida bitta haqiqiy mavzu bor (uydirma guruh yoвЂq)', () => {
    for (const g of GURUH_KODLARI) expect(HAQIQIY_MAVZULAR.some((m) => mavzuGuruhi(m) === g), g).toBe(true);
  });
  it('nomaвЂlum mavzu вЂ” guruhsiz', () => { expect(mavzuGuruhi('topshiriq.yangi')).toBeNull(); });
  it('SQL guruhlar roвЂyxati bilan bir xil', () => {
    const oqi = (fayl: string) => {
      const m = /_t2_bildirishnoma_guruhlar_v1\(\) returns[\s\S]*?array\['([^\]]+)'\]/.exec(readFileSync(resolve(process.cwd(), '../supabase/migrations', fayl), 'utf8'));
      expect(m, fayl).not.toBeNull();
      return m![1].split("','");
    };
    const asos = oqi('20270212010600_t2_bildirishnoma_sozlama_v1.sql');
    const amaldagi = oqi('20270303132000_t2_yetkazuvchi_qaytarish_v1.sql');
    expect([...new Set([...asos, ...amaldagi])].sort()).toEqual([...GURUH_KODLARI].sort());
    // Amaldagi (eng oxirgi) ta'rifning o'zi ham to'liq ro'yxat bo'lishi shart. Egasi tasdig'i 23.12.2026.
    expect([...amaldagi].sort()).toEqual([...GURUH_KODLARI].sort());
  });
});

describe('qaror', () => {
  const kecha = toshkent('2027-02-14', '23:00');
  const kunduz = toshkent('2027-02-14', '12:00');
  const S: Sozlama = { guruhlar: { hujjat: { push: false } }, tinch: T };
  const q = { mavzu: 'hujjat.xat_keldi', parametrlar: {} };
  it('sozlama yoвЂq вЂ” bugungidek yuboriladi (kechasi ham)', () => {
    expect(qarorChiqar(q, 'push', null, kecha)).toEqual({ amal: 'yubor' });
    expect(qarorChiqar(q, 'telegram', undefined, kecha)).toEqual({ amal: 'yubor' });
  });
  it('kanal oвЂchiq вЂ” otkaz; boshqa kanal va boshqa guruh taвЂ™sirlanmaydi', () => {
    expect(qarorChiqar(q, 'push', { ...S, tinch: null }, kunduz)).toEqual({ amal: 'otkaz', sabab: 'KANAL_OCHIQ_EMAS' });
    expect(qarorChiqar(q, 'telegram', { ...S, tinch: null }, kunduz)).toEqual({ amal: 'yubor' });
    expect(qarorChiqar({ mavzu: 'chizma.qaror' }, 'push', { ...S, tinch: null }, kunduz)).toEqual({ amal: 'yubor' });
  });
  it('tinch soatda вЂ” ushla, tugash vaqti bilan', () => {
    const r = qarorChiqar({ mavzu: 'tomon.taqdim' }, 'telegram', S, kecha);
    expect(r.amal).toBe('ushla');
    if (r.amal === 'ushla') expect(r.qadar.toISOString()).toBe(toshkent('2027-02-15', '07:00').toISOString());
    expect(qarorChiqar({ mavzu: 'tomon.taqdim' }, 'telegram', S, kunduz)).toEqual({ amal: 'yubor' });
  });
  it('kanal oвЂchiq tinch soatdan ustun (ushlanmaydi, otkaz)', () => {
    expect(qarorChiqar(q, 'push', S, kecha)).toEqual({ amal: 'otkaz', sabab: 'KANAL_OCHIQ_EMAS' });
  });
  it('xavfsizlik va hozir kutilayotgan вЂ” tinch soatni oвЂtkazadi', () => {
    for (const m of ['xavfsizlik.yangi_qurilma', 'kirish.kod', 'parol.ozgardi', 'qurilma.yangi', 'kod.tasdiq']) {
      expect(tinchSoatniOtkazadi(m), m).toBe(true);
      expect(qarorChiqar({ mavzu: m }, 'telegram', S, kecha), m).toEqual({ amal: 'yubor' });
    }
    expect(qarorChiqar({ mavzu: 'hujjat.xat_keldi', parametrlar: { hozir_kutilmoqda: true } }, 'telegram', S, kecha)).toEqual({ amal: 'yubor' });
    expect(tinchSoatniOtkazadi('hujjat.xat_keldi', { hozir_kutilmoqda: 'true' })).toBe(false);
    // Haqiqiy mavzulardan faqat xavfsizlik xabarlari tinch soatni o'tkazadi; qolgan hammasi ushlanadi.
    for (const m of HAQIQIY_MAVZULAR) expect(tinchSoatniOtkazadi(m), m).toBe(m.startsWith('xavfsizlik.'));
    expect(HAQIQIY_MAVZULAR.filter((m) => tinchSoatniOtkazadi(m))).toEqual(['xavfsizlik.yangi_qurilma']);
  });
});

describe('sozlamaniOqi (chegarada tekshiruv)', () => {
  it('yaroqsiz shakl вЂ” null; faqat false lar va yaroqli tinch olinadi', () => {
    expect(sozlamaniOqi(null)).toBeNull();
    expect(sozlamaniOqi('x')).toBeNull();
    expect(sozlamaniOqi({ ok: true })).toEqual({ guruhlar: {}, tinch: null });
    expect(sozlamaniOqi({ guruhlar: { hujjat: { push: false, telegram: true }, yoq: { push: false }, narx: 5 }, tinch: { yoqilgan: true, boshi: '22:00', oxiri: '07:00' } }))
      .toEqual({ guruhlar: { hujjat: { push: false } }, tinch: T });
    expect(sozlamaniOqi({ guruhlar: [], tinch: { yoqilgan: true, boshi: 'xx', oxiri: '07:00' } })).toEqual({ guruhlar: {}, tinch: null });
    expect(sozlamaniOqi({ tinch: { yoqilgan: false, boshi: '22:00', oxiri: '07:00' } })?.tinch).toBeNull();
  });
});
