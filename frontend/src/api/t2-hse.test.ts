import { describe, expect, it } from 'vitest';
import { hseJavobniTekshir, hseQollanmagan, hseXato } from './t2-hse';

const TOLIQ = {
  obyektlar: [{ id: 1, nom: 'Объект А' }, { id: 'x', nom: 'bad' }, null],
  odamlar: [{ kadr_id: 5, ism: 'Иванов Иван', lavozim: 'Каменщик', dan: '2026-12-01', gacha: null }, { kadr_id: 0, ism: 'X' }, 'q'],
  yozuvlar: [{ id: 9, kadr_id: 5, obyekt_id: 1, tur: 'birlamchi', sana: '2026-12-02', instruktor: 'Каримов', mavzu: null, bekor: false },
    { id: 10, kadr_id: 5, obyekt_id: 1, tur: 'noma', sana: '2026-12-02' }, { id: 11, kadr_id: 5, obyekt_id: 1, tur: 'kirish', sana: '2026-13-40' }],
};

describe('hseJavobniTekshir (server javobi chegarasi)', () => {
  it('faqat {ok:true} yoki ob‘ekt bo‘lmagan javob — oddiy xato, yiqilmaydi', () => {
    for (const j of [{ ok: true }, {}, null, undefined, 'x', 5, [], { obyektlar: 'x' }, { obyektlar: {} }]) {
      const r = hseJavobniTekshir(j, false);
      expect(r.ok, JSON.stringify(j)).toBe(false);
    }
  });
  it('obyekt tanlanganda odamlar/yozuvlar massiv bo‘lmasa xato', () => {
    for (const oz of [{}, { odamlar: [] }, { yozuvlar: [] }, { odamlar: {}, yozuvlar: [] }, { odamlar: [], yozuvlar: 'x' }]) {
      expect(hseJavobniTekshir({ obyektlar: [], ...oz }, true).ok).toBe(false);
    }
  });
  it('obyekt tanlanmaganda faqat obyektlar ro‘yxati; odamlar null (bo‘sh deb ko‘rsatilmaydi)', () => {
    const r = hseJavobniTekshir({ obyektlar: [{ id: 1, nom: 'A' }] }, false);
    expect(r).toEqual({ ok: true, obyektlar: [{ id: 1, nom: 'A' }], odamlar: null, yozuvlar: null });
  });
  it('yaroqsiz elementlar tashlanadi, yaroqlisi to‘g‘ri xaritalanadi', () => {
    const r = hseJavobniTekshir(TOLIQ, true);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.obyektlar).toEqual([{ id: 1, nom: 'Объект А' }]);
    expect(r.odamlar).toEqual([{ kadrId: 5, ism: 'Иванов Иван', lavozim: 'Каменщик', dan: '2026-12-01', gacha: null }]);
    expect(r.yozuvlar).toEqual([{ id: 9, kadrId: 5, obyektId: 1, tur: 'birlamchi', sana: '2026-12-02', instruktor: 'Каримов', mavzu: null, bekor: false }]);
  });
});

describe('migratsiya qo‘llanmaganligini tanish', () => {
  it('funksiya yo‘q belgilari', () => {
    for (const m of ['PGRST202 x', 'Could not find the function public.t2_hse_royxat_v1', 'function public.t2_hse_royxat_v1(bigint) does not exist', 'Noma’lum so‘rov: hse_royxat_v1']) expect(hseQollanmagan(m), m).toBe(true);
  });
  it('boshqa xatolar qo‘llanmagan deb hisoblanmaydi', () => {
    for (const m of ['PERMISSION_DENIED', 'column x does not exist', 'Tarmoq xatosi', '', null, undefined]) expect(hseQollanmagan(m as string), String(m)).toBe(false);
  });
  it('xato matnlari tushunarli', () => {
    expect(hseXato({ code: 'SANA_KELAJAK' })).toMatch(/kelajak/);
    expect(hseXato({ error: 'PERMISSION_DENIED' })).toMatch(/ruxsat/);
    expect(hseXato({ error: 'Could not find the function' })).toMatch(/yoqilmagan/);
    expect(hseXato(null)).toBe('Amal bajarilmadi.');
  });
});
