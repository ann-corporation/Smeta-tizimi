import { describe, expect, it } from 'vitest';
import { ctxEntitilari, ctxTeng, entitilardanCtx, suhbatIdTozala } from './entity-ctx';

describe('ctx saqlash yordamchilari', () => {
  it('ctx -> entity: faqat musbat id, label obyektga, <=80', () => {
    const e = ctxEntitilari({ obyekt_id: 7, akt_id: 12 }, '  Navoiy   bog‘ ' + 'x'.repeat(100), 5);
    expect(e).toHaveLength(2);
    expect(e[0]).toMatchObject({ kind: 'obyekt', id: 7, ts: 5 });
    expect(e[0].label!.length).toBeLessThanOrEqual(80);
    expect(e[1]).toEqual({ kind: 'akt', id: 12, ts: 5 });
    expect(ctxEntitilari(null, 'x', 1)).toEqual([]);
    expect(ctxEntitilari({ obyekt_id: 1, smeta_id: 9 }, null, 1).map((x) => x.kind)).toEqual(['obyekt']);
  });
  it('entity -> ctx: yangi obyekt eski akt/smeta ni tashlaydi; axlat o‘tkazib yuboriladi', () => {
    expect(entitilardanCtx([{ kind: 'obyekt', id: 1 }, { kind: 'akt', id: 11 }, { kind: 'obyekt', id: 2 }])).toEqual({ obyekt_id: 2 });
    expect(entitilardanCtx([{ kind: 'obyekt', id: 1 }, { kind: 'akt', id: 11 }, { kind: 'akt', id: 12 }])).toEqual({ obyekt_id: 1, akt_id: 12 });
    expect(entitilardanCtx([{ kind: 'smeta', id: 5 }, { kind: 'x', id: 1 }, { kind: 'akt', id: -1 }, null, 'q'])).toBeNull();
    expect(entitilardanCtx('x')).toBeNull();
  });
  it('suhbatIdTozala va ctxTeng', () => {
    expect(suhbatIdTozala('abc-1_2.x')).toBe('abc-1_2.x');
    expect(suhbatIdTozala("a'b")).toBeNull();
    expect(suhbatIdTozala('x'.repeat(41))).toBeNull();
    expect(ctxTeng({ obyekt_id: 1 }, { obyekt_id: 1 })).toBe(true);
    expect(ctxTeng({ obyekt_id: 1 }, null)).toBe(false);
  });
});
