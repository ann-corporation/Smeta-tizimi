import { describe, expect, it } from 'vitest';
import { juftQosh, kelishuvJuft, narxniOgir, pulJuft, qatorSumma, taklifNarxi, tejam, TENDER_QQS_SUKUT } from './pul';

describe('tender puli (QQS bilan asosiy)', () => {
  it('sukut stavka 12, yagona yadrodan', () => expect(TENDER_QQS_SUKUT).toBe(12));
  it('NDS siz → QQS bilan / QQS summasi', () => {
    expect(pulJuft(1000000, 12)).toEqual({ qqsBilan: 1120000, qqsSiz: 1000000, qqs: 120000, foiz: 12 });
    expect(pulJuft(1000000, 0)).toEqual({ qqsBilan: 1000000, qqsSiz: 1000000, qqs: 0, foiz: 0 });
  });
  it('noma\'lum — null, 0 emas', () => {
    expect(pulJuft(null, 12)).toEqual({ qqsBilan: null, qqsSiz: null, qqs: null, foiz: 12 });
    expect(pulJuft(500, null)).toEqual({ qqsBilan: null, qqsSiz: 500, qqs: null, foiz: null });
    expect(pulJuft(500, undefined).qqsBilan).toBeNull();
  });
  it('qator summasi va tejam', () => {
    expect(qatorSumma(10, 950000)).toBe(9500000);
    expect(qatorSumma(null, 5)).toBeNull();
    expect(tejam(50000000, 28560000)).toEqual({ summa: 21440000, foiz: 42.88 });
    expect(tejam(null, 1)).toBeNull();
    expect(tejam(10, null)).toBeNull();
    expect(tejam(1000, 1200)?.summa).toBe(-200);   // byudjetdan oshdi
  });

  it('QQS bilan kelishilgan narx: jami miqdor × o‘sha narx tiyinigacha, QQSsiz va QQS shu jamidan', () => {
    const q = (miqdor: number, narxQqsBilan: number, foiz = 12) => ({ miqdor, ...{ narx: taklifNarxi(narxQqsBilan, true, foiz).narx }, narxQqsBilan });
    expect(kelishuvJuft([q(25, 1150000)], 12)).toEqual({ qqsBilan: 28750000, qqsSiz: 25669642.86, qqs: 3080357.14, foiz: 12 });
    /* Baza bilan bir xil raqamlar: supabase/tests/yetkazuvchi-toliq-pglite.mjs, 10-bo‘lim. */
    expect(kelishuvJuft([q(25, 1150000), q(7.3333, 89999.99)], 12).qqsBilan).toBe(29409996.93);
    /* QQSsiz kelishilgan narx avvalgidek hisoblanadi. */
    expect(kelishuvJuft([{ miqdor: 25, narx: 1026785.71, narxQqsBilan: null }], 12)).toEqual(pulJuft(25669642.75, 12));
    expect(kelishuvJuft([q(25, 1150000)], null)).toEqual({ qqsBilan: 28750000, qqsSiz: null, qqs: null, foiz: null });
    expect(kelishuvJuft([{ miqdor: null, narx: 1, narxQqsBilan: 1.12 }], 12).qqsBilan).toBeNull();
    expect(kelishuvJuft([], 12)).toEqual(pulJuft(0, 12)); // hech narsa qabul qilinmagan: 0 ma'lum son
    for (const [m, n, f] of [[3, 0.05, 12], [0.0001, 99999.99, 12], [17.7777, 123456.78, 15], [1000000, 0.01, 12]]) { const j = kelishuvJuft([q(m, n, f)], f); expect(Math.round((j.qqsSiz! + j.qqs!) * 100)).toBe(Math.round(j.qqsBilan! * 100)); }
  });
  it('taklif qatori: server QQSsiz narxni ham oladi; usul almashganda yozilgan narx o‘giriladi', () => {
    expect(taklifNarxi(1150000, true, 12)).toEqual({ narx: 1026785.71, narx_qqs_bilan: 1150000 });
    expect(taklifNarxi(985000, false, 12)).toEqual({ narx: 985000 });
    expect([narxniOgir(1026785.71, true, 12), narxniOgir(1150000, false, 12)]).toEqual([1150000, 1026785.71]);
    expect(juftQosh(pulJuft(100, 12), pulJuft(50, 12))).toEqual(pulJuft(150, 12));
  });
});
