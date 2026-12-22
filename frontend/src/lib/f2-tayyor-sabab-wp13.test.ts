import { describe, expect, it } from 'vitest';
import { f2YozishXatoMatni } from './f2-tayyor-sabab';

describe('WP-13 F-02: QATOR_ALMASHTIRILGAN qator id sini aytadi', () => {
  it('qatorlar bo\'lsa id lar xabarda; bo\'lmasa eski matn', () => {
    expect(f2YozishXatoMatni({ code: 'QATOR_ALMASHTIRILGAN', qatorlar: [11, 12] }, 'z')).toContain('#11, #12');
    expect(f2YozishXatoMatni({ code: 'QATOR_ALMASHTIRILGAN' }, 'z')).not.toContain('#');
    expect(f2YozishXatoMatni({ code: 'QATOR_ALMASHTIRILGAN', qatorlar: { ok: true } }, 'z')).not.toContain('#');
  });
});
