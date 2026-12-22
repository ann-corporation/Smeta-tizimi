import { describe, expect, it } from 'vitest';
import { prixodTahlil } from './prixod-adapter';
import type { PrixodQator } from '../ombor-prixod/turlar';

const Q = (manbaQator: number, o: Partial<PrixodQator> = {}): PrixodQator => ({
  manbaQator, manbaRaqam: null, sana: '2026-12-01', nom: 'Qum', birlik: 'м3', miqdor: 2, miqdorMatni: '2', tur: '', yetkazuvchi: 'Sinov', hujjat: '',
  narx: null, summa: null, qqs: null, kalit: null, holat: 'yangi', xatolar: [], ogohlar: [], ...o,
});

describe('prixodTahlil', () => {
  it('notanish birlik kutishga tushadi, narx/obyekt yo‘qligi yozishga to‘sqinlik qilmaydi, yetkazuvchi tekshirilmaydi', () => {
    const t = prixodTahlil([Q(1), Q(2, { birlik: 'qwerty' })]);
    expect([...t.kutish.keys()]).toEqual([2]);
    expect(t.kutish.get(2)).toEqual(['BIRLIK_NOMALUM']);
    expect(t.reja.yoziladi).toBe(1);
    expect(t.reja.kutish).toBe(1);
    expect(t.ustunlar.narx).toBe(false);
  });
  it('takror va xato qatorlar tahlilga kirmaydi', () => {
    const t = prixodTahlil([Q(1, { holat: 'takror' }), Q(2, { holat: 'xato', miqdor: null }), Q(3)]);
    expect(t.reja.jami).toBe(1);
    expect(t.kutish.size).toBe(0);
  });
  it('bir materialning o‘zaro aylanmaydigan birliklari nizo bo‘lib kutadi', () => {
    const t = prixodTahlil([Q(1), Q(2), Q(3, { birlik: 'рулон' })]);
    expect(t.reja.birlik_nizolari).toHaveLength(1);
    expect(t.kutish.get(3)).toEqual(['BIRLIK_NIZO']);
  });
});
