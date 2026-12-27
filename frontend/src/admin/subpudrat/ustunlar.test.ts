/**
 * Subpudrat ekranlari so'raydigan HAR ustun bazadagi manbada bor (mock bilan ishlaydigan test buni ko'rmaydi).
 * Manba: supabase/baseline/inventory/columns.json (jonli katalog) + migratsiyalardagi `add column`.
 */
// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DARAXT_USTUNLAR } from './daraxt';

const ILDIZ = resolve(__dirname, '../../../..');
const oqi = (p: string) => readFileSync(join(ILDIZ, p), 'utf8').replace(/^\uFEFF/, '');
const katalog = JSON.parse(oqi('supabase/baseline/inventory/columns.json')) as Array<{ table_name: string; column_name: string }>;
const migratsiyalar = readdirSync(join(ILDIZ, 'supabase/migrations'))
  .filter((f) => f.endsWith('.sql') && !/\.(rollback|acceptance)\.sql$/.test(f))
  .map((f) => oqi('supabase/migrations/' + f));

function ustunlari(jadval: string): Set<string> {
  const out = new Set(katalog.filter((x) => x.table_name === jadval).map((x) => x.column_name));
  const alter = new RegExp(`alter table (?:if exists )?(?:only )?(?:public\\.)?${jadval}\\s+([^;]*)`, 'gi');
  for (const sql of migratsiyalar) for (const m of sql.matchAll(alter)) for (const c of m[1].matchAll(/add column (?:if not exists )?([a-z_0-9]+)/gi)) out.add(c[1]);
  return out;
}
const yoqlari = (jadval: string, royxat: string) => { const bor = ustunlari(jadval); return royxat.split(',').filter((u) => !bor.has(u)); };

const manba = (p: string) => oqi('frontend/src/' + p);
const subFayllar = ['admin/subpudrat', 'admin/subpudratchi'].flatMap((d) =>
  readdirSync(join(ILDIZ, 'frontend/src', d)).filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.')).map((f) => `${d}/${f}`));

describe('subpudrat ekranlari: ustunlar bazada bor', () => {
  it('DARAXT_USTUNLAR faqat t2_daraxt view ustunlari', () => {
    expect(ustunlari('t2_daraxt').size).toBeGreaterThan(20);
    expect(yoqlari('t2_daraxt', DARAXT_USTUNLAR)).toEqual([]);
  });
  it('sbT2DaraxtOl ga qo‘lda yozilgan ro‘yxatlar ham', () => {
    let soni = 0;
    for (const f of subFayllar) {
      const s = manba(f);
      for (const m of s.matchAll(/sbT2DaraxtOl\([^,()]+,\s*('[^']*'|[A-Za-z_]+)/g)) {
        soni += 1;
        if (m[1].startsWith("'")) expect(yoqlari('t2_daraxt', m[1].slice(1, -1)), f).toEqual([]);
        else expect(m[1], f).toBe('DARAXT_USTUNLAR');
      }
    }
    expect(soni).toBeGreaterThan(1);
  });
  it('transport maydonlari t2_qator dan so‘raladi', () => {
    const m = /const USTUNLAR = '([^']+)'/.exec(manba('api/t2-transport.ts'));
    expect(m).not.toBeNull();
    expect(yoqlari('t2_qator', m![1])).toEqual([]);
  });
});
