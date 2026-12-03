import { describe, expect, it } from 'vitest';
import { WRITE_COMMAND_POLICY } from './write-command-policy';
import { yozishTalablari } from './tenant-yozish';

describe('NARX-DINAMIKA-F3 shlyuz: ruxsat va tenant', () => {
  it('yozuvchi amallar aniq capability bilan ro‘yxatda (fail-closed emas)', () => {
    expect(WRITE_COMMAND_POLICY.narx_indeks_yoz_v1).toBe('narx.write');
    expect(WRITE_COMMAND_POLICY.narx_indeks_bekor_v1).toBe('narx.write');
    expect(WRITE_COMMAND_POLICY.shartnoma_narx_shart_saqla_v1).toBe('financial.write');
  });
  it('indeks bekor: p_id egasi t2_narx_indeks bo‘yicha tekshiriladi (boshqa kompaniya yozuvi o‘tmaydi)', () => {
    const r = yozishTalablari('narx_indeks_bekor_v1', { p_actor_id: 1, p_kompaniya_id: 3, p_id: 55, p_kutilgan_versiya: 1 });
    expect(r).toEqual({ ok: true, kompaniyalar: [3], sorovlar: [{ jadval: 't2_narx_indeks', idlar: [55] }] });
  });
  it('shartnoma sharti: p_shartnoma_id egasi t2_shartnoma bo‘yicha tekshiriladi; indeks yozish — faqat kompaniya', () => {
    const r = yozishTalablari('shartnoma_narx_shart_saqla_v1', { p_actor_id: 1, p_kompaniya_id: 3, p_shartnoma_id: 9 });
    expect(r).toEqual({ ok: true, kompaniyalar: [3], sorovlar: [{ jadval: 't2_shartnoma', idlar: [9] }] });
    expect(yozishTalablari('narx_indeks_yoz_v1', { p_actor_id: 1, p_kompaniya_id: 3, p_qatorlar: [{ kat: 'МАТ' }] })).toEqual({ ok: true, kompaniyalar: [3], sorovlar: [] });
  });
});
