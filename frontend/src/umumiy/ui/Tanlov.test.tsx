import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { Tanlov } from './Tanlov';
import { oxirgiOl, oxirgiYoz } from '../../lib/tanlov/oxirgi';
import { BIRLIK_MANBA, KASB_MANBA, MATERIAL_MANBA, TEXNIKA_MANBA, hujjatManba } from '../../lib/tanlov/manba';
import { bandlarniQidir } from '../../lib/tanlov/royxat';

const xotira = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 } as unknown as Storage; };
const panel = () => screen.getByTestId('tanlov-panel');

describe('Tanlov (yagona)', () => {
  it('hujjat: guruhlar, qidiruv, tanlov kodni qaytaradi va «oxirgi»ga yoziladi', () => {
    const st = xotira(); const onTanla = vi.fn();
    render(<Tanlov manba={hujjatManba()} qiymat={null} onTanla={onTanla} xotira="t1" yorliq="Hujjat turi" storage={st} />);
    fireEvent.click(screen.getByRole('button', { name: 'Hujjat turi' }));
    expect(within(panel()).getAllByRole('group').length).toBeGreaterThan(10);
    fireEvent.change(within(panel()).getByRole('combobox'), { target: { value: 'payvand' } });
    fireEvent.click(within(panel()).getByRole('option', { name: /Payvandlash ishlari jurnali/ }));
    expect(onTanla).toHaveBeenCalledWith('jurnal_payvand', expect.objectContaining({ kod: 'jurnal_payvand' }));
    expect(oxirgiOl('t1', undefined, st).oxirgi[0]).toBe('jurnal_payvand');
  });

  it('44 px, oxirgilar birinchi guruh, eski kod nomga hal bo‘ladi', () => {
    const st = xotira(); oxirgiYoz('t2', 'f3', undefined, st);
    render(<Tanlov manba={hujjatManba()} qiymat="f3" onTanla={() => undefined} xotira="t2" yorliq="Hujjat turi" storage={st} />);
    const tugma = screen.getByRole('button', { name: 'Hujjat turi' });
    expect(tugma.className).toContain('min-h-[44px]');
    expect(tugma.textContent).toContain('Forma-3');
    fireEvent.click(tugma);
    expect(within(panel()).getAllByRole('group')[0].getAttribute('aria-label')).toBe('Oxirgi ishlatilganlar');
    expect(within(panel()).getAllByRole('option').every((o) => (o as HTMLElement).className.includes('min-h-[44px]'))).toBe(true);
  });

  it('guruhlar bilan cheklash va material rejimi', () => {
    render(<Tanlov manba={hujjatManba(['shartnoma'])} qiymat={null} onTanla={() => undefined} xotira="t3" yorliq="Tur" storage={xotira()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tur' }));
    expect(within(panel()).getAllByRole('group')).toHaveLength(1);
    render(<Tanlov manba={MATERIAL_MANBA} qiymat="agregat.qum" onTanla={() => undefined} xotira="t4" yorliq="Material" storage={xotira()} />);
    expect(screen.getByRole('button', { name: 'Material' }).textContent).toContain('Qum');
  });

  it('kasb: ruscha qidiruv, tanlangan kod nom bilan, eski erkin matn o‘zgarishsiz', () => {
    const onTanla = vi.fn();
    const { rerender } = render(<Tanlov manba={KASB_MANBA} qiymat="prorab" onTanla={onTanla} xotira="k1" yorliq="Kasb" boshqaRuxsat storage={xotira()} />);
    expect(screen.getByRole('button', { name: 'Kasb' }).textContent).toBe('Prorab (ish yurituvchi)');
    rerender(<Tanlov manba={KASB_MANBA} qiymat="Eski yozilgan lavozim" onTanla={onTanla} xotira="k1" yorliq="Kasb" boshqaRuxsat storage={xotira()} />);
    expect(screen.getByRole('button', { name: 'Kasb' }).textContent).toBe('Eski yozilgan lavozim');
    fireEvent.click(screen.getByRole('button', { name: 'Kasb' }));
    fireEvent.change(within(panel()).getByRole('combobox'), { target: { value: 'сварщик' } });
    fireEvent.click(within(panel()).getByRole('option', { name: /Argon payvandchisi/ }));
    expect(onTanla).toHaveBeenCalledWith('payvandchi_argon', expect.objectContaining({ kod: 'payvandchi_argon' }));
  });

  it('«Boshqa» erkin matn qaytaradi; boshqaRuxsat yo‘q bo‘lsa ko‘rinmaydi', () => {
    const onTanla = vi.fn();
    const { unmount } = render(<Tanlov manba={KASB_MANBA} qiymat="" onTanla={onTanla} xotira="k2" yorliq="Kasb" boshqaRuxsat storage={xotira()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Kasb' }));
    fireEvent.change(within(panel()).getByRole('combobox'), { target: { value: 'mening noyob kasbim' } });
    fireEvent.click(within(panel()).getByRole('option', { name: /Boshqa/ }));
    expect(onTanla).toHaveBeenCalledWith('mening noyob kasbim', null);
    unmount();
    render(<Tanlov manba={KASB_MANBA} qiymat="" onTanla={onTanla} xotira="k2" yorliq="Kasb" storage={xotira()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Kasb' }));
    fireEvent.change(within(panel()).getByRole('combobox'), { target: { value: 'mening noyob kasbim' } });
    expect(within(panel()).queryByRole('option', { name: /Boshqa/ })).toBeNull();
  });

  it('klaviatura: ↓ ↓ Enter tanlaydi, Esc yopadi', () => {
    const onTanla = vi.fn();
    render(<Tanlov manba={BIRLIK_MANBA} qiymat="" onTanla={onTanla} xotira="b1" yorliq="Birlik" storage={xotira()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Birlik' }));
    const kir = within(panel()).getByRole('combobox');
    const birinchi = within(panel()).getAllByRole('option')[1].textContent;
    fireEvent.keyDown(kir, { key: 'ArrowDown' });
    fireEvent.keyDown(kir, { key: 'Enter' });
    expect(onTanla).toHaveBeenCalledTimes(1);
    expect(birinchi).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Birlik' }));
    fireEvent.keyDown(within(panel()).getByRole('combobox'), { key: 'Escape' });
    expect(screen.queryByTestId('tanlov-panel')).toBeNull();
  });

  it('birlik: «Ko‘p ishlatiladigan» guruhi, eski kod va kirill belgi hal bo‘ladi', () => {
    render(<Tanlov manba={BIRLIK_MANBA} qiymat="м³" onTanla={() => undefined} xotira="b2" yorliq="Birlik" storage={xotira()} />);
    expect(screen.getByRole('button', { name: 'Birlik' }).textContent).toMatch(/m³/);
    fireEvent.click(screen.getByRole('button', { name: 'Birlik' }));
    expect(within(panel()).getAllByRole('group')[0].getAttribute('aria-label')).toBe('Ko‘p ishlatiladigan');
  });

  it('texnika: eski ERP nomi (Ekskavator) hal bo‘ladi; qidiruv lotin/kirill', () => {
    render(<Tanlov manba={TEXNIKA_MANBA} qiymat="Ekskavator" onTanla={() => undefined} xotira="x1" yorliq="Texnika" storage={xotira()} />);
    expect(screen.getByRole('button', { name: 'Texnika' }).textContent).toMatch(/kskavator/i);
    expect(bandlarniQidir(TEXNIKA_MANBA.royxat, 'самосвал').length).toBeGreaterThan(0);
    expect(bandlarniQidir(TEXNIKA_MANBA.royxat, 'samosval').length).toBeGreaterThan(0);
  });

  it('qidiruv: ʻ belgisiz yozilganda ham topadi; hech narsa topilmasa xabar', () => {
    expect(bandlarniQidir(KASB_MANBA.royxat, 'boshligi').some((b) => b.kod === 'obyekt_boshlighi')).toBe(true);
    render(<Tanlov manba={KASB_MANBA} qiymat="" onTanla={() => undefined} xotira="k3" yorliq="Kasb" storage={xotira()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Kasb' }));
    fireEvent.change(within(panel()).getByRole('combobox'), { target: { value: 'zzzzqqqq' } });
    expect(within(panel()).getByText('Hech narsa topilmadi')).toBeTruthy();
  });

  it('buzuq xotira tanlovni to‘xtatmaydi', () => {
    const buzuq = { getItem: () => '{xato', setItem: () => { throw new Error('kvota'); } } as unknown as Storage;
    expect(oxirgiOl('x', null, buzuq).oxirgi).toEqual([]);
    expect(() => oxirgiYoz('x', 'f2', null, buzuq)).not.toThrow();
  });
});
