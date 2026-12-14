/**
 * Ikki marta kodlangan matn qo'riqchisi (2026-12-14): cp1251 sifatida o'qilgan UTF-8 matn («oвЂzbek», «РєРѕРЅС‚…») foydalanuvchiga
 * buzuq harf bo'lib chiqardi (darslar, xato xabarlari, rus qidiruv sinonimlari). Testlar va rasmiy rus hujjat matnlari hisobga olinmaydi.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const SRC = join(__dirname, '..');
const BUZUQ = /вЂ|Р[µѕ°ёєЅ]Р[µѕ°ёєЅ°-я]|С[ЃЂ‚]Р|В«[A-Za-z]|[a-z]В»/;

function fayllar(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === 'node_modules' ? [] : fayllar(p);
    return /\.tsx?$/.test(n) && !/\.test\.tsx?$|\.d\.ts$/.test(n) ? [p] : [];
  });
}

describe('buzuq kodlash', () => {
  it('manba fayllarida ikki marta kodlangan matn yo‘q', () => {
    const topildi = fayllar(SRC).flatMap((p) => readFileSync(p, 'utf8').split('\n')
      .map((q, i) => (BUZUQ.test(q) ? `${relative(SRC, p)}:${i + 1}: ${q.trim().slice(0, 80)}` : ''))
      .filter(Boolean));
    expect(topildi).toEqual([]);
  });
});
