import { describe, expect, it } from 'vitest';
import { pulHisobiNishonlari } from './domen.sql-tahlil';

/** Pul qo'riqchisini chetlab o'tish shakllari (2026-12-04: buxgalteriya PR'larida topilgan). */
describe('pulHisobiNishonlari: chetlab o\'tish shakllari', () => {
  it('round(pul, 2) - eski qoida', () => {
    expect(pulHisobiNishonlari('select round(h.obyomi * h.narx, 2)')).toContain('round(pul,2)');
  });
  it('(miqdor x narx)::numeric(18,2) cast - round ning boshqa shakli', () => {
    expect(pulHisobiNishonlari('select (h.obyomi * h.narx)::numeric(18, 2)')).toContain('(pul)::numeric(p,2)');
    expect(pulHisobiNishonlari('select (m.obyomi * coalesce(m.h_narx, o.narx))::numeric(18,2)')).toContain('(pul)::numeric(p,2)');
  });
  it('t2_bux_* da o\'zgaruvchi nomidan qat\'i nazar (tezlik, ulush, xarajat)', () => {
    expect(pulHisobiNishonlari('v := round(least(v_bal * p_os.tezlik / p_os.muddat_oy, v_bal - p_os.qoldiq_qiymat), 2);', '_t2_bux_os_jadval')).toContain('round(pul,2)');
    expect(pulHisobiNishonlari('v := round(v_pool * v_ulush / 100, 2);', 't2_bux_ustama_taqsimot_v1')).toContain('round(pul,2)');
    expect(pulHisobiNishonlari('select (a * b)::numeric(18, 2)', 't2_bux_x_v1')).toContain('(pul)::numeric(p,2)');
  });
  it('toza: yadro chaqiruvi, kiritishni normallashtirish, foiz ko\'rinishi', () => {
    expect(pulHisobiNishonlari('select public._t2_bux_pul_v1(h.obyomi, h.narx)', 't2_bux_mat_sverka_v1')).toEqual([]);
    expect(pulHisobiNishonlari('v_sum := p_summa::numeric(18, 2);', 't2_bux_avans_v1')).toEqual([]);
    expect(pulHisobiNishonlari('round(least(1::numeric, d.daromad / d.f2), 6)', 't2_bux_x_v1')).toEqual([]);
    expect(pulHisobiNishonlari('round(v_bal, 2)', 't2_bux_x_v1')).toEqual([]);
  });
});
