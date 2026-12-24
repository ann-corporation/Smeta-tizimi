// @vitest-environment jsdom
/** Boshqa sahifadagi «Bepul boshlash» (/#entry-account) sahifa chizilgach shaklga olib borishi kerak. */
import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PublicEntry } from './PublicEntry';

afterEach(() => { cleanup(); vi.useRealTimers(); window.location.hash = ''; });

describe('PublicEntry: langar bilan kelish', () => {
  it.each([['#entry-account', 'signup'], ['#kirish', 'login']])('%s — shakl rejimi tanlanadi va fokus oladi', (hash, mode) => {
    vi.useFakeTimers();
    window.location.hash = hash;
    const tanla = vi.fn();
    render(<MemoryRouter><PublicEntry onChooseAuth={tanla}><p>shakl</p></PublicEntry></MemoryRouter>);
    vi.advanceTimersByTime(100);
    expect(tanla).toHaveBeenCalledWith(mode);
    expect(document.activeElement?.id).toBe('entry-account');
  });
  it('langarsiz hech narsa tanlanmaydi', () => {
    const tanla = vi.fn();
    render(<MemoryRouter><PublicEntry onChooseAuth={tanla}><p>shakl</p></PublicEntry></MemoryRouter>);
    expect(tanla).not.toHaveBeenCalled();
  });
});
