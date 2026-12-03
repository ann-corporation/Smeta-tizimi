import { describe, expect, it } from 'vitest';
import { f2QoralamaSaqlanmaganmi } from './f2-qoralama-saqlanmagan';

const q = (qatorId: number, qty: number, narx?: number, amt?: number, yoq = false) => ({ qatorId, certifiedQuantity: qty, certifiedUnitPrice: narx, certifiedAmount: amt, priceIntentionallyAbsent: yoq });
const s = (qator_id: number, qty: number, narx: number | null, amt: number | null, yoq = false) => ({ qator_id, certified_quantity: qty, certified_unit_price: narx, certified_amount: amt, provenance_status: yoq ? 'price_intentionally_absent' : 'source_certified' });

describe('f2QoralamaSaqlanmaganmi (faqat badge)', () => {
  it('akt yo\'q - saqlanmagan; bo\'sh bo\'lsa yo\'q', () => {
    expect(f2QoralamaSaqlanmaganmi([q(1, 1, 2, 2)], null)).toBe(true);
    expect(f2QoralamaSaqlanmaganmi([], null)).toBe(false);
  });
  it('bir xil - saqlangan', () => expect(f2QoralamaSaqlanmaganmi([q(1, 2, 3, 6), q(2, 1, undefined, undefined, true)], [s(1, 2, 3, 6), s(2, 1, null, null, true)])).toBe(false));
  it('hajm / narx / to\'plam / narxsiz o\'zgarsa - saqlanmagan', () => {
    const base = [s(1, 2, 3, 6)];
    expect(f2QoralamaSaqlanmaganmi([q(1, 3, 3, 9)], base)).toBe(true);
    expect(f2QoralamaSaqlanmaganmi([q(1, 2, 4, 6)], base)).toBe(true);
    expect(f2QoralamaSaqlanmaganmi([q(1, 2, 3, 6), q(2, 1, 1, 1)], base)).toBe(true);
    expect(f2QoralamaSaqlanmaganmi([q(1, 2, undefined, undefined, true)], base)).toBe(true);
  });
});
