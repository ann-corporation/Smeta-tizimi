/**
 * Contract (egasi 05.12, pul modeli v3 §1a, PR #887): imzo, tasdiq, rad, javob va ko'rish hech kimdan token yechmaydi.
 * /api/imzo hech bir yo'lida token sarflash/qaytarish RPC sini chaqirmasligi manba darajasida qotiriladi.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const manba = readFileSync(join(__dirname, 'imzo.ts'), 'utf8');

describe('/api/imzo - token yechilmaydi', () => {
  it('t2_token_sarfla_v1 / t2_token_qaytar_v1 / t2_token_yakunla_v1 chaqirilmaydi', () => {
    for (const rpc of ['t2_token_sarfla_v1', 't2_token_qaytar_v1', 't2_token_yakunla_v1']) expect(manba, rpc).not.toContain(rpc);
  });
  it('TOKEN_YETMAYDI (402) javobi yo\'q', () => {
    expect(manba).not.toContain('TOKEN_YETMAYDI');
    expect(manba).not.toMatch(/\b402\b/);
  });
});
