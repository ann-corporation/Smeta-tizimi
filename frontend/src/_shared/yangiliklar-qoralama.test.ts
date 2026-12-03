import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { yangiliklarniYig } from '../../scripts/yangiliklar-yigish.mjs';
import { yangiliklarniAjrat } from './versiya';

const QORALAMA = resolve(__dirname, '../../yangiliklar-qoralama');
const E_LON = resolve(__dirname, '../../yangiliklar');
const fayllar = existsSync(QORALAMA) ? readdirSync(QORALAMA).filter((f) => f.endsWith('.json')) : [];

describe('«Nima yangi» qoralamalari (e’lon qilinmagan)', () => {
  it('har qoralama yaroqli: nom YYYYMMDD-slug.json, sarlavha va kamida bitta band', () => {
    for (const f of fayllar) {
      expect(f, f).toMatch(/^\d{8}(-\d{4})?-[a-z0-9][a-z0-9-]*\.json$/);
      const j = JSON.parse(readFileSync(resolve(QORALAMA, f), 'utf8'));
      expect(String(j.sarlavha ?? '').trim(), f).not.toBe('');
      expect(Array.isArray(j.bandlar) && j.bandlar.length > 0 && j.bandlar.every((b: unknown) => typeof b === 'string' && b.trim()), f).toBe(true);
    }
  });
  it('qoralamalar /yangiliklar.json ga tushmaydi va e’lon qilingan papkada takrorlanmaydi', () => {
    const eLon = new Set(readdirSync(E_LON));
    const yigilgan = yangiliklarniAjrat(yangiliklarniYig(E_LON)).map((y) => y.sarlavha);
    for (const f of fayllar) {
      expect(eLon.has(f), `${f} ikkala papkada`).toBe(false);
      const s = JSON.parse(readFileSync(resolve(QORALAMA, f), 'utf8')).sarlavha;
      expect(yigilgan.includes(s), `${f} e’lon qilingan`).toBe(false);
    }
  });
});
