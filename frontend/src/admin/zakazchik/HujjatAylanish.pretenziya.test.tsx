import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';

const m = vi.hoisted(() => ({ royxat: vi.fn() }));
vi.mock('../../api/t2-pretenziya', async (o) => ({ ...(await o<typeof import('../../api/t2-pretenziya')>()), pretenziyalarOl: m.royxat }));
import { Pretenziyalar } from './HujjatAylanish';
import { routePermission } from '../../lib/company-authorization/route-permission';
import { ROLE_PERMISSIONS } from '../../lib/company-authorization/effective-authorization';

const Joy = () => { const l = useLocation(); return <output data-testid="joy">{l.pathname + l.search}</output>; };
afterEach(cleanup);

it('yurist: javob kutilayotgan pretenziyadan shartnoma kartasiga o‘tadi va u sahifani ochish huquqi bor', async () => {
  m.royxat.mockResolvedValue({ ok: true, data: { bugun: '2026-12-30', soni: 1, kesilgan: false, summaKorinadi: false, yozish: true, jami: [], qatorlar: [{ id: 7, shartnomaId: 9, shartnomaRaqam: 'T-9', obyekt: null, yonalish: 'bizga', mavzu: 'sifat', tomon: 'ООО Т', raqam: null, matn: 'Брак', sana: '2026-12-10', javobMuddati: null, holat: 'ochiq', natija: null, javobSana: null, masul: null, kechikkan: false, yaqin: false, dalilSoni: 0, talab: null, talabQqs: null, qabul: null, qabulQqs: null }] } });
  render(<MemoryRouter initialEntries={['/admin/hujjat-aylanish']}><Pretenziyalar kompaniyaId={1} /><Joy /></MemoryRouter>);
  const q = await screen.findByTestId('pretenziya-qator'); expect(m.royxat).toHaveBeenCalledWith(1, null); expect(q.textContent).not.toContain('summa');
  fireEvent.click(q); expect(screen.getByTestId('joy').textContent).toBe('/admin/shartnoma-liniya?shartnoma=9&pretenziya=7');
  expect(ROLE_PERMISSIONS.yurist).toContain(routePermission('/admin/shartnoma-liniya'));
});
