/** Ijro to'liqligi va topshirish qamrovi: akt hajmi holatlari, oraliq qabul, sertifikat bog'i. Sintetik ma'lumot. */
import { describe, expect, it } from 'vitest';
import { ijroToliqlik, type AosrKirish, type QamrovKirish } from './ijro-toliqlik';
import { qamrovHisobi } from '../ijro-toplam/qamrov';
import type { IjroXarita } from './sifat';

const q = (qator_id: number, fakt_hajm: number, p: Partial<QamrovKirish> = {}): QamrovKirish => ({ qator_id, kod: `K${qator_id}`, nom: `Ish ${qator_id}`, birlik: 'м3', fakt_hajm, yashirin: true, akt_bor: true, akt_holat: 'tasdiqlangan', ...p });
const a = (id: number, p: Partial<AosrKirish> = {}): AosrKirish => ({ id, raqam: String(id), holat: 'tasdiqlangan', tur: 'aosr', materiallar_soni: 1, ...p });
/* 1: yetarli (10/10) · 2: kam (10/16 → 6) · 3: ortiq (10/7) · 4: NULL · 5: fakti qaytarilgan (qamrovda yo'q) · 6: faqat oraliq qabul akti */
const p = {
  qamrov: [q(1, 10), q(2, 16), q(3, 7), q(4, 5), q(6, 8)],
  aosrlar: [a(101), a(102), a(103), a(104), a(105), a(106, { tur: 'oraliq_qabul' })],
  aosrBog: new Map([[101, [1]], [102, [2]], [103, [3]], [104, [4]], [105, [5]], [106, [6, 1]]]),
  aosrHajm: new Map([[101, new Map([[1, 10]])], [102, new Map([[2, 10]])], [103, new Map([[3, 10]])], [104, new Map<number, number | null>([[4, null]])], [105, new Map([[5, 4]])], [106, new Map([[6, 8], [1, 10]])]]),
  faolIshlar: new Map([[5, { nom: 'Qaytarilgan ish' }]]), lab: [],
};

describe('ijroToliqlik — akt hajmi', () => {
  const r = ijroToliqlik(p);
  const b = new Map(r.qatorlar.map((x) => [x.qatorId, x]));
  it('holatlar, farq va kamchilik matni', () => {
    expect([1, 2, 3, 4, 5].map((id) => [b.get(id)!.hajm!.holat, b.get(id)!.hajm!.farq])).toEqual([['yetarli', 0], ['kam', 6], ['ortiq', -3], ['nomalum', null], ['ortiq', -4]]);
    expect(b.get(1)!.kamchilik).toEqual([]);
    expect(b.get(2)!.kamchilik).toEqual(['Fakt aktdan keyin o‘sgan — qolgan hajmga akt kerak']);
    expect(b.get(3)!.kamchilik).toEqual(['Fakt akt hajmidan kam — aktni tekshiring']);
    expect(b.get(4)!.kamchilik).toEqual(['Akt hajmi noma’lum']);
    expect(r.hajmSon).toEqual({ kam: 1, ortiq: 2, nomalum: 1 });
  });
  it('to‘liq qaytarilgan ish ko‘rinadi, lekin fakti bor ishlar soniga kirmaydi', () => {
    expect(b.get(5)).toMatchObject({ faktHajm: 0, nom: 'Qaytarilgan ish', aosr: 'tasdiqlangan' });
    expect(r.son.jami).toBe(5);
  });
  it('oraliq qabul akti alohida: yashirin ishning AOSR o‘rnini bosmaydi va hajmini yopmaydi', () => {
    expect(b.get(6)).toMatchObject({ aosr: 'yoq', oraliq: { soni: 1, imzolangan: 1 }, hajm: null });
    expect(b.get(1)).toMatchObject({ aosr: 'tasdiqlangan', oraliq: { soni: 1, imzolangan: 1 } });
  });
  it('hajmlar o‘qilmasa: hajm soni null, kamchilik o‘ylab topilmaydi', () => {
    const x = ijroToliqlik({ ...p, aosrHajm: null });
    expect(x.hajmSon).toBeNull();
    expect(x.qatorlar.every((z) => z.hajm === null)).toBe(true);
  });
});

describe('qamrovHisobi — hajm', () => {
  const xarita: IjroXarita = { sxemaQator: new Map([1, 2, 3, 4, 6].map((id) => [id, 'bor' as const])), sertifikatQator: new Map([[1, 'bor' as const]]), aosrSxema: new Map() };
  const r = qamrovHisobi({ ...p, xarita, razdel: new Map() });
  it('faqat hajmi yetarli ish qoplangan; hajmi noma’lum alohida sanaladi; qaytarilgan ish sonda yo‘q', () => {
    expect([r.jami, r.qoplangan, r.nomalum, r.sertifikatBogsiz]).toEqual([5, 1, 1, 4]);
    expect(r.ishlar.map((i) => [i.qatorId, i.yetishmaydi[0]?.sabab ?? null])).toEqual([[6, 'AOSR yo‘q (yashirin ish)'], [5, 'Fakt akt hajmidan kam — aktni tekshiring'], [3, 'Fakt akt hajmidan kam — aktni tekshiring'],
      [2, 'Fakt aktdan keyin o‘sgan — qolgan hajmga akt kerak'], [4, 'Akt hajmi noma’lum'], [1, null]]);
    expect(r.ishlar.find((i) => i.qatorId === 2)!.yetishmaydi[0].qoshimcha).toBe('6 м3');
    expect(r.ishlar.filter((i) => i.aktsiz).map((i) => i.qatorId)).toEqual([6]);
  });
});
