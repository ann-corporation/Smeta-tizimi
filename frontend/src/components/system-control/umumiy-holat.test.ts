import { describe, expect, it } from 'vitest';
import { umumiyHolat } from './umumiy-holat';

const bosh = { health: [], capabilities: [], integrations: [], jobs: [], incidents: [], auditEvents: [] };
const sog = { id: 'x', name: 'x', status: 'healthy' as const };
describe('umumiyHolat', () => {
  it('hamma bo‘sh/nol — «unknown» (sog‘lom emas)', () => {
    expect(umumiyHolat(bosh)).toBe('unknown');
    expect(umumiyHolat({ ...bosh, health: [sog as never] })).toBe('unknown');
  });
  it('haqiqiy signal bo‘lsa sog‘lom; xato/ogohlantirish ustun', () => {
    expect(umumiyHolat({ ...bosh, health: [sog as never], jobs: [{} as never] })).toBe('healthy');
    expect(umumiyHolat({ ...bosh, health: [{ ...sog, status: 'warning' } as never] })).toBe('warning');
    expect(umumiyHolat({ ...bosh, health: [{ ...sog, status: 'failed' } as never, sog as never] })).toBe('failed');
  });
});
