import { describe, expect, it } from 'vitest';
import { tezTop, tezYangila } from './tezKirish';

describe('tezKirish', () => {
  it('faqat kamida 2 marta ochilgan va ko‘rinadigan sahifalar, ko‘pi birinchi', () => {
    let s = {};
    for (const y of ['/a', '/b', '/b', '/c', '/c', '/c', '/x']) s = tezYangila(s, y);
    expect(tezTop(s, ['/a', '/b', '/c'])).toEqual(['/c', '/b']);
    expect(tezTop(s, ['/b'])).toEqual(['/b']);
  });
  it('yozuvlar soni chegaralanadi', () => {
    let s = {};
    for (let i = 0; i < 100; i++) s = tezYangila(s, `/p${i}`);
    expect(Object.keys(s).length).toBeLessThanOrEqual(60);
  });
});
