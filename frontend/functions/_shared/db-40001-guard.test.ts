import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * PostgREST SQLSTATE 40001 ni cheksiz qayta bajaradi (2026-12-27: bitta eskirgan so'rov soatlab aylandi).
 * Biznes ziddiyati PT409 bilan ko'tariladi. Quyidagi tarixiy fayllar 20270301230000 yamasi bilan yopilgan;
 * yangi migratsiyada 40001 / serialization_failure KO'TARILMAYDI.
 */
const DIR = resolve(process.cwd(), '../supabase/migrations');
const TARIXIY: Record<string, number> = {
  '20260829051300_t2_procurement_request_contract_v1.sql': 1,
  '20260829051320_t2_mindmap_command_contract_hardening.sql': 11,
  '20260830030000_t2_resource_command_v2.sql': 4,
  '20260830040000_t2_entity_participant_command_contract.sql': 4,
  '20260924120000_t2_additional_replacement_v1.sql': 1,
};
const KOTARISH = /errcode\s*=\s*'(40001|serialization_failure)'|raise\s+(exception\s+)?(sqlstate\s+'40001'|serialization_failure)/gi;
const sanoq = (sql: string) => sql.replace(/--[^\n]*/g, '').match(KOTARISH)?.length ?? 0;

describe('migratsiyalarda 40001 ko‘tarilmaydi', () => {
  it('qoida o‘zi ishlaydi', () => {
    expect(sanoq("raise exception 'x' using errcode = '40001';")).toBe(1);
    expect(sanoq("raise sqlstate '40001';")).toBe(1);
    expect(sanoq('raise serialization_failure;')).toBe(1);
    expect(sanoq("raise exception 'x' using errcode = 'PT409'; -- errcode='40001'")).toBe(0);
  });
  it('tarixiy fayllardan tashqarida yo‘q', () => {
    const topildi: Record<string, number> = {};
    for (const f of readdirSync(DIR)) {
      /* rollback eski ta'rifni tiklashi mumkin; yamaning o'zi 40001 ni faqat regexp matnida tutadi. */
      if (!f.endsWith('.sql') || /\.(rollback|acceptance|reconciliation)\.sql$/.test(f) || f.startsWith('20270301230000_')) continue;
      const n = sanoq(readFileSync(resolve(DIR, f), 'utf8'));
      if (n) topildi[f] = n;
    }
    expect(topildi).toEqual(TARIXIY);
  });
});
