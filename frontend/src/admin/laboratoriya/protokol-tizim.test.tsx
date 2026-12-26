// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { engKichikPast, tizimProtokoliMumkin } from '../../lib/laboratoriya/kub-statistika';
import { protokolSatrlari, protokolFayli } from '../../lib/laboratoriya/protokol-fayl';
import { HukmBlok } from './TalabYordam';
import type { PaketMalumot } from './LabPaket';

const P: PaketMalumot = { qoralama: false, raqam: 'P-1', sana: '2026-12-20', sinov: 'Beton', obyekt: 'Obyekt A', pudratchi: null, laboratoriya: 'Lab', konstruksiya: 'Fm-1', aosr: null,
  maydon: { talab_mpa: '25', olchangan_mpa: 26 }, kublar: ['24', '27', '27'], standart: null, natija: 'mos', xulosa: null };

describe('tizim yaratgan protokol', () => {
  it('faqat kub natijasi va hisoblangan xulosa bilan fayl ixtiyoriy', () => {
    expect(tizimProtokoliMumkin(['26', '', ''], 'mos')).toBe(true);
    expect(tizimProtokoliMumkin(['', '', ''], 'mos')).toBe(false);
    expect(tizimProtokoliMumkin(['26'], 'nomalum')).toBe(false);
  });
  it('matnda kublar, eng kichik va noma’lum qiymat «—»', () => {
    const s = protokolSatrlari(P).join('\n');
    expect(s).toContain('Kub 1: 24 MPa');
    expect(s).toContain('Eng kichik: 24 MPa');
    expect(s).toContain('Xulosa: —');
  });
  it('canvas yo‘q muhitda null qaytaradi', async () => { expect(await protokolFayli(P)).toBeNull(); });
  it('eng kichik talabdan past bo‘lsa ogohlantirish, xulosa o‘zgarmaydi', () => {
    expect(engKichikPast(24, '25')).toBe(true);
    expect(engKichikPast(24, undefined)).toBe(false);
    render(<HukmBlok kublar={['24', '27', '27']} talab="25" maslahat={{ natija: 'mos', sabab: '26 >= 25' }} natija="mos" standart={null} />);
    expect(screen.getByTestId('hukm-min').className).toContain('text-warn');
    expect(screen.getByTestId('hukm-qator').textContent).toContain('Mos');
  });
});
