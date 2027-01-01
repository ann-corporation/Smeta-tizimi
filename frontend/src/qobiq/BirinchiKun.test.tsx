/** Taklif qilingan odamning birinchi kuni: har lavozimda birinchi tugma haqiqatan ochiq sahifaga olib boradi, obyekt yo'q bo'lsa boshi berk emas. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ROLE_PERMISSIONS } from '../lib/company-authorization/effective-authorization';
import { TAKLIF_ROLLARI } from '../api/t2-ish-joyi';

const S = vi.hoisted(() => ({ rol: 'pto', direktor: false, superadmin: false }));
vi.mock('../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ globalRejim: false, superadmin: S.superadmin, foydalanuvchi: { id: 1 }, joriy: { id: 5, nom: 'Sinov qurilish', rol: S.rol, is_director: S.direktor } }) }));
import { BirinchiKun, birinchiIsh, useBirinchiKun } from './BirinchiKun';
import { obyektOchaOladi, qoshishBandlari, sahifaKalitKorinadi } from './reestr';
import { BIRINCHI_ISHLAR } from '../lib/taklif/birinchi-ish';
import { yangiAzoBelgila } from '../lib/taklif/yangi-azo';

const nk = (rol: string) => ({ superadmin: false, rol, permissions: (ROLE_PERMISSIONS as Record<string, readonly string[]>)[rol] });
const och = (rol: string, obyektBor: boolean, onYop = () => undefined) => { S.rol = rol; render(<MemoryRouter><BirinchiKun nk={nk(rol)} obyektBor={obyektBor} onYop={onYop} /></MemoryRouter>); return screen.queryByTestId('birinchi-kun-ish'); };
beforeEach(() => { localStorage.clear(); S.direktor = false; S.superadmin = false; });
afterEach(cleanup);

describe('birinchi ish', () => {
  it('taklif qilinadigan HAR lavozimda ochiq sahifa bor', () => {
    for (const r of TAKLIF_ROLLARI) expect(birinchiIsh(nk(r)), r).not.toBeNull();
  });
  it('ro‘yxatdagi lavozimning o‘z sahifasi unga ochiq (zaxiraga tushmaydi)', () => {
    const yopiq = Object.entries(BIRINCHI_ISHLAR).filter(([r, b]) => r !== 'smetachi' && !sahifaKalitKorinadi(b.ish.sahifa, nk(r))).map(([r]) => r);
    expect(yopiq).toEqual([]);
  });
  it.each([['prorab', '/q/a/fakt'], ['pto', '/q/a/f2-tayyorlash'], ['bugalter', '/q/a/moliya'], ['buyurtmachi', '/q/a/obyektlar'], ['inspektor', '/q/a/nazorat'], ['pudratchi', '/q/a/obyektlar'], ['omborchi', '?b=sklad']])('%s → %s', (rol, yol) => {
    expect(och(rol, true)?.getAttribute('href')).toContain(yol);
  });
});

describe('obyekt hali yo‘q', () => {
  it('ocha oladigan (PTO) — obyekt ochish; ocha olmaydigan (buyurtmachi, usta) — rahbarga yozish va izoh', () => {
    expect(och('pto', false)?.getAttribute('href')).toBe('/q/a/obyektlar?yangi=1'); cleanup();
    for (const r of ['buyurtmachi', 'usta', 'inspektor']) { expect(och(r, false)?.getAttribute('href')).toBe('/q/bosh?yangi=1'); expect(screen.getByTestId('birinchi-kun-obyekt').textContent).toContain('rahbaringiz'); cleanup(); }
  });
  it('obyektsiz ham ishlaydigan lavozim (buxgalter, omborchi) to‘xtatilmaydi', () => { expect(och('bugalter', false)?.getAttribute('href')).toContain('/q/a/moliya'); expect(screen.queryByTestId('birinchi-kun-obyekt')).toBeNull(); });
});

describe('«Yangi obyekt» faqat ocha oladiganlarga', () => {
  it('server bilan bir xil: object.write', () => {
    for (const r of ['pto', 'prorab', 'boss']) { expect(obyektOchaOladi(nk(r)), r).toBe(true); expect(qoshishBandlari(nk(r)).map((b) => b.kod), r).toContain('obyekt'); }
    for (const r of ['bugalter', 'buyurtmachi', 'pudratchi', 'kuzatuvchi', 'rahbar', 'omborchi', 'usta', 'inspektor']) expect(qoshishBandlari(nk(r)).map((b) => b.kod), r).toEqual(['chat']);
  });
});

describe('karta qachon', () => {
  function Hol() { const h = useBirinchiKun(); return <button type="button" onClick={h.yop}>{String(h.kerak)}</button>; }
  const hol = () => { render(<Hol />); return screen.getByRole('button'); };
  it('faqat taklif bilan yaqinda qo‘shilgan, direktor bo‘lmagan odamga; yopilsa qaytmaydi', () => {
    expect(hol().textContent).toBe('false'); cleanup(); yangiAzoBelgila(1, 5);
    S.direktor = true; expect(hol().textContent).toBe('false'); cleanup(); S.direktor = false; S.superadmin = true; expect(hol().textContent).toBe('false'); cleanup(); S.superadmin = false;
    const b = hol(); expect(b.textContent).toBe('true'); fireEvent.click(b); expect(b.textContent).toBe('false'); cleanup(); expect(hol().textContent).toBe('false');
  });
});
