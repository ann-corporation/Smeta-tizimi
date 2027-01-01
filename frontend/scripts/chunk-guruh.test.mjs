import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { OCHIQ_SAHIFALAR, guruhXaritasi } from './chunk-guruh.mjs';

const G = {
  'main.tsx': ['til', 'react'], 'App.tsx': ['react', 'router'], til: [], react: [], router: ['react'],
  'qobiq/QobiqShell.tsx': ['react', 'ikkala', 'faqat-q', 'ochiqda-ham'], 'admin/AdminShell.tsx': ['ikkala', 'ochiqda-ham', 'faqat-admin'],
  'tender/TenderOchiq.tsx': ['ochiqda-ham'], ikkala: ['ichki', 'ochiqda-ham'], ichki: [], 'faqat-q': [], 'faqat-admin': [], 'ochiqda-ham': [],
};
const x = guruhXaritasi('', (id) => G[id] ?? null);

describe('chunk guruhlari', () => {
  it('main zanjiri — asos; App ning ortgani — ilova (kirish modullari o‘zi guruhga kirmaydi)', () => {
    expect(x.get('til')).toBe('asos'); expect(x.get('react')).toBe('asos'); expect(x.get('router')).toBe('ilova');
    expect(x.has('main.tsx')).toBe(false); expect(x.has('App.tsx')).toBe(false);
  });
  it('qobiq guruhi — faqat ikkala qobiq oladigan va ochiq sahifaga kerak bo‘lmagan modul', () => {
    expect(x.get('ikkala')).toBe('qobiq-umumiy'); expect(x.get('ichki')).toBe('qobiq-umumiy');
    for (const m of ['faqat-q', 'faqat-admin', 'ochiqda-ham']) expect(x.has(m)).toBe(false);
  });
  it('ro‘yxatdagi ochiq sahifa fayllari haqiqatan bor (nom o‘zgarsa shu yerda bilinadi)', () => {
    for (const f of OCHIQ_SAHIFALAR) expect(existsSync(resolve(import.meta.dirname, '../src', f)), f).toBe(true);
  });
});
