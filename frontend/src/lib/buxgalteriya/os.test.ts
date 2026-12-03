import { describe, expect, it } from 'vitest';
import { OS_BOSH_SHAKL, osMuammoMatni, osShakldan, type OsShakl } from './os';

const shakl = (p: Partial<OsShakl> = {}): OsShakl => ({ ...OS_BOSH_SHAKL, inv_raqam: 'T-1', nom: 'Ekskavator', boshlangich_qiymat: '1200', foydalanish_sanasi: '2026-01-15', muddat_oy: '12', ...p });

describe('osShakldan', () => {
  it('to‘g‘ri shaklni server obyektiga aylantiradi', () => {
    const r = osShakldan(shakl({ obyekt_id: '7', boshlangich_qiymat: '1 200,50' }), 5);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.os).toMatchObject({ id: 5, inv_raqam: 'T-1', boshlangich_qiymat: 1200.5, qoldiq_qiymat: 0, muddat_oy: 12, obyekt_id: 7, usul: 'togri_chiziqli', xarajat_kod: '2010' });
  });
  it('bo‘sh qiymat/muddat/sana — null (noma‘lum), 0 emas', () => {
    const r = osShakldan(shakl({ boshlangich_qiymat: '', muddat_oy: '', foydalanish_sanasi: '', obyekt_id: '' }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.os).toMatchObject({ boshlangich_qiymat: null, muddat_oy: null, foydalanish_sanasi: null, obyekt_id: null });
  });
  it('inventar raqami/nomi, qiymat va muddat xatolarini aniqlaydi', () => {
    expect(osShakldan(shakl({ inv_raqam: ' ' }))).toEqual({ ok: false, xato: 'nom_inv' });
    expect(osShakldan(shakl({ boshlangich_qiymat: '0' }))).toEqual({ ok: false, xato: 'qiymat' });
    expect(osShakldan(shakl({ qoldiq_qiymat: '1200' }))).toEqual({ ok: false, xato: 'qiymat' });
    expect(osShakldan(shakl({ boshlangich_qiymat: 'abc' }))).toEqual({ ok: false, xato: 'qiymat' });
    expect(osShakldan(shakl({ muddat_oy: '601' }))).toEqual({ ok: false, xato: 'muddat' });
    expect(osShakldan(shakl({ muddat_oy: '12.5' }))).toEqual({ ok: false, xato: 'muddat' });
    expect(osShakldan(shakl({ obyekt_id: '-3' }))).toEqual({ ok: false, xato: 'obyekt' });
  });
});

describe('osMuammoMatni', () => {
  it('muammo yo‘q — null; bor — tarjima funksiyasi orqali matn', () => {
    expect(osMuammoMatni(null, (k) => k)).toBeNull();
    expect(osMuammoMatni('qiymat_yoq', (k) => `[${k}]`)).toMatch(/^\[Boshlang/);
    expect(osMuammoMatni('obyekt_yoq', (k) => k)).toContain('2010');
  });
});
