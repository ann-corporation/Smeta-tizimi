import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Bazadagi har rad kodi ikkala ekranda (pult va odamning o'zi) tushuntirilgan bo'lsin: yangi kod izohsiz qolmasin. */
describe('birlashtirish rad kodlari', () => {
  const oqi = (...p: string[]) => readFileSync(join(process.cwd(), ...p), 'utf8');
  const sql = oqi('..', 'supabase', 'migrations', '20270220120000_t2_bitta_akkaunt_v1.sql').split('═══ 6. Birlashtirish')[1].split('═══ 7. Grantlar')[0];
  const kodlar = [...new Set([...sql.matchAll(/'kod', '([A-Z_]+)'|select '([A-Z_]+)'(?: as kod)?,/g)].map((m) => m[1] ?? m[2]))];
  it.each([['odamning o‘zi', ['src', 'components', 'akkaunt', 'BirlashtirTosiq.tsx']], ['pult', ['src', 'admin', 'sahifalar', 'pult', 'ShubhaliJuftliklar.tsx']]] as const)('%s ekranida hamma kod bor', (_n, yol) => {
    expect(kodlar.length).toBeGreaterThanOrEqual(16);
    const m = oqi(...yol); expect(kodlar.filter((k) => !new RegExp(`\\b${k}: `).test(m))).toEqual([]);
  });
});
