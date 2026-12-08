import { describe, expect, it } from 'vitest';
import { MASOFAVIY_TOOLLAR, TAQIQLANGAN, yozishArgs } from '../src/siyosat';

describe('v5 toollar (F-3 sotuv, RPC guruhlari) masofada', () => {
  const kutilgan = ['f3_sotuv', 'zakazchik_tolov', 'forma3_boshqar', 'tolov_zanjir', 'sotuv_yoz', 'bux_yoz', 'hr_yoz', 'reys_yoz', 'lab_yoz', 'ish_kartasi_yoz', 'narx_indeks_yoz', 'malumotnoma_yoz', 'moliya_ol', 'sotuv_ol', 'ijro_ol', 'narx_indeks_ol'];
  it('ro\'yxatda, noyob, TAQIQLANGAN bilan kesishmaydi', () => {
    const nomlar = MASOFAVIY_TOOLLAR.map((t) => t.nom);
    expect(new Set(nomlar).size).toBe(nomlar.length);
    for (const n of kutilgan) { expect(nomlar).toContain(n); expect(TAQIQLANGAN).not.toContain(n); }
  });
  it('yozuvchilar tasdiqsiz haqiqiy yozmaydi (dry_run:false uchun tasdiq:true majburiy)', () => {
    for (const n of ['f3_sotuv', 'bux_yoz', 'zakazchik_tolov']) {
      const t = MASOFAVIY_TOOLLAR.find((x) => x.nom === n)!;
      expect(t.yozadi).toBe(true);
      expect('xato' in yozishArgs(t, { dry_run: false })).toBe(true);
      const ok = yozishArgs(t, { dry_run: false, tasdiq: true });
      expect('xato' in ok).toBe(false);
    }
  });
  it('o\'qish guruhlari yozmaydi', () => {
    for (const n of ['moliya_ol', 'sotuv_ol', 'ijro_ol', 'narx_indeks_ol', 'tolov_zanjir']) expect(MASOFAVIY_TOOLLAR.find((x) => x.nom === n)!.yozadi).toBe(false);
  });
});
