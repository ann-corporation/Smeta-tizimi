import { describe, expect, it } from 'vitest';
import { ustamaHolatNom, ustamaHolatSinf, ustamaKalit, ustamaOraliqTogri, ustamaOylar, ustamaSababNom } from './ustama';

describe('ustama (S3)', () => {
  it('holat va sabab nomlari; noma‘lum kalit o‘zi qaytadi', () => {
    expect(ustamaHolatNom('baza_yoq')).toBeTruthy();
    expect(ustamaHolatNom('yopiq_otkazildi')).not.toBe('yopiq_otkazildi');
    expect(ustamaHolatNom('nomalum_xx')).toBe('nomalum_xx');
    expect(ustamaSababNom('f2_baza_yoq')).not.toBe('f2_baza_yoq');
    expect(ustamaSababNom('x')).toBe('x');
  });
  it('rang sinfi', () => {
    expect(ustamaHolatSinf('yozildi')).toContain('ok');
    expect(ustamaHolatSinf('baza_yoq')).toContain('warn');
    expect(ustamaHolatSinf('ozgarish_yoq')).toContain('text-mute');
  });
  it('ko‘rik kaliti parametrga bog‘liq (baza o‘zgarsa tasdiq yoqilmaydi)', () => {
    const a = { dan: '2026-03', gacha: '2026-03', baza: null as 1 | 2 | null };
    expect(ustamaKalit(a)).toBe(ustamaKalit({ ...a }));
    expect(ustamaKalit(a)).not.toBe(ustamaKalit({ ...a, baza: 2 }));
    expect(ustamaKalit(a)).not.toBe(ustamaKalit({ ...a, gacha: '2026-04' }));
  });
  it('oraliq tekshiruvi', () => {
    expect(ustamaOraliqTogri('2026-03', '2026-03')).toBe(true);
    expect(ustamaOraliqTogri('2026-04', '2026-03')).toBe(false);
    expect(ustamaOraliqTogri('2023-01', '2026-01')).toBe(false); // 37 oy
    expect(ustamaOraliqTogri('2024-01', '2026-12')).toBe(true); // 36 oy
    expect(ustamaOraliqTogri('', '2026-03')).toBe(false);
  });
  it('oylar ro‘yxati', () => {
    expect(ustamaOylar(3, new Date(2026, 0, 15))).toEqual(['2026-01', '2025-12', '2025-11']);
  });
});
