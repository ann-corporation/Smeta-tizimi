// @vitest-environment node
/**
 * Norma qidiruvi aniqligi, haqiqiy yozuvlar ustida (ma'lumot repoda EMAS):
 *   NORM_JUFT="<juft.json: { katalog:[{kod,nom,birlik}], juftlar:[{kod,nom,birlik}] }>" npx vitest run src/lib/smeta-ai/norm-juft-eval.local.test.ts
 *   NORM_LIBRARY_FIXTURE_ROOT="<norma kutubxonasi papkasi>" berilsa, 1 000 emas, to'liq kutubxonada o'lchanadi.
 */
import { expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { NormLibraryCatalog } from '../catalog-extraction/norm-library';
import { normOlchov, royxatKatalogi, yarmlarga, type NormJuftToplam } from './norm-juft-eval';
import type { AiKatalog } from './worker';

const FAYL = process.env.NORM_JUFT, ROOT = process.env.NORM_LIBRARY_FIXTURE_ROOT;
it.skipIf(!FAYL)('norma juftlari: sozlash va ko‘rilmagan yarim', async () => {
  const d = JSON.parse(fs.readFileSync(FAYL!, 'utf8')) as NormJuftToplam;
  const katalog = ROOT ? await NormLibraryCatalog.open(async (u: string) => new Response(fs.readFileSync(path.join(ROOT, path.basename(new URL(u, 'http://x').searchParams.get('f')!)))), '/api/norm-library') as unknown as AiKatalog : royxatKatalogi(d.katalog);
  const y = yarmlarga(d.juftlar);
  process.stdout.write(JSON.stringify({ sozlash: normOlchov(y.sozlash, katalog).natija, sinov: normOlchov(y.sinov, katalog).natija }, null, 1) + '\n');
  expect(y.sinov.length).toBeGreaterThan(0);
}, 600_000);
