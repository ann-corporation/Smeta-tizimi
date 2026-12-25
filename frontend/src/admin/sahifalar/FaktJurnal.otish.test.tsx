import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import type { T2Obyekt, T2Qator } from '../../api/supabase';
import { chetHolati } from '../../lib/ish-varaq/chetdan-otish';
import { maydongaOt } from '../../lib/ish-varaq/maydonga-ot';

// Sintetik ma'lumot.
vi.mock('../../api/t2-fakt', () => ({ sbFaktYoz: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
vi.mock('../../api/t2-bajarilmadi', async (orig) => ({ ...(await orig<typeof import('../../api/t2-bajarilmadi')>()), bajarilmadiRoyxatOl: vi.fn(async () => ({ ok: true, qatorlar: [] })) }));
vi.mock('../../lib/fakt-zamena-boglanish', () => ({ zamenaBoglanishOl: vi.fn(async () => ({ almashtiradi: new Map(), almashtirilgan: new Map() })) }));

import { FaktJurnal } from './FaktJurnal';
import { SanalYonaltirgich } from '../../qobiq/nativ/SanalYonaltirgich';

const q = (o: Partial<T2Qator> & { id: number; tur: string }): T2Qator => ({
  obyekt_id: 8, obyekt: null, kompaniya_id: 1, ota_id: null, daraja: 0, tartib: o.id, kod: null, nom: 'n', birlik: 'м3',
  hajm: null, narx: null, summa: null, kat: null, narx_usul: null, qoshimcha: false, zamena: false,
  d1: null, d2: null, d3: null, xom_qator: null, yangilandi: null, manba_id: null, versiya: 1, ...o,
} as T2Qator);
const rows = [
  q({ id: 1, tur: 'rz', kod: '1', nom: 'Bo‘lim A' }),
  q({ id: 2, tur: 'bl', ota_id: 1, daraja: 1, nom: 'Ish A', hajm: 100 }),
  q({ id: 3, tur: 'mat', ota_id: 2, daraja: 2, nom: 'Material A', hajm: 10, kat: 'МАТ', birlik: 'т' }),
];
const states = [{ qator_id: 2, smeta_hajm: 100, fakt_hajm: 40 }, { qator_id: 3, smeta_hajm: 10, fakt_hajm: 4 }];
const objects = [{ id: 8, nom: 'Obyekt S', kompaniya_id: 1 }] as unknown as T2Obyekt[];

function Joy() { const l = useLocation(); return <output data-testid="joy">{l.pathname + l.search}</output>; }
const zayavkaBos = () => {
  if (!screen.queryByTestId('satr-zayavka')) fireEvent.click(screen.getByTestId('ish-2').querySelector('button[aria-expanded]')!);
  fireEvent.click(screen.getByRole('button', { name: 'Zayavka: Material A' }));
};
const jurnal = <FaktJurnal kompaniyaId={1} obyektId={8} objects={objects} rows={rows} states={states} holatniYangila={vi.fn()} tuzilmaniYangila={vi.fn()} />;
afterEach(cleanup);

describe('Material qatoridan zayavka: qaysi qobiqda bo‘lsa, o‘sha yerda qoladi', () => {
  it('yangi qobiqda (/q/a/fakt) → /q/a/logistika, obyekt nomi bilan', () => {
    render(<MemoryRouter initialEntries={['/q/a/fakt?obyekt=8']}><SanalYonaltirgich>{jurnal}</SanalYonaltirgich><Joy /></MemoryRouter>);
    zayavkaBos();
    const [yol, qs] = screen.getByTestId('joy').textContent!.split('?');
    expect(yol).toBe('/q/a/logistika');
    expect(new URLSearchParams(qs).get('obyektNom')).toBe('Obyekt S');
  });
  it('/admin da o‘zgarishsiz: /admin/logistika', () => {
    render(<MemoryRouter initialEntries={['/admin/fakt?obyekt=8']}>{jurnal}<Joy /></MemoryRouter>);
    zayavkaBos();
    expect(screen.getByTestId('joy').textContent).toMatch(/^\/admin\/logistika\?yarat=1&obyekt=8&/);
  });
});

describe('Ichki quti chetida g‘ildirak sahifaga o‘tadi', () => {
  it('tepada, oxirida va aylanmaydigan qutida — auto; o‘rtada va o‘lchab bo‘lmasa — klass hukmi', () => {
    const o = { scrollHeight: 1000, clientHeight: 400 };
    expect(chetHolati({ ...o, scrollTop: 0 })).toBe('auto');
    expect(chetHolati({ ...o, scrollTop: 600 })).toBe('auto');
    expect(chetHolati({ ...o, scrollTop: 300 })).toBe('');
    expect(chetHolati({ scrollTop: 0, scrollHeight: 300, clientHeight: 400 })).toBe('auto');
    expect(chetHolati({ scrollTop: 0, scrollHeight: 0, clientHeight: 0 })).toBe('');
  });
});

describe('Yetishmayotgan maydonga fokus sahifani sakratmaydi', () => {
  const maydon = (top: number, bottom: number) => {
    const el = document.createElement('input');
    document.body.appendChild(el);
    el.getBoundingClientRect = () => ({ top, bottom } as DOMRect);
    el.scrollIntoView = vi.fn(); const focus = vi.spyOn(el, 'focus');
    maydongaOt(el);
    el.remove();
    return { surish: el.scrollIntoView as ReturnType<typeof vi.fn>, focus };
  };
  it('ekranda ko‘rinib turgan maydon: surilmaydi', () => {
    const m = maydon(100, 136);
    expect(m.surish).not.toHaveBeenCalled();
    expect(m.focus).toHaveBeenCalledWith({ preventScroll: true });
  });
  it('ekrandan tashqarida: eng kam suriladi', () => {
    expect(maydon(window.innerHeight + 50, window.innerHeight + 86).surish).toHaveBeenCalledWith({ block: 'nearest' });
  });
});
