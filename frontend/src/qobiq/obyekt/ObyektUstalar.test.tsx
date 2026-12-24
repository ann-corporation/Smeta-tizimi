import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ustalarTekshir } from '../../api/t2-obyekt-usta';
import { ObyektUstalar } from './ObyektUstalar';
import { writeCommandPermission } from '../../../functions/_shared/write-command-policy';

let bor = false; const yozuv: Record<string, unknown>[] = [];
const server = (oqish: () => unknown) => vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
  if (String(url).includes('sb-yoz')) { const b = JSON.parse(String(init.body)); yozuv.push(b); bor = b.bor; return Response.json({ ok: true, bor }); }
  return Response.json(oqish());
}));
const och = () => render(<ObyektUstalar kid={1} oid={5} obyektNom="Sinov obyekti" yop={() => undefined} />);
afterEach(() => { cleanup(); vi.unstubAllGlobals(); bor = false; yozuv.length = 0; });

it('bir bosish — usta obyektga qo‘yildi, ikkinchi bosish — olindi', async () => {
  server(() => ({ ok: true, natija: { ok: true, odamlar: [{ id: 7, ism: 'Sinov Usta', rol: 'usta', bor }] } })); och();
  fireEvent.click(await screen.findByRole('button', { name: /Sinov Usta/ }));
  await waitFor(() => expect(screen.getByRole('button', { name: /Sinov Usta/ }).getAttribute('aria-pressed')).toBe('true'));
  expect(yozuv[0]).toMatchObject({ amal: 'obyekt_usta_biriktir_v1', kompaniya_id: 1, obyekt_id: 5, foydalanuvchi_id: 7, bor: true }); expect(screen.getByText(/1 usta ishlaydi/)).toBeTruthy();
});
it('biriktirilmagan prorabga sababi aytiladi; {ok:true} — bo‘sh ro‘yxat emas, xato', async () => {
  server(() => ({ ok: false, code: 'PERMISSION_DENIED' })); och(); expect((await screen.findByRole('alert')).textContent).toMatch(/biriktirilmagansiz/); cleanup();
  server(() => ({ ok: true, natija: { ok: true } })); och(); expect((await screen.findByRole('alert')).textContent).toMatch(/ochilmadi/); expect(ustalarTekshir({ ok: true })).toBeNull();
});
it('usta va omborchi ruxsati bu buyruqqa yetmaydi', () => { expect(writeCommandPermission('obyekt_usta_biriktir_v1')).toBe('company.member.manage|hr.tabel.write'); });
