import { describe, expect, it } from 'vitest';
import { xomOqi } from './tushun';

describe('chiqim: qabul qiluvchi alohida «ga» bilan', () => {
  it.each([
    ['sement 2 qop SINOVCHI-R2-PTO ga berildi', 'SINOVCHI-R2-PTO'],
    ['armatura 1 tn Alisher ga berdik', 'Alisher'],
  ])('%s', (matn, kim) => {
    const q = xomOqi(matn, new Date('2026-12-26T06:00:00Z'));
    expect(q.kontragent).toBe(kim);
    expect(q.nomi ?? '').not.toContain(kim);
  });
});
