/**
 * Q1: tomon va rol modeli CONTRACT (docs/architecture/EKOTIZIM_ARXITEKTURA_V3.md §6.5). Faqat muzlatish; xatti-harakat o'zgarmaydi.
 * - rol -> capability: frontend ko'zgusi (ROLE_PERMISSIONS) = server golden (supabase/tests/lib/tomon-rol-golden.json,
 *   uni pglite testi HAQIQIY t2_role_permissions_v2 bilan taqqoslaydi) — ikki tomon bir-biridan uzoqlashmaydi;
 * - rol -> ko'rinadigan menyu yo'llari va «Modullarim» katalogi: snapshot. O'zgartirish — ataylab `vitest -u` (+ sabab PR da).
 * Menyu = ko'rinish, ruxsat chegarasi emas: har RPC serverda tekshiradi (pglite contract).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MEMBERSHIP_ROLES, PERMISSIONS, ROLE_PERMISSIONS } from '../company-authorization/effective-authorization';
import { menyuQur, menyuYollari } from '../nav/navFiltr';
import { MODUL_KATALOGI } from '../modullarim/modullarim';
import { rolCapabilityYopiq } from '../nav/menyuRolYopiq';

const golden = JSON.parse(readFileSync(resolve(__dirname, '../../../../supabase/tests/lib/tomon-rol-golden.json'), 'utf8')) as {
  katalog: string[]; roller: Record<string, string[]>;
};
const tartib = (a: readonly string[]) => [...a].sort();

describe('tomon-rol contract: capability', () => {
  it('capability katalogi = server katalogi (golden)', () => {
    /* control.global.* — platforma superadmini darajasi: rol katalogiga kirmaydi (SQL: t2_platforma_superadmin), frontendda alohida kod. */
    expect(PERMISSIONS.filter((p) => p.startsWith('control.global'))).toEqual(['control.global.read', 'control.global.write']);
    expect(tartib(PERMISSIONS.filter((p) => !p.startsWith('control.global')))).toEqual(tartib(golden.katalog));
  });
  it('har a\'zolik roli golden da bor va aksincha (rol qo\'shilsa golden ham yangilanadi)', () => {
    expect(tartib(MEMBERSHIP_ROLES)).toEqual(tartib(Object.keys(golden.roller)));
  });
  it('rol -> capability: frontend ko\'zgusi serverning HAQIQIY funksiyasi bilan teng', () => {
    const farq: string[] = [];
    for (const rol of MEMBERSHIP_ROLES) {
      if (JSON.stringify(tartib(ROLE_PERMISSIONS[rol])) !== JSON.stringify(tartib(golden.roller[rol]))) farq.push(rol);
    }
    expect(farq).toEqual([]);
  });
  it('rol -> capability (frontend) snapshot', () => {
    expect(Object.fromEntries(MEMBERSHIP_ROLES.map((r) => [r, tartib(ROLE_PERMISSIONS[r])]))).toMatchSnapshot();
  });
  it('tashqi tomon rollari (buyurtmachi/pudratchi/kuzatuvchi) yozmaydi; faqat boss/admin/superadmin boshqaradi', () => {
    for (const r of ['buyurtmachi', 'pudratchi', 'kuzatuvchi'] as const) {
      for (const c of ['object.write', 'project.write', 'document.write', 'f2.approve', 'f2.import', 'smeta.write', 'fakt.write', 'financial.write']) {
        expect(ROLE_PERMISSIONS[r]).not.toContain(c);
      }
    }
    for (const r of MEMBERSHIP_ROLES) {
      const boshqaruv = ['company.member.manage', 'company.profile.update', 'control.company.write'].some((c) => (ROLE_PERMISSIONS[r] as string[]).includes(c));
      expect(boshqaruv).toBe(['boss', 'admin', 'superadmin'].includes(r));
    }
  });
});

describe('tomon-rol contract: rol -> ko\'rinish (menyu va modullar)', () => {
  const rollar = ['boss', 'rahbar', 'bugalter', 'pto', 'prorab', 'buyurtmachi', 'pudratchi', 'kuzatuvchi', 'usta', 'inspektor', 'loyihachi', 'sotuvchi'];
  it('rol -> ko\'rinadigan menyu yo\'llari snapshot (platforma superadmini emas)', () => {
    const xarita: Record<string, string[]> = {};
    for (const rol of rollar) xarita[rol] = menyuYollari(menyuQur({ superadmin: false, rol, permissions: ROLE_PERMISSIONS[rol as keyof typeof ROLE_PERMISSIONS] })).sort();
    expect(xarita).toMatchSnapshot();
  });
  it('kompaniya tanlanmagan/noma\'lum rol -> faqat capability talab qilmaydigan shaxsiy sahifalar (moliya/F2/smeta/kompaniya yo\'q)', () => {
    const bosh = menyuYollari(menyuQur({ superadmin: false, rol: '' })).sort();
    expect(menyuYollari(menyuQur({ superadmin: false, rol: 'xakker' })).sort()).toEqual(bosh);
    expect(bosh).toMatchSnapshot();
    expect(bosh.filter((y) => /moliya|f2|smeta|kompaniya|buxgalteriya|obyektlar|nakopitelniy/.test(y))).toEqual([]);
  });
  it('mijoz roli (buyurtmachi) tizim/platforma sahifalarini ko\'rmaydi', () => {
    const yollar = menyuYollari(menyuQur({ superadmin: false, rol: 'buyurtmachi', permissions: ROLE_PERMISSIONS.buyurtmachi }));
    expect(yollar.length).toBeGreaterThan(0);
    expect(yollar.filter((y) => y.startsWith('/admin/platforma') || y === '/admin/tizim-xaritasi')).toEqual([]);
  });
  it('buxgalter F2 yozish capability lari UI da yopiq (server ham bermaydi)', () => {
    for (const c of ['f2.import', 'f2.prepare', 'f2.approve', 'f2.cancel', 'f2.correct']) {
      expect(rolCapabilityYopiq('bugalter', c)).toBe(true);
      expect(golden.roller.bugalter).not.toContain(c);
    }
  });
  it('«Modullarim» katalogi snapshot (kod, yo\'llar, doim) — ko\'rinish tanlovi, ruxsat bermaydi', () => {
    expect(MODUL_KATALOGI.map((m) => ({ kod: m.kod, yollar: m.yollar, doim: m.doim ?? false }))).toMatchSnapshot();
  });
});
