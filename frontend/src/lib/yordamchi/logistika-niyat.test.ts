import { describe, expect, it } from 'vitest';
import { NAV_SAHIFALAR } from '../nav/navReestr';
import { niyatAniqla } from './niyat';

const HAMMA = NAV_SAHIFALAR.map((s) => ({ yol: s.yol, nom: s.nom, guruh: s.guruh.nom }));
const och = (matn: string) => { const n = niyatAniqla(matn, { sahifalar: HAMMA, obyektlar: [], bugun: new Date(2026, 10, 11) }); return n.tur === 'navigatsiya' ? n.sahifa.yol : n.tur; };

describe('«logistika» — alohida bo\'lim, ta\'minot va sklad o\'z so\'zlari bilan', () => {
  it.each(['logistikani och', 'logistika sahifasini och', 'yuk birjasini och', 'открой логистику', 'открой биржу грузов', 'open logistics', 'open freight exchange'])('%s -> Logistika', (m) => {
    expect(och(m)).toBe('/admin/yuk-birjasi');
  });
  it.each(['skladni och', 'taminot va sklad sahifasini och', 'zayavka och', 'открой склад', 'open warehouse'])('%s -> Ta\'minot va sklad', (m) => {
    expect(och(m)).toBe('/admin/logistika');
  });
});