import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ROLE_PERMISSIONS } from '../lib/company-authorization/effective-authorization';
import { ishHaqiKorinadi } from '../admin/sahifalar/Hr';
import { rolBoshSahifasi } from '../lib/nav/boshSahifa';
import { TOMON_SHAKL } from '../api/t2-tomon';

const ST = vi.hoisted(() => ({ rol: 'boss', permissions: [] as string[] }));
vi.mock('../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ globalRejim: false, superadmin: false, joriy: { id: 5, rol: ST.rol, permissions: ST.permissions } }) }));
vi.mock('./useNavKontekst', () => ({ useNavKontekst: () => ({ superadmin: false, rol: ST.rol, permissions: ST.permissions }) }));
vi.mock('./useKutilmoqda', () => ({ useKutilmoqda: () => ({ data: { jami: 0, oqilmagan: 0, qatorlar: [] }, isPending: false, isError: false, refetch: vi.fn() }) }));
vi.mock('../components/vizual/RahbarKartalari', () => ({ RahbarKartalari: ({ kartalar, yol }: { kartalar: string[]; yol: (x: string) => string }) => <>{kartalar.map((k) => <a key={k} href={yol(k)}>{k}</a>)}</> }));
import { BugunOyna } from './BoshOynalar';

const och = (rol: string) => { ST.rol = rol; ST.permissions = [...(ROLE_PERMISSIONS as Record<string, readonly string[]>)[rol]]; return render(<MemoryRouter><BugunOyna oxirgi={[]} qosh={null} obyektSoni={1} oqilmagan={0} onKutilmoqda={() => {}} /></MemoryRouter>); };
const havolalar = () => within(screen.getByTestId('bugun-tez')).getAllByRole('link').map((a) => a.getAttribute('href'));
afterEach(cleanup);

describe('Bosh har rolning o‘z ishidan boshlanadi', () => {
  it('buxgalter: moliya va buxgalteriya; fakt kiritish emas', () => { och('bugalter'); expect(havolalar()).toEqual(expect.arrayContaining(['/q/a/moliya', '/q/a/buxgalteriya'])); expect(havolalar()).not.toContain('/q/a/fakt'); });
  it('kadr: kadrlar bo‘limi birinchi', () => { och('kadr'); expect(havolalar()[0]).toBe('/q/a/hr'); });
  it.each(['boss', 'rahbar'])('%s: pul, kechikish, zarar birinchi ekranda va qobiq ichida ochiladi', async (rol) => {
    och(rol); expect((await within(screen.getByTestId('bugun-rahbar')).findAllByRole('link')).map((a) => a.getAttribute('href'))).toEqual(['/q/a/moliya?tab=qotgan', '/q/a/moliya?tab=kechikish', '/q/a/moliya?tab=zarar']);
  });
  it('kadr va PTO da pul kartalari chiqmaydi', () => { for (const r of ['kadr', 'pto']) { och(r); expect(screen.queryByTestId('bugun-rahbar')).toBeNull(); cleanup(); } });
});

describe('Kadr yo‘li', () => {
  it('kirganda kadrlar bo‘limi ochiladi', () => expect(rolBoshSahifasi('kadr', ROLE_PERMISSIONS.kadr)).toBe('/admin/hr'));
  it('ish haqi tablari payroll.read bo‘lmasa taklif qilinmaydi', () => { expect(ishHaqiKorinadi(ROLE_PERMISSIONS.kadr)).toBe(false); expect(ishHaqiKorinadi(ROLE_PERMISSIONS.bugalter)).toBe(true); });
});

it('hamkorlar va profil: faqat {ok:true} sahifaga o‘tmaydi (.map qulashi)', () => {
  expect(TOMON_SHAKL.hamkorlar?.({ ok: true }, {})).toBe(false); expect(TOMON_SHAKL.hamkorlar({ aloqalar: [] }, {})).toBe(true);
  expect(TOMON_SHAKL.tomon_profil?.({ ok: true }, {})).toBe(false); expect(TOMON_SHAKL.tomon_profil({ profil: { yonalishlar: [] } }, {})).toBe(true);
});
