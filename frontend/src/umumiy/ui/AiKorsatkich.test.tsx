// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('../../i18n/til', () => ({ t: (s: string, p?: Record<string, unknown>) => s.replace(/\{(\w+)\}/g, (_, k) => String(p?.[k] ?? '')) }));
import { AiKorsatkichTeginish, AiSon, korsatkichElementi } from './AiKorsatkich';

afterEach(() => { cleanup(); });
const eshit = () => { const f = vi.fn(); window.addEventListener('ai:ochish', f as EventListener); return { f, yop: () => window.removeEventListener('ai:ochish', f as EventListener) }; };
const detail = (f: ReturnType<typeof vi.fn>) => (f.mock.calls[0][0] as CustomEvent<{ savol: string; korsatkich: string }>).detail;

it('belgilangan raqam bosilsa «Bu son qayerdan?» chiqadi; bosilganda ai:ochish kalit bilan (2 bosish)', () => {
  const e = eshit();
  render(<div><AiSon kalit="f2_holat" nom="F2 holati"><b data-testid="son">12 ta</b></AiSon><AiKorsatkichTeginish kalitlar={['f2_holat']} /></div>);
  fireEvent.click(screen.getByTestId('son'));
  fireEvent.click(screen.getByTestId('ai-korsatkich-tugma'));
  expect(e.f).toHaveBeenCalledTimes(1);
  expect(detail(e.f)).toEqual({ savol: '«F2 holati» qayerdan olingan?', korsatkich: 'f2_holat' });
  expect(screen.queryByTestId('ai-korsatkich-tugma')).toBeNull();
  e.yop();
});

it('uzoq bosish (kontekst menyusi) ham ochadi; Escape yopadi', () => {
  render(<div><span data-ai-korsatkich="qarz" data-testid="son">5</span><AiKorsatkichTeginish kalitlar={['qarz']} /></div>);
  fireEvent.contextMenu(screen.getByTestId('son'));
  expect(screen.getByTestId('ai-korsatkich-tugma')).toBeTruthy();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByTestId('ai-korsatkich-tugma')).toBeNull();
});

it('klaviatura: fokusdagi raqamda Enter ochadi', () => {
  render(<div><AiSon kalit="aosr" nom="AOSR holati">3</AiSon><AiKorsatkichTeginish kalitlar={['aosr']} /></div>);
  const el = screen.getByRole('button', { name: 'AOSR holati: bu son qayerdan?' });
  el.focus();
  fireEvent.keyDown(document, { key: 'Enter' });
  expect(screen.getByTestId('ai-korsatkich-tugma')).toBeTruthy();
});

it('joriy sahifa kontekstida yo‘q kalit — tugma chiqmaydi (noma’lum manba taklif qilinmaydi)', () => {
  render(<div><span data-ai-korsatkich="boshqa" data-testid="son">7</span><AiKorsatkichTeginish kalitlar={['f2_holat']} /></div>);
  fireEvent.click(screen.getByTestId('son'));
  expect(screen.queryByTestId('ai-korsatkich-tugma')).toBeNull();
});

it('belgi ichidagi tugma o‘z ishini qiladi; yaroqsiz kalit e’tiborsiz', () => {
  render(<div data-ai-korsatkich="qarz"><button type="button" data-testid="ichki">ochish</button><span data-testid="son">1</span></div>);
  expect(korsatkichElementi(screen.getByTestId('ichki'))).toBeNull();
  expect(korsatkichElementi(screen.getByTestId('son'))?.getAttribute('data-ai-korsatkich')).toBe('qarz');
  cleanup();
  render(<span data-ai-korsatkich="Yomon Kalit!" data-testid="son">1</span>);
  expect(korsatkichElementi(screen.getByTestId('son'))).toBeNull();
});
