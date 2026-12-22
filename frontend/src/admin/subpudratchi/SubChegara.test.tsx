/**
 * E-07 (WP-24): subpudrat sahifalari server `{ ok: true }` javobida qulamaydi — xato matni ko'rinadi (qoida 16).
 * Haqiqiy t2-sub/t2-tomon; faqat fetch almashtirilgan.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 7, nom: 'Sub MChJ', rol: 'pto' } }) }));
vi.mock('../../umumiy/kontekst/KompaniyaKerak', () => ({ KompaniyaKerak: () => <div>kompaniya kerak</div> }));

import SubpudratchiBugun from './SubpudratchiBugun';
import SubKunQabul from './SubKunQabul';
import SubKunKiritish from './SubKunKiritish';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('subpudrat sahifalari: { ok: true } javobi', () => {
  for (const [nom, Sahifa] of [['SubpudratchiBugun', SubpudratchiBugun], ['SubKunQabul', SubKunQabul], ['SubKunKiritish', SubKunKiritish]] as const) {
    it(`${nom} qulamaydi va noto‘g‘ri javob xatosini ko‘rsatadi`, async () => {
      vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 })));
      const xato = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { container } = render(<MemoryRouter><Sahifa /></MemoryRouter>);
      await waitFor(() => expect(container.textContent).toMatch(/Server javobi/));
      xato.mockRestore();
    });
  }
});
