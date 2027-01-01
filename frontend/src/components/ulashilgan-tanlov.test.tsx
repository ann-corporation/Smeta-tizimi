// @vitest-environment jsdom
/** Ulashilgan ro'yxat obyektdan keyin kelgan rolni ham oladi: aks holda davlat nazoratchisi «rolsiz» qolib, unga qaror huquqi bordek yozilardi. */
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

const m = vi.hoisted(() => ({ rol: null as string | null }));
vi.mock('../api/t2-obyektlar-kesh', () => ({ useIxtiyoriyQueryClient: () => ({}) }));
vi.mock('../qobiq/korinadiganObyektlar', () => ({ useKorinadiganObyektlar: () => ({ obyektlar: [{ id: 2, nom: 'Maktab', manba: 'ulashilgan', rol: m.rol, aloqaId: 5 }] }) }));
import { useUlashilganTanlov } from './ulashilgan-tanlov';

function Sinov() { const u = useUlashilganTanlov(7); return <>{u.koprik}<p data-testid="rol">{u.royxat.map((o) => o.rol ?? 'yo‘q').join()}</p></>; }
afterEach(cleanup);
it('rol keyin kelsa ro‘yxat yangilanadi', () => {
  m.rol = null; const r = render(<Sinov />); expect(screen.getByTestId('rol').textContent).toBe('yo‘q');
  m.rol = 'inspeksiya'; r.rerender(<Sinov />); expect(screen.getByTestId('rol').textContent).toBe('inspeksiya');
});
