import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { rahbarTozala, type NarxRahbarJavob } from '../../lib/narx-dinamika/korinish';
import { NarxXavfiPlitkaKorinishi } from './NarxXavfiPlitka';

const d = (o: Record<string, unknown> = {}): NarxRahbarJavob => rahbarTozala({
  ok: true, kompaniya_id: 1, hisob_sana: '2026-12-03', obyekt_soni: 5, toza_soni: 2, eskirgan_soni: 1, yoq_soni: 2,
  jami: { qoldiq_farq_ustamasiz: 150000, ustamali_farq_taxminiy: 187500, ustamali_obyekt_soni: 2, nomalum_baza: 40000 },
  obyektlar: [{ obyekt_id: 7, nom: 'Obyekt A', farq: 100000, ustamali_farq: 125000, nomalum_baza: 10000, malum_foiz: 80, hisoblandi: '2026-12-03T10:00:00Z' },
    { obyekt_id: 8, nom: 'Obyekt B', farq: 50000, ustamali_farq: 62500, nomalum_baza: 30000, malum_foiz: 50, hisoblandi: '2026-12-03T10:00:00Z' }],
  eskirgan_obyektlar: [{ obyekt_id: 9, nom: 'Obyekt C', kesh: 'eskirgan' }], ...o,
})!;
const chiz = (x: NarxRahbarJavob) => render(<MemoryRouter><NarxXavfiPlitkaKorinishi d={x} /></MemoryRouter>);
afterEach(cleanup);

describe('Rahbar plitkasi «Narx xavfi»', () => {
  it('yig‘indi ustamasiz asosiy; ustamali taxminiy; eskirgan+keshsiz obyektlar soni alohida', () => {
    chiz(d());
    expect(screen.getByTestId('pult-narx-jami').textContent).toContain('+150 000');
    expect(screen.getByTestId('pult-narx-ustamali').textContent).toContain('taxminiy');
    expect(screen.getByTestId('pult-narx-kesh').textContent).toContain('2 / 5');
    expect(screen.getByTestId('pult-narx-yangilanmagan').textContent).toContain('3'); // 1 eskirgan + 2 yo'q
  });

  it('toza keshli obyekt yo‘q: yig‘indi «—» (0 emas), faqat sanoq ko‘rinadi', () => {
    chiz(d({ jami: null, toza_soni: 0, eskirgan_soni: 3, yoq_soni: 2, obyektlar: [] }));
    expect(screen.getByTestId('pult-narx-jami').textContent).toContain('—');
    expect(screen.getByTestId('pult-narx-jami').textContent).not.toMatch(/\b0\b/);
    expect(screen.queryByTestId('pult-narx-ustamali')).toBeNull();
    expect(screen.getByTestId('pult-narx-yangilanmagan').textContent).toContain('5');
  });

  it('ustamali hisoblanmagan — «—»; hammasi yangi bo‘lsa «eskirgan» qatori chiqmaydi; obyekt havolasi tabga olib boradi', () => {
    chiz(d({ jami: { qoldiq_farq_ustamasiz: 10, ustamali_farq_taxminiy: null, ustamali_obyekt_soni: 0, nomalum_baza: null }, toza_soni: 5, eskirgan_soni: 0, yoq_soni: 0 }));
    expect(screen.getByTestId('pult-narx-ustamali').textContent).toContain('—');
    expect(screen.queryByTestId('pult-narx-yangilanmagan')).toBeNull();
    expect(screen.getByText('Obyekt A').closest('a')?.getAttribute('href')).toBe('/admin/holat/7?panel=narx-dinamika');
  });
});
