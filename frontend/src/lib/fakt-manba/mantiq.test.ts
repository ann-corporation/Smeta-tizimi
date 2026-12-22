import { describe, expect, it } from 'vitest';
import { ijroTekshir, manbaTekshir, qatorIdlariBirlash, royxatOqi, sanalar, ulushOqi, type FaktManbaQator } from './mantiq';

const q = (o: Partial<FaktManbaQator> = {}): FaktManbaQator => ({ aktQatorId: 1, aktId: 1, qatorId: 10, kod: 'S1', nom: 'Sintetik ish', birlik: 'm2', hajm: 5, ishSana: '2026-12-10', kiritilgan: '2026-12-10T08:00:00Z',
  manba: 'olchov', kelishdiKim: null, tasdiqVaqt: null, yozuvBor: true, ...o });

describe('api chegarasi: {ok:true} yoki noto‘g‘ri shakl qabul qilinmaydi (sahifa yiqilmaydi, oddiy xato)', () => {
  it('ulushOqi', () => {
    expect(() => ulushOqi({ ok: true })).toThrow(/noto/);
    expect(() => ulushOqi(null)).toThrow();
    expect(() => ulushOqi({ ok: false })).toThrow();
    expect(() => ulushOqi({ ok: true, jami: -1, olchov: 0, kelishilgan: 0, jurnal: 0, import: 0, nomalum: 0, olchanmagan: 0, tasdiqsiz: 0 })).toThrow();
  });
  it('royxatOqi', () => {
    expect(() => royxatOqi({ ok: true })).toThrow(/noto/);
    expect(() => royxatOqi({ ok: true, qatorlar: 'x' })).toThrow();
    expect(() => royxatOqi({ ok: true, qatorlar: [null] })).toThrow();
    expect(() => royxatOqi({ ok: true, qatorlar: [{ qator_id: 1 }] })).toThrow();
    expect(royxatOqi({ ok: true, qatorlar: [] })).toEqual([]);
  });
  it('to‘g‘ri javob: noma’lum manba matni — nomalum; tasdiq va ikki sana saqlanadi', () => {
    const r = royxatOqi({ ok: true, qatorlar: [{ akt_qator_id: 7, akt_id: 3, qator_id: 4, nom: ' Ish ', hajm: '2.5', ish_sana: '2026-12-01', kiritilgan: '2026-12-05T10:00:00+05:00', manba: 'xxx', tasdiq_vaqt: null, yozuv_bor: false }] });
    expect(r[0]).toMatchObject({ aktQatorId: 7, aktId: 3, qatorId: 4, nom: 'Ish', hajm: 2.5, manba: 'nomalum', tasdiqVaqt: null, yozuvBor: false, ishSana: '2026-12-01' });
  });
  it('ulushOqi: foiz null bo‘lishi mumkin (fakt yo‘q), 0 emas', () => {
    const u = ulushOqi({ ok: true, jami: 0, olchov: 0, kelishilgan: 0, jurnal: 0, import: 0, nomalum: 0, olchanmagan: 0, olchanmagan_foiz: null, tasdiqsiz: 0 });
    expect(u.olchanmaganFoiz).toBeNull();
    expect(ulushOqi({ ok: true, jami: 4, olchov: 1, kelishilgan: 1, jurnal: 1, import: 0, nomalum: 1, olchanmagan: 3, olchanmagan_foiz: 75, tasdiqsiz: 4 }).olchanmaganFoiz).toBe(75);
  });
});

describe('ikki sana (D-05)', () => {
  it('ish kuni va kiritilgan kun alohida; 2+ kun kechiksa belgi', () => {
    expect(sanalar(q({ ishSana: '2026-12-10', kiritilgan: '2026-12-10T23:00:00Z' }))).toEqual({ ish: '2026-12-10', kiritilgan: '2026-12-10', kechikkanKun: 0 });
    expect(sanalar(q({ ishSana: '2026-12-10', kiritilgan: '2026-12-11T01:00:00Z' })).kechikkanKun).toBe(0);
    expect(sanalar(q({ ishSana: '2026-12-01', kiritilgan: '2026-12-09T01:00:00Z' }))).toMatchObject({ ish: '2026-12-01', kiritilgan: '2026-12-09', kechikkanKun: 8 });
  });
  it('noma’lum sana — null (0 yoki bugun emas)', () => {
    expect(sanalar(q({ ishSana: null, kiritilgan: null }))).toEqual({ ish: null, kiritilgan: null, kechikkanKun: 0 });
    expect(sanalar(q({ ishSana: 'noto‘g‘ri', kiritilgan: '???' })).ish).toBeNull();
  });
});

describe('ijroTekshir (A-15): prorab tasdig‘isiz ijro hujjati chiqmaydi', () => {
  it('faktsiz hujjat — toza; tasdiqlangan — toza', () => {
    expect(ijroTekshir([]).tozami).toBe(true);
    expect(ijroTekshir([q({ tasdiqVaqt: '2026-12-11T00:00:00Z' })]).tozami).toBe(true);
  });
  it('har tasdiqsiz qator bitta sabab bilan sanaladi: nomalum > kelishilgan > tasdiqsiz', () => {
    const r = ijroTekshir([q({ qatorId: 1, manba: 'nomalum', yozuvBor: false }), q({ qatorId: 2, manba: 'kelishilgan', kelishdiKim: 'Prorab' }), q({ qatorId: 3 }), q({ qatorId: 3, aktId: 2 }), q({ qatorId: 4, tasdiqVaqt: '2026-12-01T00:00:00Z' })]);
    expect(r.tozami).toBe(false);
    expect(r.sabablar).toEqual({ nomalum: 1, kelishilgan: 1, tasdiqsiz: 2 });
    expect(r.qatorIdlar).toEqual([1, 2, 3]);
    expect(r.tasdiqsiz).toHaveLength(4);
  });
});

describe('manba va yordamchilar', () => {
  it('kelishilgan — kim majburiy; nomalum tanlab bo‘lmaydi', () => {
    expect(manbaTekshir('kelishilgan', ' ')).toBe('Kim bilan kelishilganini yozing');
    expect(manbaTekshir('kelishilgan', 'Prorab')).toBeNull();
    expect(manbaTekshir('olchov', '')).toBeNull();
    expect(manbaTekshir('nomalum', '')).toBe('Manbani tanlang');
  });
  it('qatorIdlariBirlash: takrorsiz, tartibli, noto‘g‘ri id tashlanadi', () => {
    expect(qatorIdlariBirlash(new Map([[1, [5, 3]], [2, [3, 0, -1]]]), [1, 2, 9])).toEqual([3, 5]);
  });
});
