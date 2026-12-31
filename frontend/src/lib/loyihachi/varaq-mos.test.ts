import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { nomdaBelgiBormi, varaqAniqBelgi } from './varaq-mos';
import { varaqKalit } from '../loyiha-smeta/tahlil';

/** Umumiy namunalar: serverdagi SQL egizak ham aynan shu faylda tekshiriladi (supabase/tests/chizma-kutilmoqda-pglite.mjs). */
const N = JSON.parse(readFileSync(join(__dirname, '../../../../supabase/tests/varaq-belgi-namunalar.json'), 'utf8')) as { varaq: [string, string, string | null][]; nom: [string, string, boolean][] };

describe('varaqAniqBelgi', () => {
  it.each(N.varaq)('%s + %s → %s', (m, v, k) => expect(varaqAniqBelgi(m, v)).toBe(k));
  it('oddiy belgi PTO xaritasidagi kalit bilan bir xil', () => {
    for (const s of ['КЖ-12', 'KR-5', 'АР-3.1']) { const [m, v] = s.split('-'); expect(varaqAniqBelgi(m, v)).toBe(varaqKalit(s)); }
  });
});

describe('nomdaBelgiBormi: faqat aniq moslik', () => {
  it.each(N.nom)('«%s» ichida %s: %s', (nom, belgi, bor) => expect(nomdaBelgiBormi(nom, belgi)).toBe(bor));
});
