/** Q-Z1 (egasi 22.12.2026): tolov_zanjir — F-3 sotuvi yo'q buyurtmachi shartnomasida qarz noma'lum (NULL + sabab), 0 yoki manfiy emas. */
import { describe, expect, it } from 'vitest';
import { zanjirQarzNomalum } from '../src/tools/moliya-f3';

const yuqori = (o: Record<string, unknown>) => ({ shartnoma_id: 10, yonalish: 'debitor', f3_soni: 2, tolov_soni: 2, f3_sotuv_qqs_bilan: 1680, tolangan_qqs_bilan: 1440, qarz_qqs_bilan: 240, ...o });

describe('zanjirQarzNomalum', () => {
  it('F-3 bor qator o‘zgarmaydi (qo‘lda: 1680 - 1440 = 240)', () => {
    const r = zanjirQarzNomalum({ ok: true, yuqori: [yuqori({})], quyi: [] });
    expect(r.yuqori[0]).toEqual(yuqori({}));
  });
  it('eski server: f3_soni 0 bo‘lsa -500 -> NULL + F3_YOQ; to‘lov ko‘rinadi', () => {
    const r = zanjirQarzNomalum({ ok: true, yuqori: [yuqori({ shartnoma_id: 12, f3_soni: 0, f3_sotuv_qqs_bilan: null, tolangan_qqs_bilan: 500, qarz_qqs_bilan: -500 })] });
    const x = r.yuqori[0] as Record<string, unknown>;
    expect([x.qarz_qqs_bilan, x.qarz_sabab, x.tolangan_qqs_bilan]).toEqual([null, 'F3_YOQ', 500]);
    expect(String(x.qarz_izoh)).toMatch(/noma'lum/);
  });
  it('yangi server: NULL + sabab o‘tadi; quyi zanjir tegilmaydi', () => {
    const quyi = [{ shartnoma_id: 11, yonalish: 'kreditor', qarz_qqs_bilan: null }];
    const r = zanjirQarzNomalum({ ok: true, yuqori: [yuqori({ f3_soni: 0, qarz_qqs_bilan: null, qarz_sabab: 'F3_YOQ' })], quyi });
    expect((r.yuqori[0] as Record<string, unknown>).qarz_qqs_bilan).toBeNull();
    expect(r.quyi).toBe(quyi);
  });
  it('{ ok: true } — faqat shu: o‘zgarishsiz qaytadi, yiqilmaydi', () => {
    expect(zanjirQarzNomalum({ ok: true })).toEqual({ ok: true });
    expect(zanjirQarzNomalum(null)).toBeNull();
  });
});
