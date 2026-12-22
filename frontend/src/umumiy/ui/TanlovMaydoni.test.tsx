import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { TanlovMaydoni } from './TanlovMaydoni';
import { oxirgiOl, oxirgiYoz } from '../../lib/hujjat-katalog/oxirgi';

const xotira = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 } as unknown as Storage; };

describe('TanlovMaydoni', () => {
  it('ochiladi, guruhlar va qidiruv, tanlov kodni qaytaradi va «oxirgi»ga yoziladi', () => {
    const st = xotira(); const onTanla = vi.fn();
    render(<TanlovMaydoni rejim="hujjat" qiymat={null} onTanla={onTanla} xotira="t1" yorliq="Hujjat turi" storage={st} />);
    fireEvent.click(screen.getByRole('button', { name: 'Hujjat turi' }));
    const panel = screen.getByTestId('tanlov-panel');
    expect(within(panel).getAllByRole('group').length).toBeGreaterThan(10);
    fireEvent.change(within(panel).getByRole('searchbox'), { target: { value: 'payvand' } });
    fireEvent.click(within(panel).getByRole('option', { name: /Payvandlash ishlari jurnali/ }));
    expect(onTanla).toHaveBeenCalledWith('jurnal_payvand');
    expect(oxirgiOl('t1', undefined, st).oxirgi[0]).toBe('jurnal_payvand');
  });
  it('44 px bosish maydoni va oxirgilar birinchi guruh', () => {
    const st = xotira(); oxirgiYoz('t2', 'f3', undefined, st);
    render(<TanlovMaydoni rejim="hujjat" qiymat="f3" onTanla={() => undefined} xotira="t2" yorliq="Hujjat turi" storage={st} />);
    const tugma = screen.getByRole('button', { name: 'Hujjat turi' });
    expect(tugma.className).toContain('min-h-[44px]');
    expect(tugma.textContent).toContain('Forma-3');
    fireEvent.click(tugma);
    expect(within(screen.getByTestId('tanlov-panel')).getAllByRole('group')[0].getAttribute('aria-label')).toBe('Oxirgi ishlatilganlar');
  });
  it('guruhlar bilan cheklash va material rejimi', () => {
    render(<TanlovMaydoni rejim="hujjat" guruhlar={['shartnoma']} qiymat={null} onTanla={() => undefined} xotira="t3" yorliq="Tur" storage={xotira()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tur' }));
    expect(within(screen.getByTestId('tanlov-panel')).getAllByRole('group')).toHaveLength(1);
    render(<TanlovMaydoni rejim="material" qiymat="agregat.qum" onTanla={() => undefined} xotira="t4" yorliq="Material" storage={xotira()} />);
    expect(screen.getByRole('button', { name: 'Material' }).textContent).toContain('Qum');
  });
  it('buzuq xotira tanlovni to‘xtatmaydi', () => {
    const buzuq = { getItem: () => '{xato', setItem: () => { throw new Error('kvota'); } } as unknown as Storage;
    expect(oxirgiOl('x', null, buzuq).oxirgi).toEqual([]);
    expect(() => oxirgiYoz('x', 'f2', null, buzuq)).not.toThrow();
  });
});
