import { describe, expect, it } from 'vitest';
import { hseJurnalManbasi, sverkaManbasi, sverkaTomonManbasi } from './nashr';

describe('QR manba id lari (SQL kodlashi bilan bir xil)', () => {
  it('akt-sverka: kontragent * 1e8 + davr oxiri', () => {
    expect(sverkaManbasi(7, '2026-11-30')).toEqual({ jadval: 'bux_sverka', id: 720261130 });
    expect(sverkaManbasi(null, '2026-11-30')).toBeNull();
    expect(sverkaManbasi(7, '')).toBeNull();
  });
  it('ikki kompaniya sverkasi: (o‘z * 1e5 + ikkinchi) * 1e6 + YYMMDD, sig‘masa null', () => {
    expect(sverkaTomonManbasi(3, 12, '2026-11-30')).toEqual({ jadval: 'bux_sverka_tomon', id: 300012261130 });
    expect(sverkaTomonManbasi(3, 100000, '2026-11-30')).toBeNull();
    expect(sverkaTomonManbasi(3, null, '2026-11-30')).toBeNull();
  });
  it('instruktaj jurnali faqat oy boshidan olinganda bog‘lanadi', () => {
    expect(hseJurnalManbasi('vvodniy_jurnal', 5, '2026-11-01', '2026-11-30', '2026-12-23')).toEqual({ jadval: 'hse_kirish', id: 5202611 });
    expect(hseJurnalManbasi('ish_joyi_jurnal', 5, '2026-12-01', '2026-12-23', '2026-12-23')).toEqual({ jadval: 'hse_ish_joyi', id: 5202612 });
    expect(hseJurnalManbasi('vvodniy_jurnal', 5, '2026-11-05', '2026-11-30', '2026-12-23')).toBeNull();
    expect(hseJurnalManbasi('vvodniy_jurnal', 5, '2026-11-01', '2026-11-15', '2026-12-23')).toBeNull();
    expect(hseJurnalManbasi('naryad_dopusk', 5, '2026-11-01', '2026-11-30', '2026-12-23')).toBeNull();
    expect(hseJurnalManbasi('vvodniy_jurnal', null, '2026-11-01', '2026-11-30', '2026-12-23')).toBeNull();
  });
});
