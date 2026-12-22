import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DavlatNazoratKartaKorinish } from './DavlatNazoratKarta';
import { DavlatPasportKorinish } from './DavlatObyektPasport';
import type { DavlatPasport } from '../../api/t2-davlat-nazorat';
import type { PredEslatma } from '../../lib/nazorat/davlat-nazorat';

afterEach(cleanup);
const e = (p: Partial<PredEslatma> & { id: number }): PredEslatma => ({ sarlavha: `Pred ${p.id}`, muhimlik: 'oddiy', muddat: null, holat: 'ochiq', raund: 1, yaratildi: '2026-12-01T00:00:00Z', ...p });
const ich = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('Davlat nazorati kartasi (pudratchi)', () => {
  it('ulanmagan: tushuntirish va havola', () => {
    ich(<DavlatNazoratKartaKorinish malumot={{ ulangan: false, predpisaniyalar: [] }} bugun="2026-12-22" />);
    expect(screen.getByTestId('davlat-ulanmagan')).toBeTruthy();
  });
  it('muddat, kechikish va yopish qadamlari ko‘rinadi, javob havolasi murojaat sahifasiga', () => {
    ich(<DavlatNazoratKartaKorinish bugun="2026-12-22" malumot={{ ulangan: true, predpisaniyalar: [e({ id: 7, muddat: '2026-12-10' }), e({ id: 8, holat: 'bajarildi', muddat: '2027-01-05' })] }} />);
    expect(screen.getByTestId('davlat-ochiq').textContent).toContain('2');
    expect(screen.getByTestId('davlat-kechikkan').textContent).toContain('1');
    const p7 = screen.getByTestId('davlat-pred-7');
    expect(p7.textContent).toContain('12 kun kechikkan');
    expect(p7.textContent).toContain('2026-12-10');
    expect(p7.textContent).toContain('→');
    expect(p7.querySelector('a')?.getAttribute('href')).toBe('/admin/murojaatlar?id=7');
    expect(screen.getByTestId('davlat-pred-8').textContent).toContain('✓');
  });
  it('pul yo‘q', () => {
    const { container } = ich(<DavlatNazoratKartaKorinish bugun="2026-12-22" malumot={{ ulangan: true, predpisaniyalar: [e({ id: 1 })] }} />);
    expect(container.textContent).not.toMatch(/so‘m|UZS|summa|narx/i);
  });
});

describe('Inspektor pasporti', () => {
  const p: DavlatPasport = {
    obyekt: { aloqa_id: 3, qarshi_kompaniya_id: 9, qarshi_nom: 'Pudratchi MChJ', qarshi_rol: 'pudratchi', obyekt_id: 5, obyekt_nom: 'Maktab', kutayotgan_taqdim: 0 },
    hujjat: { aosr: { soni: 2, qabul: 1, kutmoqda: 1 }, lab: { soni: 1, mos: 0, mos_emas: 1, nomalum: 0 }, yetishmaydi: [{ kalit: 'lab_nomos', soni: 1 }], jurnallar: 'ochilmagan' },
    lab: [{ id: 1, sinov_turi: 'beton', sinov_nom: 'Beton', natija: 'mos_emas', protokol_raqam: '12', protokol_sana: '2026-12-01', xulosa: null, obyekt_id: 5, obyekt_nom: 'Maktab', konstruksiya: null, qayta_sinov: false }],
    predpisaniyalar: [e({ id: 20, holat: 'bajarildi', muddat: '2026-12-15' })], tashriflar: [], xatolar: {},
  };
  it('pasport, hujjat to‘plami, qabul/rad havolasi va predpisaniya berish', () => {
    const { container } = ich(<DavlatPasportKorinish p={p} aloqaId={3} obyektId={5} bugun="2026-12-22" />);
    expect(screen.getByTestId('pasport-aosr').textContent).toContain('1 / 2');
    expect(screen.getByTestId('pasport-yetishmaydi').textContent).toContain('1');
    expect(screen.getByTestId('pasport-lab').textContent).toContain('№ 12');
    const hrefs = Array.from(container.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('/admin/murojaatlar?yangi=predpisaniya&aloqa=3&obyekt=5');
    expect(hrefs).toContain('/admin/murojaatlar?id=20&yonalish=mendan');
    expect(screen.getByTestId('pasport-pred-20').textContent).toContain('7 kun kechikkan');
  });
  it('inspektor ekranida pul belgilari yo‘q', () => {
    const { container } = ich(<DavlatPasportKorinish p={p} aloqaId={3} obyektId={5} bugun="2026-12-22" />);
    expect(container.textContent).not.toMatch(/so‘m|UZS|summa|narx|smeta|ustama|QQS/i);
  });
  it('bo‘lim xatosi ko‘rinadi, qolganlari yashamoqda', () => {
    ich(<DavlatPasportKorinish p={{ ...p, hujjat: null, xatolar: { aosr: 'Ruxsat yo‘q' } }} aloqaId={3} obyektId={5} bugun="2026-12-22" />);
    expect(screen.getByRole('alert').textContent).toContain('Ruxsat yo‘q');
    expect(screen.getByTestId('pasport-lab')).toBeTruthy();
  });
});
