import { describe, expect, it } from 'vitest';
import { eshikSorovi } from './bitim-eshik';
import { bitimYozuvi } from './bitim';
import { TOKEN_RE, sessiyaXesh, taklifTokeni, telegramTokenOl, tokenKalit, tokenXesh } from '../_shared/bitim-eshik';

const OP = '11111111-1111-4111-8111-111111111111';

describe('bitim eshigi: token va xesh', () => {
  it('taklif tokeni operation_id dan deterministik, formati to‘g‘ri, xesh 64 hex', async () => {
    const a = await taklifTokeni('kalit', OP);
    expect(a).toBe(await taklifTokeni('kalit', OP));
    expect(a).not.toBe(await taklifTokeni('kalit', '22222222-2222-4222-8222-222222222222'));
    expect(a).not.toBe(await taklifTokeni('boshqa', OP));
    expect(TOKEN_RE.test(a)).toBe(true);
    expect(await tokenXesh(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(await tokenXesh(a)).not.toBe(await sessiyaXesh(a));
  });
  it('Telegram /start bk_<token>: faqat yaroqli token', () => {
    expect(telegramTokenOl('bk_' + 'a'.repeat(32))).toBe('a'.repeat(32));
    expect(telegramTokenOl('bk_qisqa')).toBeNull();
    expect(telegramTokenOl('x_' + 'a'.repeat(32))).toBeNull();
    expect(telegramTokenOl('bk_' + 'a'.repeat(31) + '!')).toBeNull();
  });
});

describe('bitim eshigi: mehmon so‘rovi (qat’iy 3 amal)', () => {
  const sx = 'x'.repeat(64);
  it('sessiyasiz rad', () => expect(eshikSorovi({ amal: 'ol' }, null)).toBeTypeOf('string'));
  it('ol', () => expect(eshikSorovi({ amal: 'ol' }, sx)).toEqual({ rpc: 't2_bitim_eshik_ol_v1', yuk: { p_sessiya_xesh: sx } }));
  it('karta: operation_id va sarlavha shart, malumot hajmi cheklangan', () => {
    expect(eshikSorovi({ amal: 'karta', sarlavha: 'a' }, sx)).toBeTypeOf('string');
    expect(eshikSorovi({ amal: 'karta', operation_id: OP, sarlavha: ' ' }, sx)).toBeTypeOf('string');
    expect(eshikSorovi({ amal: 'karta', operation_id: OP, sarlavha: 'a', malumot: { x: 'y'.repeat(7000) } }, sx)).toBeTypeOf('string');
    const ok = eshikSorovi({ amal: 'karta', operation_id: OP, qadam: 'ijro', turi: 'xabar', sarlavha: 'Salom', matn: 'm' }, sx);
    expect(ok).toMatchObject({ rpc: 't2_bitim_eshik_karta_qosh_v1' });
  });
  it('karta_amal va noma’lum amal; ixtiyoriy RPC nomi o‘tmaydi', () => {
    expect(eshikSorovi({ amal: 'karta_amal', karta_id: 5, amal_turi: 'imzola' }, sx)).toMatchObject({ rpc: 't2_bitim_eshik_karta_amal_v1', yuk: { p_karta_id: 5, p_amal: 'imzola' } });
    expect(eshikSorovi({ amal: 'karta_amal', karta_id: 0 }, sx)).toBeTypeOf('string');
    expect(eshikSorovi({ amal: 't2_audit_yoz', rpc: 'x' }, sx)).toBeTypeOf('string');
  });
});

describe('bitim POST: amal -> RPC', () => {
  it('yangi / taklif / karta / talab', () => {
    expect(bitimYozuvi({ amal: 'yangi', turi: 'yetkazib_berish', nom: 'N', qarshi_nom: 'Q', obyektlar: [1, '2', -3, 'x'], operation_id: OP }, null, null))
      .toMatchObject({ rpc: 't2_bitim_yangi_v1', yuk: { p_obyektlar: [1, 2], p_turi: 'yetkazib_berish' } });
    expect(bitimYozuvi({ amal: 'yangi' }, null, null)).toBeTypeOf('string');
    expect(bitimYozuvi({ amal: 'taklif', bitim_id: 3, operation_id: OP }, null, null)).toBeTypeOf('string');
    expect(bitimYozuvi({ amal: 'taklif', bitim_id: 3, operation_id: OP }, 'h'.repeat(64), null)).toMatchObject({ rpc: 't2_bitim_taklif_yarat_v1', yuk: { p_bitim_id: 3, p_soat: 168 } });
    expect(bitimYozuvi({ amal: 'karta', bitim_id: 3, operation_id: OP, sarlavha: 'S', qadam: 'ijro', turi: 'imzo', kutilgan_rol: 'buyurtmachi' }, null, null)).toMatchObject({ rpc: 't2_bitim_karta_qosh_v1' });
    expect(bitimYozuvi({ amal: 'talab' }, null, null)).toBeTypeOf('string');
    expect(bitimYozuvi({ amal: 'talab' }, null, 's'.repeat(64))).toMatchObject({ rpc: 't2_bitim_mehmon_talab_v1' });
    expect(bitimYozuvi({ amal: 'boshqa' }, null, null)).toBeTypeOf('string');
  });
  it('mehmon_chiqar: bitim_id va mehmon_id shart', () => {
    expect(bitimYozuvi({ amal: 'mehmon_chiqar', bitim_id: 3 }, null, null)).toBeTypeOf('string');
    expect(bitimYozuvi({ amal: 'mehmon_chiqar', bitim_id: 3, mehmon_id: 9 }, null, null)).toEqual({ rpc: 't2_bitim_mehmon_chiqar_v1', yuk: { p_bitim_id: 3, p_mehmon_id: 9 } });
  });
});

describe('token kaliti', () => {
  it('BITIM_TOKEN_KALIT ustun; yo‘q bo‘lsa SESSIYA_KALIT ga qaytadi', () => {
    expect(tokenKalit({ BITIM_TOKEN_KALIT: 'a', SESSIYA_KALIT: 'b' })).toBe('a');
    expect(tokenKalit({ SESSIYA_KALIT: 'b' })).toBe('b');
  });
});
