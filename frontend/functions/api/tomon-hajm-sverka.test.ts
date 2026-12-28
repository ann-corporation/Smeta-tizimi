import { describe, expect, it } from 'vitest';
import { oqishYuki } from './tomon';

// t2_zakazchik_hajm_v1 / t2_zakazchik_sverka_v1 (20270302150000) argument nomlari.
describe('shlyuz: buyurtmachi qator hajmi va sverka', () => {
  it('to‘g‘ri argumentlar', () => {
    expect(oqishYuki('hajm', new URLSearchParams('kompaniya_id=5&aloqa_id=1&obyekt_id=3&offset=200'))).toMatchObject({ p_aloqa_id: 1, p_obyekt_id: 3, p_offset: 200 });
    expect(oqishYuki('sverka', new URLSearchParams('kompaniya_id=5&aloqa_id=1&obyekt_id=3'))).toMatchObject({ p_aloqa_id: 1, p_obyekt_id: 3 });
  });
});
