import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { IjroSotuv, ImzoSotuv, SOTUV_SOZLAMA } from './MahsulotSotuv';

function Joy() { const l = useLocation(); return <div data-testid="joy">{l.pathname}|{JSON.stringify(l.state)}</div>; }
const korsat = (yol: string) => render(
  <MemoryRouter initialEntries={[yol]}>
    <Routes>
      <Route path="/ijro" element={<IjroSotuv />} />
      <Route path="/imzo" element={<ImzoSotuv />} />
      <Route path="*" element={<Joy />} />
    </Routes>
  </MemoryRouter>,
);

describe('ochiq sotuv sahifalari', () => {
  it.each([['/ijro', 'ijro'], ['/imzo', 'imzo']] as const)('%s: jumla, 3 skrinshot joyi, narx kartasi', (yol, m) => {
    korsat(yol);
    expect(screen.getByTestId(`sotuv-${m}`)).toBeTruthy();
    expect(screen.getAllByTestId('skrinshot-joyi')).toHaveLength(3);
    expect(screen.getByTestId('narx-karta').textContent).toMatch(/token/i);
    expect(screen.getByTestId('narx-karta').textContent).toMatch(/QQS/);
    expect(screen.getByTestId('narx-karta').textContent).not.toMatch(/obuna narxi|so['‘’]m\/oy/i);
  });

  it.each([['/ijro', 'ijro'], ['/imzo', 'imzo']] as const)('%s: «Boshlash» mavjud kirish sahifasiga olib boradi', (yol, m) => {
    korsat(yol);
    fireEvent.click(screen.getByTestId('boshlash'));
    const joy = screen.getByTestId('joy').textContent!;
    expect(joy.startsWith('/|')).toBe(true);
    expect(joy).toContain(SOTUV_SOZLAMA[m].qaytish);
  });

  it('pastda Smeta havolasi bor', () => {
    korsat('/ijro');
    fireEvent.click(screen.getByTestId('smeta-havola'));
    expect(screen.getByTestId('joy').textContent).toContain('/admin/smeta-studio');
  });
});
