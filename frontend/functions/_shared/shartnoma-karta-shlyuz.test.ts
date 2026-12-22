import { describe, expect, it } from 'vitest';
import { WRITE_COMMAND_POLICY } from './write-command-policy';
import { yozishTalablari } from './tenant-yozish';

describe('WP-17 shartnoma kartasi shlyuzi', () => {
  it('yozuvchi amal aniq capability bilan ro‘yxatda (RPC ham financial.write ni tekshiradi)', () => {
    expect(WRITE_COMMAND_POLICY.shartnoma_karta_saqla_v1).toBe('financial.write');
  });
  it('p_shartnoma_id egasi t2_shartnoma bo‘yicha tekshiriladi (boshqa kompaniya shartnomasi o‘tmaydi)', () => {
    expect(yozishTalablari('shartnoma_karta_saqla_v1', { p_actor_id: 1, p_kompaniya_id: 3, p_shartnoma_id: 9 }))
      .toEqual({ ok: true, kompaniyalar: [3], sorovlar: [{ jadval: 't2_shartnoma', idlar: [9] }] });
  });
});
