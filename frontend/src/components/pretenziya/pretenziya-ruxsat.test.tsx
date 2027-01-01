import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

/** Pretenziyani o'qiy olmaydigan rol: bo'lim ham, so'rov ham, xom xato ham yo'q. Ruxsatlar — haqiqiy rol katalogidan. */
const m = vi.hoisted(() => ({ royxat: vi.fn(), ol: vi.fn(), manba: vi.fn(), permissions: undefined as string[] | undefined, rol: '' }));
vi.mock('../../api/t2-pretenziya', async (o) => ({ ...(await o<typeof import('../../api/t2-pretenziya')>()), pretenziyalarOl: m.royxat, pretenziyaOl: m.ol, pretenziyaManbaOl: m.manba }));
vi.mock('../../umumiy/kontekst/KompaniyaKontekst', async (o) => ({ ...(await o<typeof import('../../umumiy/kontekst/KompaniyaKontekst')>()), useKompaniya: () => ({ superadmin: false, joriy: { id: 1, nom: 'T', permissions: m.permissions, rol: m.rol } }) }));
import { ShartnomaPretenziya } from './ShartnomaPretenziya';
import { PretenziyaMuddat } from './PretenziyaMuddat';
import { PretenziyaQoralama } from './PretenziyaQoralama';
import { Pretenziyalar } from '../../admin/zakazchik/HujjatAylanish';
import { ROLE_PERMISSIONS } from '../../lib/company-authorization/effective-authorization';
import type { MProstoy } from '../../lib/quruvchi/maydon';

const T = [{ id: 1, sana: '2026-12-02', soat: 3, sabab: 'front_yoq', javobgar: 'subpudratchi', holat: 'faol' }] as unknown as MProstoy[];
const chiz = (rol: keyof typeof ROLE_PERMISSIONS, ochiqId: number | null = null) => {
  m.permissions = [...ROLE_PERMISSIONS[rol]]; m.rol = rol;
  return render(<MemoryRouter><ShartnomaPretenziya kompaniyaId={1} shartnomaId={9} bugun="2026-12-30" ochiqId={ochiqId} /><PretenziyaMuddat kompaniyaId={1} onOch={vi.fn()} /><Pretenziyalar kompaniyaId={1} />
    <PretenziyaQoralama kompaniyaId={1} obyektId={5} obyektNom="O-5" toxtash={T} /></MemoryRouter>);
};
beforeEach(() => { m.royxat.mockResolvedValue({ ok: false, code: 'PERMISSION_DENIED', error: 'PERMISSION_DENIED' }); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('pretenziya ekranlari: ruxsat', () => {
  it.each(['usta', 'brigadir', 'omborchi', 'mexanik', 'kuzatuvchi'] as const)('%s: document.read bor, lekin hech narsa chizilmaydi va so‘ralmaydi', async (rol) => {
    const { container } = chiz(rol); await Promise.resolve();
    expect(ROLE_PERMISSIONS[rol]).toContain('document.read'); expect(container.textContent).toBe(''); for (const f of [m.royxat, m.ol, m.manba]) expect(f).not.toHaveBeenCalled();
  });
  it.each(['laborant', 'ekspert', 'loyihachi', 'mehnat_muhofaza'] as const)('%s: document.write bor, lekin pretenziya unga chizilmaydi va so‘ralmaydi', async (rol) => {
    const { container } = chiz(rol); await Promise.resolve();
    expect(ROLE_PERMISSIONS[rol]).toContain('document.write'); expect(container.textContent).toBe(''); for (const f of [m.royxat, m.ol, m.manba]) expect(f).not.toHaveBeenCalled();
  });
  it('eslatma havolasi bilan kelgan bo‘lsa — sababi aytiladi, so‘rov baribir yo‘q', () => {
    chiz('usta', 7); expect(screen.getByTestId('pretenziya-ruxsatsiz').textContent).toBe('Pretenziyani shartnomani yuritadigan yoki moliya huquqi bor xodim ko‘radi.'); expect(m.royxat).not.toHaveBeenCalled(); expect(m.ol).not.toHaveBeenCalled();
  });
  it('yurist: hammasi bor; buxgalter o‘qiydi, lekin qoralama tugmasi yo‘q', async () => {
    chiz('yurist'); await waitFor(() => expect(m.royxat).toHaveBeenCalled()); expect(screen.getByTestId('shartnoma-pretenziya')).toBeTruthy(); expect(screen.getByRole('button', { name: 'Pretenziya qoralamasi' })).toBeTruthy(); cleanup();
    chiz('bugalter'); expect(screen.getByTestId('shartnoma-pretenziya')).toBeTruthy(); expect(screen.queryByRole('button', { name: 'Pretenziya qoralamasi' })).toBeNull();
  });
  it('server baribir rad etsa: muddatlar ro‘yxati jim, bo‘limda xom kod emas', async () => {
    chiz('yurist', 7); m.ol.mockResolvedValue({ ok: false, code: 'PERMISSION_DENIED', error: 'PERMISSION_DENIED' });
    expect((await screen.findByRole('alert')).textContent).toBe('Bu amal uchun ruxsat yo‘q.'); expect(screen.queryByTestId('pretenziya-muddat-xato')).toBeNull();
  });
});
