import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const m = vi.hoisted(() => ({ permissions: undefined as string[] | undefined }));
vi.mock('../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 1, permissions: m.permissions } }) }));
vi.mock('../components/moliya/BugalterBugun', () => ({ BugalterBugun: () => <p>bugalter-bugun</p> }));
vi.mock('../components/vizual/RahbarKartalari', () => ({ RahbarKartalari: ({ kartalar, yol }: { kartalar: string[]; yol: (x: string) => string }) => <>{kartalar.map((k) => <a key={k} href={yol(k)}>{k}</a>)}</> }));
vi.mock('../admin/components/ZanjirChizigi', () => ({ ZanjirChizigi: () => null }));
vi.mock('./TestTolov', () => ({ default: () => <p>tolov-tana</p> }));
vi.mock('./TestFaktura', () => ({ default: () => <p>faktura-tana</p> }));
vi.mock('../components/moliya/FoydaZarar', () => ({ default: () => <p>foyda-tana</p> }));
vi.mock('../components/pul-va-zarar/PulQotgan', () => ({ default: () => <p>qotgan-tana</p> }));
vi.mock('../components/pul-va-zarar/ObyektZarar', () => ({ default: () => <p>zarar-tana</p> }));
vi.mock('../components/real-tannarx/NarxTannarx', () => ({ default: () => <p>tannarx-tana</p> }));
vi.mock('../components/pul-va-zarar/UchFoyda', () => ({ default: () => <p>uchfoyda-tana</p> }));
vi.mock('../components/nazorat-2/KimKechiktiryapti', () => ({ default: () => <p>kechikish-tana</p> }));
vi.mock('../components/nazorat-2/MaterialFarqi', () => ({ default: () => <p>material-tana</p> }));
vi.mock('../components/nazorat-2/OyKerak', () => ({ default: () => <p>oy-tana</p> }));
import WrapperMoliya from './WrapperMoliya';
import { ROLE_PERMISSIONS } from '../lib/company-authorization/effective-authorization';

afterEach(() => { cleanup(); m.permissions = undefined; });
const och = (yol: string) => render(<MemoryRouter initialEntries={[yol]}><Routes><Route path="/admin/moliya" element={<WrapperMoliya />} /><Route path="/admin/shartnoma-liniya" element={<p>liniya</p>} /></Routes></MemoryRouter>);

describe('Moliya kirishi', () => {
  it('tabsiz: beshta savol va «Yana»; boshqa parametrlar havolada saqlanadi', () => {
    och('/admin/moliya?obyekt=7');
    expect(screen.getByText('qotgan').getAttribute('href')).toBe('/admin/moliya?obyekt=7&tab=qotgan');
    expect(screen.getByRole('link', { name: 'To‘lovlar' }).getAttribute('href')).toBe('/admin/moliya?obyekt=7&tab=tolov');
  });
  it('buxgalter navbati faqat buxgalteriya yozadigan odamda; rahbar (faqat o‘qish) ko‘rmaydi', () => {
    m.permissions = ROLE_PERMISSIONS.bugalter; och('/admin/moliya'); expect(screen.getByText('bugalter-bugun')).toBeTruthy(); cleanup();
    for (const rol of ['rahbar', 'kadr', 'pto'] as const) { m.permissions = ROLE_PERMISSIONS[rol]; och('/admin/moliya'); expect(screen.queryByText('bugalter-bugun'), rol).toBeNull(); cleanup(); }
  });
  it('noto‘g‘ri tab bosh sahifani ochadi', () => { och('/admin/moliya?tab=constructor'); expect(screen.getByTestId('moliya-bosh')).toBeTruthy(); });
  it.each(['foyda', 'qotgan', 'zarar', 'tannarx', 'uchfoyda', 'kechikish', 'material', 'oy', 'tolov', 'faktura'])('eski havola ?tab=%s ishlaydi', async (x) => {
    och(`/admin/moliya?tab=${x}`); expect(await screen.findByText(`${x}-tana`)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Moliya' }).getAttribute('href')).toBe('/admin/moliya');
  });
  it('?tab=shartnoma shartnoma liniyasiga o‘tadi', () => { och('/admin/moliya?tab=shartnoma'); expect(screen.getByText('liniya')).toBeTruthy(); });
});
