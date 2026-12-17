/**
 * /q hammaga ochiq (17.12): superadmin bo‘lmagan rollar uchun bo‘lim va asboblar ko‘rinishi — mavjud ruxsat/modul filtri
 * (navFiltr.sahifaKorinadi, sozlama/ruxsat.ts) ustida; yangi qoida YO‘Q. Rol ruxsatlari — haqiqiy ROLE_PERMISSIONS jadvali.
 */
import { describe, expect, it } from 'vitest';
import { ROLE_PERMISSIONS, type CompanyMembershipRole } from '../lib/company-authorization/effective-authorization';
import type { NavKontekst } from '../lib/nav/navFiltr';
import { asboblarPanjarasi } from './reestr';
import { korinadiganBolimlar, tabbarBolimlari } from './bolimKorinish';
import { asbobKatalogi } from './asbobKatalog';
import type { SozlamaKontekst } from './sozlama/ruxsat';

const nk = (rol: CompanyMembershipRole, superadmin = false): NavKontekst => ({ superadmin, rol, permissions: [...ROLE_PERMISSIONS[rol]] });
const sk = (rol: CompanyMembershipRole, o: Partial<SozlamaKontekst> = {}): SozlamaKontekst => ({ superadmin: false, joriyId: 7, turi: 'tashkilot', isDirector: false, permissions: [...ROLE_PERMISSIONS[rol]], ...o });
const kodlar = (x: readonly { kod: string }[]) => x.map((b) => b.kod);
const yollar = (n: NavKontekst) => asboblarPanjarasi(n).flatMap((g) => g.sahifalar.map((s) => s.yol));
const ROLLAR = ['pto', 'prorab', 'rahbar', 'bugalter'] as const;

describe('/q: superadmin bo‘lmagan rollar uchun bo‘limlar', () => {
  it.each(ROLLAR)('%s: Pult yo‘q; telefon tabbarida 5 ta (Kompaniya/Pult chiqmaydi)', (rol) => {
    const b = korinadiganBolimlar(sk(rol));
    expect(kodlar(b)).not.toContain('pult');
    expect(kodlar(b)).toEqual(expect.arrayContaining(['bosh', 'suhbat', 'asboblar', 'ai', 'men']));
    expect(kodlar(tabbarBolimlari(b))).toEqual(['bosh', 'suhbat', 'asboblar', 'ai', 'men']); // 375 px: tabbar tugmalari
  });

  it('Kompaniya: ruxsatsiz rollarda yo‘q, direktor/capability bor odamda bor', () => {
    for (const rol of ROLLAR) expect(kodlar(korinadiganBolimlar(sk(rol)))).not.toContain('kompaniya');
    expect(kodlar(korinadiganBolimlar(sk('rahbar', { isDirector: true })))).toContain('kompaniya');
  });

  it('shaxsiy ish joyida (egasi o‘zi) Kompaniya ko‘rinadi, Pult baribir yo‘q', () => {
    const b = kodlar(korinadiganBolimlar(sk('pto', { turi: 'shaxsiy' })));
    expect(b).toContain('kompaniya');
    expect(b).not.toContain('pult');
  });

  it('superadmin Pultni ko‘radi', () => {
    expect(kodlar(korinadiganBolimlar(sk('boss', { superadmin: true })))).toContain('pult');
  });
});

describe('/q: superadmin bo‘lmagan rollar uchun asboblar', () => {
  it.each(ROLLAR)('%s: asboblari bor, superadmin asboblaridan ko‘p emas; platforma sahifalari yo‘q', (rol) => {
    const oz = yollar(nk(rol));
    const sup = yollar(nk('superadmin', true));
    expect(oz.length).toBeGreaterThan(0);
    expect(oz.length).toBeLessThan(sup.length);
    for (const y of oz) expect(sup).toContain(y);
  });

  it('rollar bir-biridan farq qiladi: buxgalter moliya yo‘llarini, pto smeta/F-2 ni ko‘radi', () => {
    const pto = new Set(yollar(nk('pto')));
    const bux = new Set(yollar(nk('bugalter')));
    const rah = new Set(yollar(nk('rahbar')));
    expect([...pto].some((y) => !bux.has(y))).toBe(true);
    expect([...bux].some((y) => !pto.has(y))).toBe(true);
    expect([...rah].some((y) => !pto.has(y))).toBe(true);
  });

  it('Asboblar katalogi: har rolda faqat sahifasi ko‘rinadigan asboblar (havolasi bor)', () => {
    for (const rol of ROLLAR) {
      const a = asbobKatalogi(nk(rol)).flatMap((g) => g.asboblar);
      expect(a.length).toBeGreaterThan(0);
      for (const x of a) if (!x.keyin) expect(x.sahifa, `${rol}:${x.kod}`).toBeTruthy();
    }
  });
});
