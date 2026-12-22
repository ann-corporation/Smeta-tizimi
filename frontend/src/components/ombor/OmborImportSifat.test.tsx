import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { OmborImportSifat } from './OmborImportSifat';
import { balansTekshir, eskirishSignali, importReja, sifatHisobot } from '../../lib/ombor-import/tahlil';
import type { ImportQator } from '../../lib/ombor-import/turlar';

afterEach(cleanup);
const Q = (o: Partial<ImportQator>): ImportQator => ({ hujjat_raqam: 'D', qator_no: 1, sana: '2026-12-01', nomi: 'Qum', birligi: 'м3', miqdor: 1, narx: 1, obyekt: 'O', kontragent: 'Alfa Snab', stir: null, ...o });
const ctx = { mavjud_kalitlar: new Set<string>(), kontragentlar: [{ nomi: 'Alfa Snab', stir: '123456789' }], sinonimlar: [] };

describe('OmborImportSifat', () => {
  it('ulush, sabab va signalni ko\'rsatadi', () => {
    const reja = importReja([Q({ qator_no: 1, narx: null }), Q({ qator_no: 2, kontragent: null })], ctx);
    const balans = balansTekshir([{ nomi: 'Qum', birligi: 'м3', operatsiya: 'prixod', miqdor: 1 }], [{ nomi: 'Qum', birligi: 'м3', qoldiq: 5 }]);
    render(<OmborImportSifat reja={reja} sifat={sifatHisobot(reja)} balans={balans} signal={eskirishSignali('2026-11-18', [], '2026-12-22')} />);
    expect(screen.getByRole('status').textContent).toContain('ko‘p');
    expect(screen.getByText(/50\.0 %/, { selector: 'dd' })).toBeTruthy();
    expect(screen.getByText('Narxi yo‘q: 1')).toBeTruthy();
    expect(screen.getByText('Yetkazuvchisi yo‘q: 1')).toBeTruthy();
    expect(screen.getByText(/nomoslik bor/)).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('7 kundan eski');
  });
});
