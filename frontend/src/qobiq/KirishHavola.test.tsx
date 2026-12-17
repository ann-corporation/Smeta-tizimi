import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

const KOMP = vi.hoisted(() => ({ v: { superadmin: false, foydalanuvchi: { id: 9 } } }));
vi.mock('../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => KOMP.v }));
import { QobiqKirishHavola } from './KirishHavola';
import { qobiqTanlandimi, qobiqTanlovQoy } from './reestr';

const Joy = () => <span data-testid="joy">{useLocation().pathname}</span>;
const qur = () => render(
  <MemoryRouter initialEntries={['/admin/pult']}>
    <Routes><Route path="*" element={<><QobiqKirishHavola /><Joy /></>} /></Routes>
  </MemoryRouter>,
);
afterEach(() => { cleanup(); localStorage.clear(); });

describe('«Yangi ko‘rinish» tugmasi va tanlov (17.12: /q hammaga ochiq, sukut)', () => {
  it('tanlov yo‘q — yangi ko‘rinish sukut; faqat «Eski» ni tanlagan foydalanuvchi uchun emas', () => {
    expect(qobiqTanlandimi(9)).toBe(true);
    qobiqTanlovQoy(9, false);
    expect(qobiqTanlandimi(9)).toBe(false);
    expect(qobiqTanlandimi(10)).toBe(true); // boshqa foydalanuvchi — o‘zining tanlovi
    qobiqTanlovQoy(9, true);
    expect(qobiqTanlandimi(9)).toBe(true);
  });

  it('oddiy (superadmin bo‘lmagan) foydalanuvchi ham tugmani ko‘radi va /q ga o‘tadi, tanlov saqlanadi', () => {
    KOMP.v = { superadmin: false, foydalanuvchi: { id: 9 } };
    qobiqTanlovQoy(9, false);
    qur();
    fireEvent.click(screen.getByTestId('qobiq-kirish'));
    expect(screen.getByTestId('joy').textContent).toBe('/q');
    expect(qobiqTanlandimi(9)).toBe(true);
  });

  it('chuqur havola (/admin/x) tugma bilan o‘zi yo‘naltirilmaydi', () => {
    KOMP.v = { superadmin: false, foydalanuvchi: { id: 9 } };
    qur();
    expect(screen.getByTestId('joy').textContent).toBe('/admin/pult');
  });
});
