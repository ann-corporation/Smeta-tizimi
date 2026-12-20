import { beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ profil: vi.fn(), kontragent: vi.fn() }));
vi.mock('./kompaniya-profil-yuklovchi', () => ({ kompaniyaProfilOl: m.profil }));
vi.mock('./t2-kontragent', () => ({ sbKontragentlarOl: m.kontragent }));
import { emitEntityChanged } from './entity-consistency';
import { hujjatImzoManbaTozala, imzoKontragentlarOl, imzoProfilOl } from './hujjat-imzo-manba';

beforeEach(() => { hujjatImzoManbaTozala(); m.profil.mockReset().mockResolvedValue({ id: 7 }); m.kontragent.mockReset().mockResolvedValue({ ok: true, qatorlar: [{ id: 1 }] }); });

it('ketma-ket va parallel chaqiruvlar bitta so‘rov', async () => {
  await Promise.all([imzoProfilOl(7), imzoProfilOl(7), imzoKontragentlarOl(7)]);
  await imzoProfilOl(7); await imzoKontragentlarOl(7);
  expect(m.profil).toHaveBeenCalledTimes(1); expect(m.kontragent).toHaveBeenCalledTimes(1);
});
it('boshqa kompaniya alohida o‘qiladi', async () => {
  await imzoProfilOl(7); await imzoProfilOl(8);
  expect(m.profil.mock.calls.map((c) => c[0])).toEqual([7, 8]);
});
it('kontragent o‘zgarsa qayta o‘qiladi', async () => {
  await imzoKontragentlarOl(7); emitEntityChanged('kontragent', 1, 7); await imzoKontragentlarOl(7);
  expect(m.kontragent).toHaveBeenCalledTimes(2);
});
it('xato saqlanmaydi: null qaytadi, keyingi safar qayta uriniladi', async () => {
  m.kontragent.mockResolvedValueOnce({ ok: false, error: 'x' });
  expect(await imzoKontragentlarOl(7)).toBeNull();
  expect(await imzoKontragentlarOl(7)).toEqual([{ id: 1 }]);
});
