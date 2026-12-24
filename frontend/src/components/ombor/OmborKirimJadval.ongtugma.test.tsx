// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { royxat } = vi.hoisted(() => ({ royxat: vi.fn() }));
vi.mock('../../api/t2-sklad-kirim', () => ({ sbSkladKirimRoyxat: royxat, sbSkladKirimStorno: vi.fn() }));
vi.mock('./OmborKirimSifatBolim', () => ({ OmborKirimSifatBolim: () => null }));
import { OmborKirimJadval } from './OmborKirimJadval';

afterEach(cleanup);

const qator = () => ({ id: 1, sana: '2026-01-02', nomi: 'Sinov sement', birligi: 't', obyomi: 5, postavshik: 'Sinov yetkazuvchi',
  turi: null, manba_turi: null, manba_fayl_id: null, manba_varaq: null, manba_qator: null, storno: false, yaratildi: new Date().toISOString() });

async function och(yozishMumkin: boolean) {
  royxat.mockResolvedValue({ ok: true, jami: 1, qatorlar: [qator()], jami_materiallar: [] });
  render(<OmborKirimJadval kompaniyaId={1} skladId={2} yozishMumkin={yozishMumkin} yangilash={0} />);
  fireEvent.contextMenu(await screen.findByRole('cell', { name: 'Sinov sement' }));
  return screen.getAllByRole('menuitem').map((e) => e.textContent);
}

describe('Ombor kirimi — o‘ng tugma', () => {
  it('yozish huquqi bilan: nusxalash va oxirida Storno, tugmadagi tasdiq oynasini ochadi', async () => {
    expect(await och(true)).toEqual(['Nomni nusxalash', 'Yetkazuvchini nusxalash', 'Storno']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Storno' }));
    expect(screen.getByRole('button', { name: 'Storno qilish' })).toBeTruthy();
  });
  it('huquqsiz foydalanuvchiga Storno ko‘rinmaydi', async () => {
    expect(await och(false)).toEqual(['Nomni nusxalash', 'Yetkazuvchini nusxalash']);
  });
});
