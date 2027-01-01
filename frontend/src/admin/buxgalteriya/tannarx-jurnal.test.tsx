import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TannarxJurnal } from './TannarxJurnal';
import { OyYopish } from './OyYopish';
import { bandlarQosh, solishtirKorinish, solishtirTekshir, type OySolishtirXom } from '../../lib/buxgalteriya/oy-solishtir';
import { davrHisobla, type DavrTekshirXom } from '../../lib/bux-kuchli/davr-tekshir';
import { ogirNavbatTozala } from '../../lib/og-ir-rpc-navbat';

// Sintetik raqamlar: supabase/tests/oy-yopilishi-pglite.mjs dagi oy bilan bir xil.
const xom = (): OySolishtirXom => ({
  ok: true, oy: '2026-11-01', jurnal_bor: true,
  obyektlar: [
    { obyekt_id: 2, nom: 'Sinov obyekt', tannarx: 6053333.35, jurnal: 9890095.27, farq: 3836761.92, narxsiz_soni: 1, sabablar: [
      { kod: 'OYLIK', summa: 6238095.24, soni: 2, misol: [] }, { kod: 'NARYAD_OYLIKDA', summa: -1200000, soni: 1, misol: ['naryad №N-2026-0001'] },
      { kod: 'MATERIAL', summa: -951333.32, soni: null, misol: [] }, { kod: 'QOIDASIZ', summa: -250000, soni: 1, misol: ['sub_akt:2'] }] },
    { obyekt_id: 3, nom: 'Teng obyekt', tannarx: 100.1, jurnal: 100.1, farq: 0, narxsiz_soni: 0, sabablar: [] },
    { obyekt_id: 4, nom: 'Bo‘sh obyekt', tannarx: 0, jurnal: 0, farq: 0, narxsiz_soni: 0, sabablar: [] },
    { obyekt_id: null, nom: null, tannarx: 0, jurnal: 3000000, farq: 3000000, narxsiz_soni: 0, sabablar: [{ kod: 'OYLIK', summa: 3000000, soni: 1, misol: [] }] }],
  bandlar: [{ kod: 'OYLIK_OBYEKTSIZ', soni: 1, summa: 3000000, misol: ['Sinov omborchi'] }, { kod: 'NARYAD_OYLIKDA', soni: 1, summa: 1200000, misol: ['N-2026-0001'] },
    { kod: 'XARAJAT_QOIDASIZ', soni: 1, summa: 250000, misol: ['sub_akt:2'] }, { kod: 'MASHINA_YOZILMAGAN', soni: 0, summa: null, misol: [] }],
});
const davr = (): DavrTekshirXom => ({ ok: true, oy: '2026-11-01', holat: 'ochiq', jurnal_bor: true, bandlar: [{ kod: 'F2_F3SIZ', soni: 0 }] });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); ogirNavbatTozala(); });

describe('tannarx va jurnal', () => {
  it('jami va farq tiyinigacha, bo‘sh obyekt ko‘rsatilmaydi', () => {
    const n = solishtirKorinish(xom());
    expect(n.obyektlar.map((o) => o.nom)).toEqual(['Sinov obyekt', 'Teng obyekt', 'Obyekti ko‘rsatilmagan']);
    expect([n.tannarx, n.jurnal, n.farq, n.tengSoni]).toEqual([6053433.45, 12890195.37, 6836761.92, 1]);
    expect(n.obyektlar[0].sabablar.at(-1)?.misol).toEqual(['subpudrat akti № 2']);
  });
  it('shakli boshqa javob rad etiladi', () => {
    expect(solishtirTekshir(xom())).not.toBeNull();
    expect(solishtirTekshir({ ...xom(), obyektlar: [{ ...xom().obyektlar[0], jurnal: null }] })).toBeNull();
    expect(solishtirTekshir({ ...xom(), bandlar: undefined })).toBeNull();
    expect(solishtirTekshir(null)).toBeNull();
  });
  it('ekranda har farqning sababi va hujjati bor', () => {
    render(<MemoryRouter><TannarxJurnal x={xom()} oy="2026-11" /></MemoryRouter>);
    expect(screen.getByTestId('solishtir-xulosa').textContent).toContain('2 ta obyektda');
    const o = within(screen.getByTestId('solishtir-2'));
    expect(o.getByTestId('sabab-QOIDASIZ').textContent).toContain('subpudrat akti № 2');
    expect(o.getByRole('link').getAttribute('href')).toBe('/admin/moliya?tab=tannarx&savol=turdi&obyekt=2');
    expect(screen.getByTestId('solishtir-3').textContent).toContain('teng');
    expect(within(screen.getByTestId('solishtir-yoq')).queryByRole('link')).toBeNull();
    expect(document.body.textContent).not.toMatch(/NaN|undefined|sub_akt/);
  });
  it('hamma obyekt teng bo‘lsa ochiq aytiladi; yozuvsiz oy ham', () => {
    const { rerender } = render(<MemoryRouter><TannarxJurnal x={{ ...xom(), obyektlar: [xom().obyektlar[1]] }} oy="2026-11" /></MemoryRouter>);
    expect(screen.getByTestId('solishtir-xulosa').textContent).toContain('tiyinigacha teng');
    rerender(<MemoryRouter><TannarxJurnal x={{ ...xom(), obyektlar: [] }} oy="2026-11" /></MemoryRouter>);
    expect(screen.getByTestId('tannarx-jurnal').textContent).toContain('xarajat yozuvi yo‘q');
  });
});

describe('oy tekshiruvi bandlari', () => {
  it('pul yo‘qoladigan joy to‘siq, qarori kutilayotgani ma’lumot; summasi va hujjati bor', () => {
    const n = davrHisobla(bandlarQosh(davr(), xom()));
    expect(n.qoldi.map((b) => [b.kod, b.soni, b.summa])).toEqual([['NARYAD_OYLIKDA', 1, 1200000], ['XARAJAT_QOIDASIZ', 1, 250000]]);
    expect(n.malumot.map((b) => b.kod)).toEqual(['OYLIK_OBYEKTSIZ']);
    expect(n.qoldi[1].misol).toEqual(['subpudrat akti № 2']);
    for (const b of [...n.qoldi, ...n.malumot]) { expect(b.nom).not.toBe(b.kod); expect(b.amal).not.toBe(''); expect(b.yol).toMatch(/^\/admin\//); }
  });
  it('solishtiruv o‘qilmasa oy «tayyor» demaydi', () => {
    const n = davrHisobla(bandlarQosh(davr(), null));
    expect(n.nomalum.map((b) => b.kod)).toEqual(['SOLISHTIRUV']); expect(n.bosh).toContain('tekshirib bo‘lmadi');
  });
});

describe('oyni yopish ustasi', () => {
  const chiz = async (sb: () => Response) => {
    vi.stubGlobal('fetch', vi.fn(async (u: string, i?: RequestInit) => {
      if (String(u).includes('/api/kesh')) return Response.json({ ok: true, natija: davr() });
      const soro = (JSON.parse(String(i?.body ?? '{}')) as { soro?: string }).soro;
      return soro === 'bux_oy_solishtir_v1' ? sb() : Response.json({ ok: false, error: 'yo‘q' });
    }));
    render(<MemoryRouter><OyYopish kid={1} davrlar={[]} versiya={1} yozadi tayyor={0} band={false} onYozish={() => {}} /></MemoryRouter>);
    return screen.findByTestId('qadam-hujjat');
  };
  it('solishtiruv paneli va yangi bandlar hujjat qadamida', async () => {
    const q = await chiz(() => Response.json({ ok: true, natija: xom() }));
    expect(q.textContent).toContain('Naryad puli oylikka ham'); expect(screen.getByTestId('tannarx-jurnal')).toBeTruthy();
  });
  it('migratsiya qo‘llanmagan serverda eski ko‘rinish o‘zgarmaydi', async () => {
    const q = await chiz(() => Response.json({ ok: false, code: 'FUNKSIYA_YOQ' }));
    expect(q.getAttribute('data-holat')).toBe('toza'); expect(screen.queryByTestId('tannarx-jurnal')).toBeNull();
  });
  it('solishtiruv xato bersa hujjat qadami «toza» bo‘lmaydi', async () => {
    const q = await chiz(() => Response.json({ ok: false, error: 'x' }));
    expect(q.getAttribute('data-holat')).toBe('nomalum');
  });
});
