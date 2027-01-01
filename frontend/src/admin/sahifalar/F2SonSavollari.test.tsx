import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { F2SonSavollari } from './F2SonSavollari';

afterEach(cleanup);

it('har katakka javob berilmaguncha qabul qilinmaydi; son hujjatdagi yozuvi bilan ko‘rinadi va hech biri oldindan tanlanmaydi', () => {
  const onJavob = vi.fn();
  render(<F2SonSavollari band={false} onJavob={onJavob} kataklar={[
    { kalit: 'Akt!12:5', nom: '1-ish «Beton»', matn: '120 / 150', sonlar: [120, 150] }, { kalit: 'Akt!13:6', nom: '1.1 «Qum»', matn: '45 м2', sonlar: [45, 2] },
    { kalit: 'Akt!14:6', nom: '1.2 «Suv»', matn: 'n/a 1', sonlar: [1] },
  ]} />);
  expect(screen.getByText('«120 / 150»')).toBeTruthy();
  expect(screen.getAllByRole('button').some((b) => b.getAttribute('aria-pressed') === 'true')).toBe(false);
  const qabul = () => screen.getByRole('button', { name: /javob kerak|qabul qilish/ }) as HTMLButtonElement;
  expect(qabul().disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: '1-ish «Beton»: 150' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Boshqa son: 1.1 «Qum»' }), { target: { value: '45 / 2' } });
  expect(qabul().textContent).toContain('2');
  fireEvent.change(screen.getByRole('textbox', { name: 'Boshqa son: 1.1 «Qum»' }), { target: { value: '1 245,5' } });
  fireEvent.click(screen.getByRole('button', { name: 'Son yo‘q: 1.2 «Suv»' }));
  fireEvent.click(qabul());
  expect(onJavob).toHaveBeenCalledWith({ 'Akt!12:5': 150, 'Akt!13:6': 1245.5, 'Akt!14:6': null });
});
