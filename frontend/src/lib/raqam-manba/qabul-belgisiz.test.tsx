// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { BuyurtmachiQarziKorinishi } from './BuyurtmachiQarzi';
import { obyektQarzi, qarz, raqamliPanel, shartnomaQarzi } from './index';
import type { RahbarPanel } from '../../api/t2-rahbar-panel';

afterEach(cleanup);

/** Sintetik: tasdiqlangan 1000 (ikki obyekt), to'lov parametr; qabul_soni — belgilangan aktlar soni. */
const panel = (tolangan: number, qabul: number, soni: number) => ({
  kartalar: { debitor: { qiymat: 1000 - tolangan, hujjatlangan: 1000, tolangan, yosh: null }, tolandi: { jami: tolangan } },
  obyektlar: [{ obyekt_id: 1, tolangan, qarz: 600 - tolangan }, { obyekt_id: 2, tolangan: 0, qarz: 400 }],
  shartnomalar: [{ id: 9, obyektlar: [1, 2], tolangan, f2_qqs_bilan: 1000 }],
  diqqat: [],
  qabul: {
    jami: { tasdiqlangan: 1000, qabul, qabul_qilinmagan: 1000 - qabul, yuborilgan: 0, akt_soni: 2, qabul_soni: soni, yosh: null },
    obyektlar: [
      { obyekt_id: 1, qabul, qabul_qilinmagan: 600 - qabul, akt_soni: 1, qabul_soni: soni },
      { obyekt_id: 2, qabul: 0, qabul_qilinmagan: 400, akt_soni: 1, qabul_soni: 0 },
    ],
  },
}) as unknown as RahbarPanel;
const chiz = (p: RahbarPanel) => render(<MemoryRouter><BuyurtmachiQarziKorinishi p={p} /></MemoryRouter>);

describe('qabul belgisi', () => {
  it('belgi umuman yo‘q: tasdiqlangan F-2 − to‘lov, ajratishsiz, belgi va F-3 amali bilan', () => {
    const p = panel(100, 0, 0);
    expect(qarz(p)).toMatchObject({ qiymat: 900, asos: 'belgisiz', qabulQilinmagan: null });
    expect(shartnomaQarzi(p, 9)).toBe(900);
    expect(obyektQarzi(p, p.obyektlar[0])).toBe(500);
    expect(raqamliPanel(p).kartalar.debitor.qiymat).toBe(900);
    chiz(p);
    expect(screen.getByTestId('qabul-belgilanmagan').querySelector('a')?.getAttribute('href')).toBe('/admin/nakopitelniy');
    expect(screen.queryByTestId('qabul-qilinmagan')).toBeNull();
  });

  it('birinchi belgidan boshlab: qabul qilingan − to‘lov, qolgani qabul kutilmoqda; belgisiz obyekt o‘z asosida', () => {
    const p = panel(100, 600, 1);
    expect(qarz(p)).toMatchObject({ qiymat: 500, asos: 'qabul', qabulQilinmagan: 400 });
    expect(shartnomaQarzi(p, 9)).toBe(500);
    expect(obyektQarzi(p, p.obyektlar[1])).toBe(400);
    chiz(p);
    expect(screen.getByTestId('qabul-qilinmagan')).toBeTruthy();
    expect(screen.queryByTestId('qabul-belgilanmagan')).toBeNull();
  });

  it('to‘lov aktlardan oshgan: avans / ortiqcha to‘lov, manfiy qarz emas', () => {
    for (const p of [panel(1200, 0, 0), panel(700, 600, 1)]) {
      expect(qarz(p).qiymat).toBeLessThan(0);
      chiz(p);
      const matn = screen.getByTestId('buyurtmachi-qarzi-qiymat').textContent ?? '';
      expect(matn).toContain('avans / ortiqcha to‘lov');
      expect(matn).not.toMatch(/[-\u2212]\s?\d[\d\s]*,\d/);
      cleanup();
    }
  });
});
