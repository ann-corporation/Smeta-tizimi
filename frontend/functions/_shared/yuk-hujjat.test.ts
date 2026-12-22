// Reys hujjatlari amallari (20270212013400) — gateway qurilishi: actor faqat argumentdan, oq ro'yxatdan tashqari maydon tashlanadi.
import { describe, expect, it } from 'vitest';
import { quraRpc } from './yuk-tashish';

const OP = '123e4567-e89b-42d3-a456-426614174000';

describe('yuk-tashish gateway: hujjat amallari', () => {
  it('hujjat_ol: bron_id kerak, actor argumentdan', () => {
    expect(quraRpc('hujjat_ol', 3, { data: {} })).toEqual({ ok: false, code: 'BRON_KERAK' });
    expect(quraRpc('hujjat_ol', 3, { data: { bron_id: 77, p_actor_id: 999 } })).toEqual({ ok: true, rpc: 't2_yb_hujjat_ol_v1', body: { p_actor_id: 3, p_bron_id: 77 }, ega: false });
  });
  it('hujjat_saqla va bitim_bogla — yozuvchi: operation_id shart; begona maydon tashlanadi', () => {
    expect(quraRpc('hujjat_saqla', 3, { data: { tur: 'reys', bron_id: 1 } })).toEqual({ ok: false, code: 'OPERATION_ID_REQUIRED' });
    const q = quraRpc('hujjat_saqla', 3, { operation_id: OP, data: { tur: 'reys', bron_id: 1, sxema: 'ikki_firma', narx_qqs_siz: 5, actor_id: 9 } });
    expect(q).toEqual({ ok: true, rpc: 't2_yb_hujjat_saqla_v1', body: { p_actor_id: 3, p_operation_id: OP, p_data: { tur: 'reys', bron_id: 1, sxema: 'ikki_firma' } }, ega: false });
    expect(quraRpc('bitim_bogla', 3, { operation_id: OP, data: { bron_id: 1, kompaniya_id: 4 } })).toMatchObject({ ok: true, rpc: 't2_yb_bitim_bogla_v1', body: { p_data: { bron_id: 1 } } });
  });
  it('sverka: o\'qish (operation_id shart emas), davr maydonlari o\'tadi; lenta — ochiq yuklar', () => {
    expect(quraRpc('sverka', 3, { data: { kompaniya_id: 4, tashuvchi_id: 9, dan: '2026-12-01', gacha: '2026-12-31', x: 1 } }))
      .toEqual({ ok: true, rpc: 't2_yb_sverka_v1', body: { p_actor_id: 3, p_data: { kompaniya_id: 4, tashuvchi_id: 9, dan: '2026-12-01', gacha: '2026-12-31' } }, ega: false });
    expect(quraRpc('lenta', 3, {})).toEqual({ ok: true, rpc: 't2_yb_tashuvchi_ol_v1', body: { p_actor_id: 3, p_bolim: 'lenta', p_filtr: {} }, ega: false });
  });
});
