// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { jarvisTools } from './tool-registry';

/* Haftalik hisobot lug'ati SQL'da yashaydi: reestrga vosita qo'shilib, lug'at unutilsa, uning xatolari hisobotga jimgina tushmaydi. */
const papka = resolve(__dirname, '../../../../supabase/migrations');
const eng_yangi = readdirSync(papka)
  .filter(f => f.endsWith('.sql') && !f.endsWith('.rollback.sql') && !f.endsWith('.acceptance.sql'))
  .sort().reverse()
  .find(f => /create or replace function public\.t2_jarvis_haftalik_taklif_v1\(/.test(readFileSync(resolve(papka, f), 'utf8')));
const sql = eng_yangi ? readFileSync(resolve(papka, eng_yangi), 'utf8') : '';
const reestr = Object.entries(jarvisTools).filter(([, v]) => v.mode === 'read').map(([k]) => k).sort();

describe('Jarvis haftalik lug\'ati va o\'qish vositalari reestri', () => {
  it('lug\'at (hisobga olinadigan amallar) reestr bilan aynan teng', () => {
    const lugat = sql.match(/c\.amal in \(([^)]*'read\.[^)]*)\)\s*and c\.hodisa = 'xato'/)?.[1] ?? '';
    expect([...lugat.matchAll(/'read\.([a-z0-9_]+)'/g)].map(m => m[1]).sort()).toEqual(reestr);
  });
  it('har vositaning odam o\'qiydigan yorlig\'i bor', () => {
    const yorliq = [...sql.matchAll(/'read\.([a-z0-9_]+)','[^']*[А-Яа-я][^']*'/g)].map(m => m[1]).sort();
    expect(yorliq).toEqual(reestr);
  });
});
