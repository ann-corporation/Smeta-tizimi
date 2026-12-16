import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { pnlTozala } from '../../api/t2-rahbar-pnl';
import { PnlTanasi } from './RealFoydaPanel';

const paket = (u: number) => ({ qqs_bilan: u * 1.12, qqs: u * 0.12, ustamali: u, ustamasiz: u * 0.8, qqs_foiz: 12, ustamasiz_qism: 0,
  kesim: { chel: 1, mash: 1, mat: 1, ob: 0, subpudrat: 0, svod: 0, ustamasiz: 0, nomalum: 0 }, soat: { chel: 0, mash: 0, mashinist: 0 },
  subpudratchilar: [], narxsiz_soni: 0, qator_soni: 3 });
const chiz = (x: Record<string, unknown>) => render(<MemoryRouter><PnlTanasi n={pnlTozala(x)} /></MemoryRouter>);
afterEach(cleanup);

describe('Real foyda/zarar paneli', () => {
  it('noma’lum qiymat — «—», nol emas; foyda null bo‘lsa sabab ko‘rinadi', () => {
    chiz({ ok: true, manba: 'katalog', smeta: paket(1000), joriy: null, f2: null, farq: null,
      qamrov: { manba: 'katalog', foiz_summa: null, toliq: false, narxsiz_soni: 5, hudud_nomalum: 0, hudud_boshqa: 2, nds_otkazildi: 1 },
      fakt: { jami: null, toliq: false, yetishmaydi: ['МАТ'], prixod: { jami: null, narxsiz_soni: 0 } },
      foyda: { toliq: false, ustamali: null, ustamasiz: null, sabab: 'f2_yoq' } });
    expect(screen.getByTestId('pnl-joriy').textContent).toContain('—');
    expect(screen.getByTestId('pnl-joriy').textContent).not.toMatch(/\b0\b/);
    expect(screen.getByTestId('pnl-foyda').textContent).toContain('—');
    expect(screen.getByTestId('pnl-sabab').textContent).toBe('Pudratchi yakunlagan F2 yo‘q');
    expect(screen.getByTestId('pnl-qamrov').textContent).toContain('narxi topilmagan qatorlar');
    expect(screen.getByTestId('pnl-qamrov').textContent).toContain('boshqa hudud');
  });
  it('to‘liq natija: farq va foyda ustamali/ustamasiz alohida', () => {
    chiz({ ok: true, manba: 'prixod', smeta: paket(1000), joriy: paket(1100), f2: paket(500),
      farq: { ustamali: 100, ustamasiz: 80, qqs: 12 },
      qamrov: { manba: 'prixod', foiz_summa: 100, toliq: true, narxsiz_soni: 0 },
      fakt: { jami: 300, toliq: true, yetishmaydi: [], prixod: { jami: 300, narxsiz_soni: 0 }, mat: { buxgalteriya: 350, prixod: 300, farq: 50, asos: 'bux' } },
      foyda: { toliq: true, ustamali: 200, ustamasiz: 100, sabab: null } });
    expect(screen.getByTestId('pnl-farq').textContent).toContain('100');
    expect(screen.getByTestId('pnl-foyda').textContent).toContain('200');
    expect(screen.queryByTestId('pnl-sabab')).toBeNull();
    expect(screen.getByTestId('pnl-mat').textContent).toContain('buxgalteriya');
    expect(screen.getByTestId('pnl-mat-farq').className).toContain('warn');
    expect(screen.getByTestId('pnl-mat-asos').textContent).toContain('buxgalteriya');
    expect(screen.getByTestId('pnl-foyda').textContent).toContain('material');
  });
  it('material: biri noma’lum — farq «—», belgi yo‘q', () => {
    chiz({ ok: true, manba: 'smeta', smeta: paket(1000), fakt: { jami: null, prixod: {}, mat: { buxgalteriya: null, prixod: 120, farq: null, asos: 'prixod' } }, foyda: {} });
    expect(screen.getByTestId('pnl-mat-farq').textContent).toContain('—');
    expect(screen.getByTestId('pnl-mat-farq').className).not.toContain('warn');
  });
  it('buzuq javob xavfsiz tozalanadi', () => {
    const n = pnlTozala({ ok: true });
    expect(n.smeta).toBeNull(); expect(n.joriy).toBeNull(); expect(n.fakt.jami).toBeNull(); expect(n.foyda.ustamali).toBeNull(); expect(n.manba).toBe('smeta');
  });
});
