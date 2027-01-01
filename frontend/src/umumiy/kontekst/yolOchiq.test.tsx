// @vitest-environment jsdom
/** Tugma qoidasi = sahifa qo'riqchisi: tugma chizilgan bo'lsa sahifa «Ruxsat yo'q» demaydi, chizilmagan bo'lsa sahifa haqiqatan yopiq. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const h = vi.hoisted(() => ({ permissions: [] as string[] }));
vi.mock('./KompaniyaKontekst', () => ({ useKompaniya: () => ({ superadmin: false, foydalanuvchi: { id: 1 }, yuklanmoqda: false, joriyId: 17, joriy: { id: 17, permissions: h.permissions } }) }));
vi.mock('./KompaniyaKerak', () => ({ KompaniyaKerak: () => <div>kutilmoqda</div> }));
vi.mock('../../api/t2-authz', () => ({ useAuthorize: () => ({ isLoading: false, isError: false, isSuccess: true, data: { allowed: true } }) }));
vi.mock('./chiqish', () => ({ tizimdanChiq: vi.fn() }));
import { ROLE_PERMISSIONS } from '../../lib/company-authorization/effective-authorization';
import { RuxsatGuard } from './RuxsatGuard';
import { yolOchiqmi } from './yolOchiq';

afterEach(cleanup);
const YOLLAR = ['/admin/holat/5', '/admin/obyektlar', '/admin/nakopitelniy', '/admin/mindmap', '/admin/fakt', '/admin/moliya', '/admin/f2', '/admin/tizim-xaritasi', '/admin/documents'];
const sahifaOchiq = (yol: string) => {
  render(<MemoryRouter initialEntries={[yol]}><Routes><Route path="/admin" element={<RuxsatGuard />}><Route path="*" element={<div>MAZMUN</div>} /></Route></Routes></MemoryRouter>);
  const ochiq = screen.queryByText('MAZMUN') != null; cleanup(); return ochiq;
};
describe('yolOchiqmi', () => {
  it.each(Object.keys(ROLE_PERMISSIONS) as (keyof typeof ROLE_PERMISSIONS)[])('%s: qo‘riqchi bilan bir xil javob', (rol) => {
    h.permissions = ROLE_PERMISSIONS[rol];
    for (const yol of YOLLAR) expect(yolOchiqmi(yol + '?obyekt=1', { permissions: h.permissions }), yol).toBe(sahifaOchiq(yol));
  });
  it('topilgan holatlar: yopiq sahifaga tugma yo‘q', () => {
    const ochiq = (rol: keyof typeof ROLE_PERMISSIONS, yol: string) => yolOchiqmi(yol, { permissions: ROLE_PERMISSIONS[rol] });
    expect(ochiq('ekspert', '/admin/nakopitelniy')).toBe(false); expect(ochiq('omborchi', '/admin/holat')).toBe(false); expect(ochiq('sifat', '/admin/holat')).toBe(false);
    for (const rol of ['sotuvchi', 'yurist', 'brigadir', 'usta'] as const) expect(ochiq(rol, '/admin/obyektlar'), rol).toBe(false);
    expect(ochiq('pto', '/admin/nakopitelniy')).toBe(true); expect(ochiq('pto', '/admin/obyektlar')).toBe(true);
  });
  it('superadmin va ruxsat ro‘yxati kelmagan javob: ochiq', () => { expect(yolOchiqmi('/admin/tizim-xaritasi', { superadmin: true, permissions: [] })).toBe(true); expect(yolOchiqmi('/admin/holat', {})).toBe(true); });
});
