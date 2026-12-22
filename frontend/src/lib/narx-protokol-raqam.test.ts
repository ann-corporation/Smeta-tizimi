import { describe, expect, it } from 'vitest';
import { keyingiProtokolRaqam, protokolRaqamSaqla } from './narx-protokol-raqam';

const xotira = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };

describe('narx protokol raqami', () => {
  it('birinchi marta 1, keyin oxirgi + 1; obyekt va yil alohida', () => {
    const s = xotira();
    expect(keyingiProtokolRaqam(5, '2026-12-20', s)).toBe('1');
    protokolRaqamSaqla(5, '2026-12-20', '3', s);
    expect(keyingiProtokolRaqam(5, '2026-12-21', s)).toBe('4');
    expect(keyingiProtokolRaqam(6, '2026-12-21', s)).toBe('1');
    expect(keyingiProtokolRaqam(5, '2027-01-02', s)).toBe('1');
  });
  it('kichik raqam kattasini bosmaydi; butun bo‘lmagan raqam saqlanmaydi', () => {
    const s = xotira();
    protokolRaqamSaqla(1, '2026-01-01', '9', s);
    protokolRaqamSaqla(1, '2026-01-01', '2', s);
    protokolRaqamSaqla(1, '2026-01-01', '12-П', s);
    expect(keyingiProtokolRaqam(1, '2026-01-01', s)).toBe('10');
  });
  it('saqlash yo‘q yoki sana noto‘g‘ri — 1', () => {
    expect(keyingiProtokolRaqam(1, '2026-01-01', null)).toBe('1');
    expect(keyingiProtokolRaqam(1, '', xotira())).toBe('1');
  });
});
