/** Qolgan hajm tugmasi: kimga va qachon ko'rinadi. Sintetik ma'lumot, tarmoq yo'q. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

const m = vi.hoisted(() => ({ rol: 'pto' }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 1, rol: m.rol } }) }));

import type { AktHajm } from '../../lib/akt-hajm';
import { AktHajmQator } from './AktHajmQator';

const KAM: AktHajm = { holat: 'kam', akt: 8, farq: 1, fakt: 9, hajmsiz: [], aktlar: [1], qoralamaMumkin: true };
const och = (hajm: AktHajm, rol = 'pto') => { m.rol = rol; render(<AktHajmQator kompaniyaId={1} obyektId={2} qatorId={3} birlik="m3" hajm={hajm} aktlar={new Map([[2, { raqam: '2', holat: 'yangi' }]])} yozish onTayyor={() => {}} />); };
afterEach(cleanup);

describe('AktHajmQator', () => {
  it('PTO: tugma bor', () => { och(KAM); expect(screen.getByTestId('qolgan-hajm-akt')).toBeTruthy(); expect(screen.queryByTestId('qoralama-pto')).toBeNull(); });
  it('prorab: baza ruxsat bermaydi — tugma o‘rniga kim yozishi aytiladi', () => {
    och(KAM, 'prorab'); expect(screen.queryByTestId('qolgan-hajm-akt')).toBeNull(); expect(screen.getByTestId('qoralama-pto').textContent).toBe('Qolgan hajmga aktni PTO yozadi.');
  });
  it('qoralama qolgan hajmni yopgan: tugma yo‘q, qoralama raqami ko‘rinadi; yopmagan bo‘lsa tugma qoladi', () => {
    och({ ...KAM, qoralamalar: [2], qoralamaHajm: 1 });
    expect(screen.queryByTestId('qolgan-hajm-akt')).toBeNull(); expect(screen.getByText('Qolgan hajmga qoralama bor: № 2')).toBeTruthy();
    cleanup(); och({ ...KAM, farq: 3, fakt: 11, qoralamalar: [2], qoralamaHajm: 1 }); expect(screen.getByTestId('qolgan-hajm-akt')).toBeTruthy();
  });
});
