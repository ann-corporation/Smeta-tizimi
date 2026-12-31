/** Idora odamlari (buxgalter, PTO, kadr) o'z ishini oxirigacha qila oladimi: darvoza haqiqiy rol huquqlari bilan tekshiriladi. */
import { describe, expect, it } from 'vitest';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';
import { muqobilRadmi, oqishRuxsati, requestPermission } from './permission-policy';
import { ruxsatBormi } from './role-authority';

type Rol = keyof typeof ROLE_PERMISSIONS;
const q = new URLSearchParams();
const otadi = (rol: Rol, api: string, method: string, b: Record<string, unknown>) => {
  const p = requestPermission(api, method, b, q);
  return p == null || ruxsatBormi(ROLE_PERMISSIONS[rol] as readonly string[], p);
};

describe('buxgalter', () => {
  it('obyekt va loyiha nomlarini ko‘radi (to‘lov qayerga tegishli ekani)', () => {
    expect(otadi('bugalter' as Rol, 'sb', 'POST', { soro: 't2_obyekt_jami' })).toBe(true);
    expect(otadi('bugalter' as Rol, 'sb', 'POST', { jadval: 't2_obyekt' })).toBe(true);
    expect(otadi('bugalter' as Rol, 'sb', 'POST', { jadval: 't2_loyiha_royxat' })).toBe(true);
  });
  it('Forma 3 tuzadi, qayta hisoblaydi va ESF holatini yozadi', () => {
    for (const amal of ['forma3-yarat', 'forma3-qayta-hisobla', 'forma3-esf-holat', 'shartnoma-esf-id', 'esf-kod-ol', 'esf-kod-saqla'])
      expect(otadi('bugalter' as Rol, 'hujjat-nazorat', 'POST', { amal }), amal).toBe(true);
  });
  it('shartnomani saqlaydi', () => expect(otadi('bugalter' as Rol, 'sb-yoz', 'POST', { amal: 'shartnoma_saqla_v2' })).toBe(true));
  it('obyekt va loyihani O‘ZGARTIRA olmaydi, smeta o‘zgarishini tasdiqlay olmaydi', () => {
    for (const amal of ['obyekt_yarat', 'loyiha_yarat', 'obyekt_ochir']) expect(otadi('bugalter' as Rol, 'sb-yoz', 'POST', { amal }), amal).toBe(false);
    for (const amal of ['ozgarish-yarat', 'ozgarish-tasdiqlash', 'forma3-qoida', 'juft-belgi']) expect(otadi('bugalter' as Rol, 'hujjat-nazorat', 'POST', { amal }), amal).toBe(false);
  });
});

describe('birinchi ekran o‘qishlari (2026-12-31)', () => {
  it('imzosiz aktlar soni: F-2 ni ko‘radigan rollarga; kadrlar, omborchi va kassirga yopiq', () => {
    for (const rol of ['bugalter', 'boss', 'rahbar', 'pto'] as Rol[]) expect(otadi(rol, 'sb', 'POST', { soro: 'akt_imzosiz_v1' }), rol).toBe(true);
    for (const rol of ['kadr', 'omborchi', 'kassir', 'mexanik'] as Rol[]) expect(otadi(rol, 'sb', 'POST', { soro: 'akt_imzosiz_v1' }), rol).toBe(false);
  });
  it('kadrlar xodimi buxgalteriya o‘qishlarini ko‘rmaydi, direktor va rahbar ko‘radi', () => {
    for (const soro of ['bux_tolov_v1', 'bux_tolov_muddat_v1', 'bux_bank_taklif_v1', 'rahbar_pult_v1']) {
      expect(otadi('kadr' as Rol, 'sb', 'POST', { soro }), soro).toBe(false);
      for (const rol of ['boss', 'rahbar', 'bugalter'] as Rol[]) expect(otadi(rol, 'sb', 'POST', { soro }), `${rol} ${soro}`).toBe(true);
    }
  });
});

describe('kompaniya logosi (hujjat boshida)', () => {
  it('har a’zo ko‘radi, almashtirish profil huquqi bo‘lib qoladi', () => {
    for (const rol of ['pto', 'bugalter', 'kadr', 'rahbar'] as Rol[]) {
      expect(otadi(rol, 'sb', 'POST', { jadval: 't2_kompaniya_logo' }), rol).toBe(true);
      expect(otadi(rol, 'sb-yoz', 'POST', { amal: 'kompaniya_logo_saqla' }), rol).toBe(false);
    }
  });
});

describe('doira kengaymaydi', () => {
  it('moliya huquqi obyekt o‘qishni faqat buxgalterga qo‘shadi', () => {
    const yangi = (Object.keys(ROLE_PERMISSIONS) as Rol[]).filter((r) => {
      const l = ROLE_PERMISSIONS[r] as readonly string[];
      return ruxsatBormi(l, oqishRuxsati({ jadval: 't2_obyekt' })) && !l.includes('object.read');
    });
    expect(yangi).toEqual(['bugalter']);
  });
  it('a’zoga shaxsan yopilgan obyekt o‘qish moliya huquqi bilan ochilmaydi', () => {
    expect(muqobilRadmi(oqishRuxsati({ jadval: 't2_obyekt' }), ['object.read'])).toBe(true);
    expect(muqobilRadmi(oqishRuxsati({ jadval: 't2_obyekt' }), ['smeta.read'])).toBe(false);
    expect(muqobilRadmi('self.work.write|smeta.write', ['self.work.write'])).toBe(false);
  });
});

describe('brauzer yurishida topilgan ikki o‘qish (20270303210990)', () => {
  const rollar = Object.keys(ROLE_PERMISSIONS) as Rol[], ega = (rol: Rol, p: string) => (ROLE_PERMISSIONS[rol] as readonly string[]).includes(p);
  it('obyekt daraxti: object.read yoki financial.read; boshqa kesh o‘qishlari o‘zgarmagan', () => {
    const daraxt = { rpc: 't2_kesh_iyerarxiya_v1' };
    expect(otadi('bugalter' as Rol, 'kesh', 'POST', daraxt)).toBe(true);
    for (const r of rollar) expect(otadi(r, 'kesh', 'POST', daraxt), r).toBe(ega(r, 'object.read') || ega(r, 'financial.read'));
    for (const rpc of ['t2_kesh_rahbar_panel_v1', 't2_kesh_pul_zarar_v1', 't2_kesh_akt_reestr_v1']) expect(String(requestPermission('kesh', 'POST', { rpc }, q)), rpc).not.toContain('|');
  });
  it('brigada tarkibi: fakt.read yoki hr.tabel.write; davomat va boshqa bo‘limlar faqat fakt.read', () => {
    expect(otadi('kadr' as Rol, 'sb', 'POST', { soro: 'maydon_ol_v1', bolim: 'brigadalar' })).toBe(true);
    for (const r of rollar) {
      expect(otadi(r, 'sb', 'POST', { soro: 'maydon_ol_v1', bolim: 'brigadalar' }), r).toBe(ega(r, 'fakt.read') || ega(r, 'hr.tabel.write'));
      for (const bolim of ['davomat', 'material', 'ishlar', 'naryad_imzo', 'hisobotlar', undefined]) expect(otadi(r, 'sb', 'POST', { soro: 'maydon_ol_v1', bolim }), `${r} ${bolim}`).toBe(ega(r, 'fakt.read'));
    }
    expect(oqishRuxsati({ soro: 'maydon_ol_v1', bolim: 'brigadalar' })).toBe('fakt.read|hr.tabel.write'); expect(oqishRuxsati({ soro: 'maydon_ol_v1' })).toBe('fakt.read');
  });
});
