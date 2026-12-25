import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { T2Qator } from '../../api/supabase';

// Sintetik ma'lumot.
vi.mock('../../api/t2-fakt', () => ({ sbFaktYoz: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
vi.mock('../../api/t2-bajarilmadi', async (orig) => ({ ...(await orig<typeof import('../../api/t2-bajarilmadi')>()), bajarilmadiRoyxatOl: vi.fn(async () => ({ ok: true, qatorlar: [] })) }));
vi.mock('../../lib/fakt-zamena-boglanish', () => ({ zamenaBoglanishOl: vi.fn(async () => ({ almashtiradi: new Map(), almashtirilgan: new Map() })) }));

import { FaktJurnal } from './FaktJurnal';
import { chalaTanlov, joriyHolat, panelFaolQil, panelFaolsizQil } from '../../lib/fakt-manba/joriy';
import { SaqlashManbasi } from './fakt-manba/SaqlashManbasi';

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

afterEach(() => { cleanup(); panelFaolsizQil(8); window.history.pushState({}, '', '/'); });

describe('Fakt: joylashuv va material qatoridan zayavka', () => {
  it('sarlavha balandligi mazmunga qarab o‘sadi; daraxt va jadval alohida aylanadi', () => {
    render(<FaktJurnal kompaniyaId={1} obyektId={8} rows={rows} states={states} holatniYangila={vi.fn()} tuzilmaniYangila={vi.fn()} />);
    const sarlavha = screen.getByTestId('fakt-sarlavha');
    expect(sarlavha.className).toContain('min-h-16');
    expect(sarlavha.className.split(' ')).not.toContain('h-16');
    for (const id of ['fakt-jadval', 'fakt-bolim-daraxti']) {
      expect(screen.getByTestId(id).className).toContain('overflow-auto');
      // Quti g‘ildirakni ushlab qolmaydi: chetiga yetganda sahifa suriladi (pastdan tepaga qaytish mumkin).
      const quti = screen.getByTestId(id);
      expect(quti.className).not.toMatch(/overscroll-(y-)?(contain|none)/);
      expect(quti.style.overscrollBehaviorY).not.toMatch(/contain|none/);
      expect(fireEvent.wheel(quti, { deltaY: -300 })).toBe(true); // hodisa bekor qilinmagan
    }
  });
  it('material qatorida zayavka tugmasi: nom, birlik va qoldiq URL orqali tayyor boradi', () => {
    render(<FaktJurnal kompaniyaId={1} obyektId={8} rows={rows} states={states} holatniYangila={vi.fn()} tuzilmaniYangila={vi.fn()} />);
    const ochish = screen.queryByRole('button', { name: /Material A.*(resurs|ochish)/i });
    if (ochish) fireEvent.click(ochish);
    if (!screen.queryByTestId('satr-zayavka')) fireEvent.click(screen.getByTestId('ish-2').querySelector('button[aria-expanded]')!);
    fireEvent.click(screen.getByRole('button', { name: 'Zayavka: Material A' }));
    expect(window.location.pathname).toBe('/admin/logistika');
    expect(Object.fromEntries(new URLSearchParams(window.location.search))).toEqual({ yarat: '1', obyekt: '8', material: 'Material A', birlik: 'т', miqdor: '6' });
  });
});

describe('Saqlash paneli: aynan yetishmayotgan maydon aytiladi', () => {
  it('manba tanlanmagan → manba; «Kelishilgan», kim bo‘sh → «Kim bilan kelishilgan», o‘sha maydon belgilanadi', () => {
    panelFaolQil(8, 1);
    render(<SaqlashManbasi obyektId={8} />);
    expect(screen.getByRole('status').textContent).toMatch(/fakt manbasini tanlang/);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'kelishilgan' } });
    expect(screen.getByRole('status').textContent).toMatch(/Kim bilan kelishilgan/);
    expect(document.querySelector('[data-manba-kerak]')?.tagName).toBe('INPUT');
    expect(chalaTanlov(8)?.manba).toBe('kelishilgan');
    fireEvent.change(document.querySelector('[data-manba-kerak]')!, { target: { value: 'Sinov odam' } });
    expect(joriyHolat(8).holat).toBe('bor');
    expect(screen.queryByRole('status')).toBeNull();
  });
  it('xabarlar saqlash paneli ustiga tushmaydi (CSS qoidasi)', () => {
    const css = readFileSync(resolve(__dirname, '../../dizayn/firuza.css'), 'utf8');
    expect(css).toMatch(/body:has\(\[data-testid='saqlash-paneli'\]\) \[data-toast-joy\] \{ top: 64px; bottom: auto; \}/);
  });
});
