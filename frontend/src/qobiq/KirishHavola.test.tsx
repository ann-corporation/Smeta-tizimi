import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

const KOMP = vi.hoisted(() => ({ v: { superadmin: false, foydalanuvchi: { id: 9 } } }));
vi.mock('../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => KOMP.v }));
import { QobiqKirishHavola } from './KirishHavola';
import { qobiqTanlovQoy } from './reestr';

const Joy = () => <span data-testid="joy">{useLocation().pathname}</span>;
const qur = () => render(
  <MemoryRouter initialEntries={['/admin']}>
    <Routes><Route path="*" element={<><QobiqKirishHavola /><Joy /></>} /></Routes>
  </MemoryRouter>,
);
afterEach(() => { cleanup(); localStorage.clear(); });

describe('«Yangi ko‘rinish (sinov)» tugmasi: qabul sinovigacha faqat platforma superadmini uchun', () => {
  it('oddiy foydalanuvchi tugmani ko‘rmaydi', () => {
    KOMP.v = { superadmin: false, foydalanuvchi: { id: 9 } };
    qur();
    expect(screen.queryByTestId('qobiq-kirish')).toBeNull();
  });

  it('oddiy foydalanuvchi oldin tanlagan bo‘lsa ham /q ga yo‘naltirilmaydi', () => {
    KOMP.v = { superadmin: false, foydalanuvchi: { id: 9 } };
    qobiqTanlovQoy(9, true);
    qur();
    expect(screen.getByTestId('joy').textContent).toBe('/admin');
  });

  it('superadmin tugmani ko‘radi; oldingi tanlovi bo‘lsa /q ga o‘tadi', () => {
    KOMP.v = { superadmin: true, foydalanuvchi: { id: 9 } };
    qur();
    expect(screen.getByTestId('qobiq-kirish')).toBeTruthy();
    cleanup();
    qobiqTanlovQoy(9, true);
    qur();
    expect(screen.getByTestId('joy').textContent).toBe('/q');
  });
});
