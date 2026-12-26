import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { TortRaqam } from '../../components/rahbar-panel/RahbarBugun';
import { ishHaqiQarzi, menQarzman, oxirgiOylar, pulTrendi, pulXulosasi, yetkazuvchiQarzi } from './tort-raqam';

// Faqat sintetik ma'lumot; kutilgan sonlar qo'lda hisoblangan.
const k = (id: number, nom: string, kod: string, yopilish: number) => ({ kontragent_id: id, kontragent: nom, inn: null, kod, nom_uz: null, nom_ru: null, ochilish: 0, dt: 0, kt: 0, yopilish });
const p = (id: number, sana: string, dt: string, kt: string, summa: number) => ({
  id, sana, dt, kt, summa, kontragent_id: null, kontragent: null, shartnoma_id: null, shartnoma_raqam: null, obyekt_id: null, manba_tur: 'tolov', manba_id: id, qism: '', hujjat: null, tur: 'avto' as const, storno_id: null, izoh: null,
});

describe('4 raqam tanlovchilari', () => {
  it('yetkazuvchi qarzi: faqat 6010 Kt qoldiqlari, avans bilan netlanmaydi', () => {
    const r = yetkazuvchiQarzi([k(1, 'A', '6010', -700), k(2, 'B', '6010', -300), k(2, 'B', '4310', 500), k(3, 'C', '6410', -999)]);
    expect(r.jami).toBe(1000);
    expect(r.royxat.map((x) => [x.nom, x.summa])).toEqual([['A', 700], ['B', 300]]);
  });
  it('6010 yozuvi yo‘q — null (0 emas)', () => {
    expect(yetkazuvchiQarzi([k(1, 'A', '4010', 5)]).jami).toBeNull();
  });
  it('ish haqi: Kt qoldiq qarz, Dt qoldiq 0, yozuv yo‘q null', () => {
    const q = (yopilish: number) => ({ kod: '6710', nom_uz: null, nom_ru: null, tur: 'passiv', ochilish: 0, dt: 0, kt: 0, yopilish });
    expect(ishHaqiQarzi([q(-250)] as never)).toBe(250);
    expect(ishHaqiQarzi([q(10)] as never)).toBe(0);
    expect(ishHaqiQarzi([])).toBeNull();
  });
  it('men qarzman: ikkalasi noma’lum — null; bittasi ma’lum — o‘shasi', () => {
    expect(menQarzman(null, null)).toBeNull();
    expect(menQarzman(1000, null)).toBe(1000);
    expect(menQarzman(1000, 250)).toBe(1250);
  });
  it('oxirgi oylar yil chegarasidan o‘tadi', () => {
    expect(oxirgiOylar('2026-02-10', 4)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
  });
  it('pul trendi bugungi qoldiqdan orqaga; jurnal to‘liq bo‘lmasa chizilmaydi', () => {
    const q = [p(1, '2026-11-05', '5110', '4010', 400), p(2, '2026-12-03', '6010', '5110', 100), p(3, '2026-12-04', '5110', '5010', 50)];
    expect(pulTrendi(1000, { qatorlar: q, jami: 3 }, ['2026-10', '2026-11', '2026-12'])).toEqual([700, 1100, 1000]);
    expect(pulTrendi(1000, { qatorlar: q, jami: 9 }, ['2026-12'])).toBeNull();
    expect(pulTrendi(null, { qatorlar: q, jami: 3 }, ['2026-12'])).toBeNull();
  });
  it('mini-grafik faqat o‘z qiymatining tarixi bor kartada (pul) chiziladi', () => {
    const d = {
      bugun: '2026-12-26',
      osv: { qatorlar: [{ kod: '5110', nom_uz: null, nom_ru: null, tur: 'aktiv', ochilish: 0, dt: 0, kt: 0, yopilish: 1000 }] },
      kontragent: { qatorlar: [k(1, 'A', '6010', -700)] },
      jurnalTrend: { jami: 1, qatorlar: [p(1, '2026-11-05', '5110', '4010', 400)] },
      panel: null, pnl: null,
    };
    const { container } = render(<MemoryRouter><TortRaqam d={d as never} /></MemoryRouter>);
    expect([...container.querySelectorAll('svg polyline')].map((x) => x.closest('[data-testid^="raqam-"]')?.getAttribute('data-testid'))).toEqual(['raqam-pul']);
  });
  it('pul xulosasi: noma’lum bo‘lsa xulosa yo‘q', () => {
    expect(pulXulosasi(100, 40)).toEqual({ holat: 'yetadi', farq: 60 });
    expect(pulXulosasi(100, 140)).toEqual({ holat: 'yetmaydi', farq: -40 });
    expect(pulXulosasi(100, null).holat).toBe('nomalum');
  });
});
