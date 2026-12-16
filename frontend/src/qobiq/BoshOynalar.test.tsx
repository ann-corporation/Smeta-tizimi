import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

const ST = vi.hoisted(() => ({ kid: 5 as number | null, kut: { data: undefined, isPending: false, isError: false } as Record<string, unknown> }));
vi.mock('../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ globalRejim: ST.kid == null, joriy: ST.kid == null ? null : { id: ST.kid } }) }));
vi.mock('./useNavKontekst', () => ({ useNavKontekst: () => ({ superadmin: true, rol: 'superadmin' }) }));
vi.mock('./useKutilmoqda', () => ({ useKutilmoqda: () => ({ ...ST.kut, refetch: vi.fn() }) }));
import { BugunOyna, KutilmoqdaOyna } from './BoshOynalar';

const karta = (o: Record<string, unknown>) => ({ tur: 'imzo', manba_jadval: 't2_xat', manba_id: 3, obyekt_id: null, sarlavha: 'Xat 3', kimdan: 'Ali', muddat: null, holat: 'yuborildi', amallar: ['ochish'], summa: null, yaratilgan: '2026-12-01', kechikkan: false, oqilmagan: true, bildirishnoma_idlar: [], ...o });
const Joy = () => <div data-testid="joy">{useLocation().pathname + useLocation().search}</div>;
const qur = (el: React.ReactNode) => render(<MemoryRouter><Routes><Route path="*" element={<>{el}<Joy /></>} /></Routes></MemoryRouter>);
afterEach(() => { cleanup(); ST.kid = 5; ST.kut = { data: undefined, isPending: false, isError: false }; });

describe('Bosh: Kutilmoqda va Bugun (Variant A)', () => {
  it('Kutilmoqda: kartalar, tur chipi, «Ochish» mavjud oqimga (/q/a/…) olib boradi', () => {
    ST.kut = { data: { jami: 2, oqilmagan: 1, qatorlar: [karta({}), karta({ tur: 'javob', manba_id: 4, sarlavha: 'Xat 4', kechikkan: true, oqilmagan: false })] }, isPending: false, isError: false };
    qur(<KutilmoqdaOyna />);
    expect(screen.getAllByTestId('kutilmoqda-karta')).toHaveLength(2);
    fireEvent.click(screen.getByTestId('kutilmoqda-tur-javob'));
    expect(screen.getAllByTestId('kutilmoqda-karta')).toHaveLength(1);
    expect(screen.getByText('Kechikkan')).toBeTruthy();
    fireEvent.click(screen.getByText('Ochish'));
    expect(screen.getByTestId('joy').textContent).toBe('/q/a/hujjat-aylanish?xat=4');
  });

  it('Kutilmoqda bo‘sh: «Hammasi tayyor» bo‘sh holat kartasi; ish joyi yo‘q: tanlash taklifi', () => {
    ST.kut = { data: { jami: 0, oqilmagan: 0, qatorlar: [] }, isPending: false, isError: false };
    qur(<KutilmoqdaOyna />);
    expect(screen.getByTestId('kutilmoqda-bosh')).toBeTruthy();
    cleanup(); ST.kid = null;
    qur(<KutilmoqdaOyna />);
    expect(screen.getByTestId('kutilmoqda-ish-joyi-yoq')).toBeTruthy();
  });

  it('Bugun: 3 Holat kartasi (obyekt, kutilmoqda, o‘qilmagan); bo‘sh bloklar dizayn kartasi, «Hozircha hech narsa» matni yo‘q', () => {
    ST.kut = { data: { jami: 3, oqilmagan: 1, qatorlar: [] }, isPending: false, isError: false };
    const bor = vi.fn();
    qur(<BugunOyna oxirgi={[]} qosh={null} obyektSoni={4} oqilmagan={7} onKutilmoqda={bor} />);
    expect(screen.getByTestId('holat-obyektlar-qiymat').textContent).toBe('4');
    expect(screen.getByTestId('holat-kutilmoqda-qiymat').textContent).toBe('3');
    expect(screen.getByTestId('holat-oqilmagan-qiymat').textContent).toBe('7');
    expect(screen.getByTestId('bugun-oxirgi-bosh')).toBeTruthy();
    expect(screen.getByTestId('bugun-kutilmoqda-bosh')).toBeTruthy();
    expect(screen.queryByText(/Hozircha hech narsa/)).toBeNull();
    fireEvent.click(screen.getByTestId('holat-kutilmoqda'));
    expect(bor).toHaveBeenCalled();
  });
});