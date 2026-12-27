import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { jurnalQatorlari, yoshTalab } from '../../lib/laboratoriya/yosh-talab';
import { sinovNavbati } from '../../lib/laboratoriya/kub-statistika';
import { NamunaJurnal } from './NamunaJurnal';
import { PaketHujjati, paketTafsilotdan } from './LabPaket';
import type { LabNamuna } from '../../api/t2-lab-namuna';

const namuna = (o: Partial<LabNamuna> = {}): LabNamuna => ({ id: 1, aloqa_id: null, obyekt_id: 5, obyekt_nom: 'Obyekt A', konstruksiya: 'Fm-1', klass: 'B25', quyish_sana: '2026-12-20',
  kub_soni: 3, izoh: null, sinov7_id: null, sinov7_natija: null, sinov28_id: null, sinov28_natija: null, ...o });

describe('yosh bo‘yicha talab', () => {
  const q = { marka_sinf: 'B25' };
  it('7 kunlik natija 28 kunlik talab bilan solishtirilmaydi', () => {
    expect(yoshTalab(q, '7', { B25: 22 })).toEqual({ erta: true, yosh: 7, mpa: '' });
  });
  it('faqat shu yosh uchun kiritilgan talab olinadi', () => {
    expect(yoshTalab(q, '7', { B25: 22, 'B25@7': 15 }).mpa).toBe('15');
    expect(yoshTalab(q, '8', { B25: 22, 'B25@7': 15 }).mpa).toBe('');
    expect(yoshTalab(q, '7', null).erta).toBe(true);
  });
  it('28 kun va yosh noma’lum — odatdagi tartib', () => {
    expect(yoshTalab(q, '28', { B25: 22 }).erta).toBe(false);
    expect(yoshTalab(q, '', { B25: 22 }).erta).toBe(false);
  });
});

describe('namunalar jurnali', () => {
  it('muddati o‘tgan, bugungi, kelgusi va bajarilganlar ko‘rinadi', () => {
    const r = jurnalQatorlari([namuna(), namuna({ id: 2, oraliq: { '7': { kublar: ['15', '16'] } } })], '2026-12-27');
    expect(r.map((x) => `${x.namuna.id}:${x.kun}:${x.holat}`)).toEqual(['1:7:bugun', '2:7:bajarildi', '1:28:kelgusi', '2:28:kelgusi']);
    expect(r[1].oraliq).toBe('15 / 16');
    expect(sinovNavbati([namuna({ oraliq: { '7': {} } })], '2026-12-27').map((x) => x.kun)).not.toContain(7);
  });
  it('filtr va hafta tasmasi', () => {
    render(<NamunaJurnal namunalar={[namuna(), namuna({ id: 2, konstruksiya: 'Ustun K-3' })]} bugun="2026-12-27" onProtokol={vi.fn()} />);
    expect(screen.getByTestId('hafta').textContent).toContain('2');
    fireEvent.change(screen.getByLabelText('Konstruksiya'), { target: { value: 'ustun' } });
    expect(screen.getByTestId('namuna-jurnal').textContent).not.toContain('Fm-1');
  });
});

describe('yuborilgan hujjat', () => {
  const d = { hujjatlar: [], sorov: { id: 1, sinov_turi: 'beton_kub', sinov_nom: 'Beton kub', standart: 'КАТАЛОГ-STANDARTI', maydonlar: [], konstruksiya: null, namuna: 'Ustun K-3', joy: null,
    natija: 'mos', natija_maydon: { talab_mpa: 22, yosh_kun: 28 }, obyekt_nom: 'Obyekt A', protokol_raqam: 'P-2', protokol_sana: '2026-12-27', xulosa: 'x' } };
  it('namuna belgisi saqlanadi, tizim standart yozmaydi', () => {
    const { container } = render(<PaketHujjati p={paketTafsilotdan(d as never, null)} />);
    expect(container.textContent).toContain('Ustun K-3');
    expect(container.textContent).not.toContain('КАТАЛОГ-STANDARTI');
  });
});
