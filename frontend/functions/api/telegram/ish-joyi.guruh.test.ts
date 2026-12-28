/** «Sizdan kutilmoqda»: bot barcha ish joylarini qo'shadi — kompaniya kesimi va jami ko'rsatiladi. Sintetik. */
import { describe, expect, it, vi } from 'vitest';

const chaqir = vi.hoisted(() => vi.fn());
const rpc = vi.hoisted(() => vi.fn());
vi.mock('../../_shared/telegram-amal', async (load) => ({ ...(await load<typeof import('../../_shared/telegram-amal')>()), botChaqiruv: chaqir }));
vi.mock('../../_shared/telegram', async (load) => ({ ...(await load<typeof import('../../_shared/telegram')>()), tgRpc: rpc }));

import { kutilmoqdaJavobi } from '../../_shared/telegram-ish-joyi';

const karta = (id: number) => ({ tur: 'tasdiq', sarlavha: `Hujjat ${id}`, manba_jadval: 'x', manba_id: id, amallar: [], kechikkan: false });
const env = { APP_URL: 'https://unit.test' } as never;

describe('kutilmoqda: kompaniya kesimi', () => {
  it('ikki kompaniya: har biri va jami', async () => {
    rpc.mockResolvedValue({ ok: true, azoliklar: [{ kompaniya_id: 1, nom: 'Birinchi', rol: 'boss' }, { kompaniya_id: 2, nom: 'Ikkinchi', rol: 'pto' }] });
    chaqir.mockImplementation(async (_e, _u, s: { query: { kompaniya_id: number } }) =>
      ({ status: 200, body: { ok: true, qatorlar: [karta(s.query.kompaniya_id)], jami: s.query.kompaniya_id === 1 ? 45 : 3 } }));
    const j = await kutilmoqdaJavobi(env, 7, 'uz' as never);
    expect(j.matn).toContain('48');
    expect(j.matn).toContain('• Birinchi: 45');
    expect(j.matn).toContain('• Ikkinchi: 3');
  });
  it('bitta kompaniya: kesim takrorlanmaydi; o‘qilmagani sanalmaydi (0 emas)', async () => {
    rpc.mockResolvedValue({ ok: true, azoliklar: [{ kompaniya_id: 1, nom: 'Birinchi', rol: 'boss' }] });
    chaqir.mockResolvedValue({ status: 200, body: { ok: true, qatorlar: [karta(1)], jami: 5 } });
    expect((await kutilmoqdaJavobi(env, 7, 'uz' as never)).matn).not.toContain('• Birinchi');
  });
});
