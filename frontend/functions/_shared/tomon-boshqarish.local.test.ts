// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, it } from 'vitest';

/**
 * /api/tomon yozuvlari (obyektni ulashish, tashqi aloqa) BFF da faqat document.read talab qiladi — to‘siq bazada.
 * Haqiqiy SQL: `_t2_tomon_rol_ok` va `_t2_tomon_azo` pglite da ishga tushiriladi.
 */
const migration = (name: string) => readFileSync(resolve(process.cwd(), '../supabase/migrations', name + '.sql'), 'utf8');
const funksiya = (name: string, fn: string) => {
  const m = migration(name).match(new RegExp(`create or replace function public\\.${fn}\\([\\s\\S]*?\\$(\\w*)\\$[\\s\\S]*?\\$\\1\\$`, 'i'));
  if (!m) throw new Error(`${fn} topilmadi: ${name}`);
  return m[0] + ';';
};
const runtime = process.env.PGLITE_DIR;

it.skipIf(!runtime)('faqat ko‘rish rollari tomon boshqaruvi amallarida 42501 oladi; UI ro‘yxati bazaga teng', async () => {
  const { PGlite } = await import(/* @vite-ignore */ pathToFileURL(resolve(runtime!, 'dist/index.js')).href);
  const db = new PGlite();
  try {
    await db.exec(`create function public.t2_actor_kompaniya_azo_tekshir(p_k bigint, p_a bigint) returns text language sql as $$ select current_setting('sinov.rol') $$;`);
    await db.exec(funksiya('20261214990000_t2_tomon_rol_murojaat_tiklash_v1', '_t2_tomon_rol_ok'));
    await db.exec(funksiya('20261106200000_t2_tomon_aloqa_v1', '_t2_tomon_azo'));
    const chaqir = async (rol: string) => {
      await db.exec(`set sinov.rol = '${rol}'`);
      return db.query("select public._t2_tomon_azo(1, 17, 'boshqarish')");
    };
    for (const rol of ['kuzatuvchi', 'pudratchi', 'buyurtmachi', 'inspektor']) await expect(chaqir(rol)).rejects.toMatchObject({ code: '42501' });
    const hook = readFileSync(resolve(process.cwd(), 'src/umumiy/kontekst/useTomonBoshqaradi.ts'), 'utf8');
    const ui = [...hook.match(/const BOSHQARADI = \[([^\]]*)\]/)![1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
    const hammaRol = [...ui, 'pto', 'prorab', 'master', 'buxgalter', 'taminotchi', 'kuzatuvchi', 'pudratchi', 'buyurtmachi', 'inspektor', 'loyihachi'];
    for (const rol of hammaRol) {
      const r = await db.query(`select public._t2_tomon_rol_ok('${rol}', 'boshqarish') as ok`);
      expect([rol, (r.rows[0] as { ok: boolean }).ok]).toEqual([rol, ui.includes(rol)]);
    }
  } finally { await db.close(); }
}, 120_000);
