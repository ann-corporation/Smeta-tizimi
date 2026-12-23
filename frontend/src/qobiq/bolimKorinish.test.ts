import { describe, expect, it } from 'vitest';
import { bolimKorinadi, korinadiganBolimlar, tabbarBolimlari } from './bolimKorinish';
import { QOBIQ_BOLIMLAR } from './reestr';
import type { SozlamaKontekst } from './sozlama/ruxsat';

const k = (o: Partial<SozlamaKontekst> = {}): SozlamaKontekst => ({ superadmin: false, joriyId: 7, turi: 'tashkilot', isDirector: false, permissions: [], ...o });
const kodlar = (x: readonly { kod: string }[]) => x.map((b) => b.kod);

describe('qobiq bo‘limlari ko‘rinishi (v3)', () => {
  it('oddiy a’zo: Bosh, Suhbat, Asboblar, AI, Men — Kompaniya va Pult yo‘q', () => {
    expect(kodlar(korinadiganBolimlar(k()))).toEqual(['bosh', 'suhbat', 'asboblar', 'logistika', 'ai', 'men']);
  });
  it('rahbar/direktor: Kompaniya ham; Pult hali yo‘q', () => {
    expect(kodlar(korinadiganBolimlar(k({ isDirector: true })))).toEqual(['bosh', 'suhbat', 'asboblar', 'logistika', 'ai', 'kompaniya', 'men']);
  });
  it('capability bor a’zo Kompaniya ni ko‘radi', () => {
    expect(kodlar(korinadiganBolimlar(k({ permissions: ['company.member.manage'] })))).toContain('kompaniya');
  });
  it('superadmin: hammasi, Pult reestr tartibida (Kompaniyadan keyin, Mendan oldin)', () => {
    expect(kodlar(korinadiganBolimlar(k({ superadmin: true })))).toEqual(kodlar(QOBIQ_BOLIMLAR));
  });
  it('global rejimda (kompaniya tanlanmagan) Kompaniya yo‘q, Pult faqat superadmin uchun', () => {
    expect(kodlar(korinadiganBolimlar(k({ joriyId: null, isDirector: true })))).not.toContain('kompaniya');
    expect(kodlar(korinadiganBolimlar(k({ joriyId: null, superadmin: true })))).toContain('pult');
  });
  it('Pult ilovalarda (windows/android) hech qachon ko‘rinmaydi', () => {
    const pult = QOBIQ_BOLIMLAR.find((b) => b.kod === 'pult')!;
    expect(bolimKorinadi(pult, k({ superadmin: true }), 'windows')).toBe(false);
    expect(bolimKorinadi(pult, k({ superadmin: true }), 'android')).toBe(false);
  });
  it('telefon tabbari: Kompaniya va Pult chiqmaydi (5 tab — Android bilan bir xil)', () => {
    expect(kodlar(tabbarBolimlari(korinadiganBolimlar(k({ superadmin: true }))))).toEqual(['bosh', 'suhbat', 'asboblar', 'ai', 'men']);
  });
});