import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import versiyalar from './versiyalar.generated.json';

const ildiz = resolve(__dirname, '../../..');

describe('huquqiy hujjat versiyalari', () => {
  it('generated.json sayt-matn matnlariga mos (huquqiy-yigish --check)', () => {
    expect(() => execFileSync(process.execPath, ['scripts/huquqiy-yigish.mjs', '--check'], { cwd: ildiz, stdio: 'pipe' })).not.toThrow();
  });
  it('migratsiya urug\'idagi xeshlar generated.json bilan bir xil (matn o\'zgarsa - yangi versiya migratsiyasi kerak)', () => {
    const sql = readFileSync(resolve(ildiz, '../supabase/migrations/20270212004975_t2_royxat_rozilik_v1.sql'), 'utf8');
    for (const [kod, v] of Object.entries(versiyalar as Record<string, { versiya: string; hash: string }>)) {
      expect(sql, kod).toContain(v.hash);
      expect(sql, kod).toContain(v.versiya);
    }
  });
});
