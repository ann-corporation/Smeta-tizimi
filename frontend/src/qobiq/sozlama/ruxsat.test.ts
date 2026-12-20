import { describe, expect, it } from 'vitest';
import { QOBIQ_REESTR } from '../reestr';
import { bolimKorinadi, kompaniyaniBoshqaradi, qatlamKorinadi, qatlamPlatformada, type SozlamaKontekst } from './ruxsat';
import { korzinkaQatorlari, qolganKun } from './KorzinkaBolimi';

const S = QOBIQ_REESTR.sozlama;
const k = (o: Partial<SozlamaKontekst> = {}): SozlamaKontekst => ({ superadmin: false, joriyId: 7, turi: 'tashkilot', isDirector: false, permissions: [], ...o });
const korinadiganlar = (qatlam: string, c: SozlamaKontekst) => S.bolimlar.filter((b) => b.qatlam === qatlam && bolimKorinadi(b, c)).map((b) => b.kod);

describe('sozlama 3 qatlami: reestr', () => {
  it('Men 12, Kompaniya 7, Pult 7 bo‘lim; kodlar qatlam ichida yagona', () => {
    for (const [q, n] of [['men', 12], ['kompaniya', 7], ['pult', 7]] as const) {
      const kodlar = S.bolimlar.filter((b) => b.qatlam === q).map((b) => b.kod);
      expect(kodlar).toHaveLength(n);
      expect(new Set(kodlar).size).toBe(n);
    }
  });
  it('Pult faqat veb; Men va Kompaniya veb + Windows + Android (paritet)', () => {
    const p = Object.fromEntries(S.qatlamlar.map((q) => [q.kod, q.platforma]));
    expect(p.pult).toEqual(['veb']);
    for (const q of ['men', 'kompaniya']) expect(p[q]).toEqual(['veb', 'windows', 'android']);
    expect(qatlamPlatformada(S.qatlamlar[2], 'windows')).toBe(false);
  });
  it('Kompaniyada «Modullar» alohida bo‘lim emas — Rollar ichida; «Rollar» faqat rol tanlash (konstruktor yo‘q)', () => {
    expect(S.bolimlar.some((b) => b.qatlam === 'kompaniya' && b.kod === 'modullar')).toBe(false);
    expect(S.bolimlar.find((b) => b.qatlam === 'kompaniya' && b.kod === 'rollar')?.ruxsat).toBe('company.member.manage');
  });
});

describe('sozlama 3 qatlami: ko‘rinish qoidasi (§7)', () => {
  it('oddiy a‘zo: Men to‘liq, Kompaniya yo‘q, Pult yo‘q', () => {
    const c = k();
    expect(korinadiganlar('men', c)).toHaveLength(12);
    expect(korinadiganlar('kompaniya', c)).toEqual([]);
    expect(kompaniyaniBoshqaradi(c)).toBe(false);
    expect(qatlamKorinadi(S.qatlamlar[1], S.bolimlar, c)).toBe(false);
    expect(qatlamKorinadi(S.qatlamlar[2], S.bolimlar, c)).toBe(false);
  });
  it('faqat a‘zolarni boshqarish ruxsati: Rollar, A‘zolar, Audit bor; Rekvizit/Hujjatlar yo‘q', () => {
    const c = k({ permissions: ['company.member.manage'] });
    expect(korinadiganlar('kompaniya', c)).toEqual(['azolar', 'rollar', 'audit', 'integratsiya', 'korzinka']);
  });
  it('direktor hamma Kompaniya bo‘limlarini ko‘radi, Pult yo‘q', () => {
    const c = k({ isDirector: true });
    expect(korinadiganlar('kompaniya', c)).toHaveLength(7);
    expect(korinadiganlar('pult', c)).toEqual([]);
  });
  it('shaxsiy ish joyi: foydalanuvchi rol va modulni erkin tahrirlaydi (Kompaniya qatlami ochiq)', () => {
    expect(korinadiganlar('kompaniya', k({ turi: 'shaxsiy' }))).toContain('rollar');
  });
  it('superadmin: Pult 7 bo‘lim; kompaniya tanlanmagan (global) bo‘lsa Kompaniya yo‘q', () => {
    expect(korinadiganlar('pult', k({ superadmin: true }))).toHaveLength(7);
    expect(korinadiganlar('kompaniya', k({ superadmin: true, joriyId: null }))).toEqual([]);
    expect(korinadiganlar('men', k({ joriyId: null }))).toHaveLength(12);
  });
});

describe('korzinka: 30 kun va «men»', () => {
  const kun = 86_400_000;
  const hozir = Date.parse('2026-12-14T12:00:00Z');
  it('qolgan kun', () => {
    expect(qolganKun(new Date(hozir - 2 * kun).toISOString(), hozir)).toBe(28);
    expect(qolganKun(new Date(hozir - 40 * kun).toISOString(), hozir)).toBe(0);
    expect(qolganKun(null, hozir)).toBeNull();
    expect(qolganKun('xato', hozir)).toBeNull();
  });
  it('men — faqat o‘zim o‘chirganlar; kompaniya — hammasi', () => {
    const q = [{ id: 1, nomi: 'a', jadval: 't2_loyiha', kompaniya_id: 1, ochirilgan_vaqt: '', ochirgan_id: 5 }, { id: 2, nomi: 'b', jadval: 't2_obyekt', kompaniya_id: 1, ochirilgan_vaqt: '', ochirgan_id: null }];
    expect(korzinkaQatorlari(q, 'men', 5).map((x) => x.id)).toEqual([1]);
    expect(korzinkaQatorlari(q, 'men', null)).toEqual([]);
    expect(korzinkaQatorlari(q, 'kompaniya', 5)).toHaveLength(2);
  });
});