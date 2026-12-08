import { describe, expect, it } from 'vitest';
import { LUGAT_EN as en, LUGAT_RU as ru } from '../i18n/lugat';
import { SAHIFALAR } from '../lib/reestr/sahifa';
import type { NavKontekst } from '../lib/nav/navFiltr';
import {
  QOBIQ_BOLIMLAR, QOBIQ_REESTR, QOBIQ_UY, asboblarPanjarasi, bolimYoldan, chipFiltr, korinadiganIshJoylari, oynaManzili, qobiqOynaMi,
  qobiqTanlandimi, qobiqTanlovQoy, qobiqYoliga, qoshishBandlari, sahifaKalitKorinadi, suhbatChiplari, tarmoqSahifalari,
  type ChipElement,
} from './reestr';

const BOSS: NavKontekst = { superadmin: false, rol: 'boss' };
const SUPER: NavKontekst = { superadmin: true, rol: 'superadmin' };
const KUZATUVCHI: NavKontekst = { superadmin: false, rol: 'kuzatuvchi' };

describe('Qobiq bo‘limlar reestri', () => {
  it('aynan 4 doimiy bo‘lim, tartib: Suhbatlar (uy), Obyektlar, Tarmoq, Asboblar', () => {
    expect(QOBIQ_BOLIMLAR.map((b) => b.kod)).toEqual(['suhbatlar', 'obyektlar', 'tarmoq', 'asboblar']);
    expect(QOBIQ_BOLIMLAR.map((b) => b.belgi)).toEqual(['💬', '🏗', '🌐', '▦']);
    expect(QOBIQ_UY.kod).toBe('suhbatlar');
    expect(QOBIQ_BOLIMLAR.filter((b) => b.uy)).toHaveLength(1);
    for (const b of QOBIQ_BOLIMLAR) expect(b.yol).toBe(`/q/${b.kod}`);
  });

  it('har matn (bo‘lim, chip, «+», guruh) ru va en tarjimasiga ega', () => {
    const matnlar = [
      ...QOBIQ_BOLIMLAR.map((b) => b.nom),
      ...QOBIQ_REESTR.suhbatChiplari.map((c) => c.nom),
      ...QOBIQ_REESTR.qoshish.map((b) => b.nom),
      ...QOBIQ_REESTR.asboblar.map((g) => g.guruh),
    ];
    const yoq = matnlar.filter((m) => !(m in ru) || !(m in en));
    expect(yoq).toEqual([]);
  });

  it('asbob/tarmoq/«+»/umumiy sahifa kalitlari sahifa reestrida bor, texnik emas va takrorlanmaydi', () => {
    const kalitlar = [...QOBIQ_REESTR.asboblar.flatMap((g) => g.sahifalar), QOBIQ_REESTR.obyektlarUmumiy,
      ...QOBIQ_REESTR.qoshish.flatMap((b) => (b.sahifa ? [b.sahifa] : []))];
    const bor = new Set(SAHIFALAR.map((s) => s.kalit));
    expect(kalitlar.filter((k) => !bor.has(k))).toEqual([]);
    for (const k of kalitlar) expect(SAHIFALAR.find((s) => s.kalit === k)?.holat).not.toBe('texnik');
    const asboblar = QOBIQ_REESTR.asboblar.flatMap((g) => g.sahifalar);
    expect(new Set(asboblar).size).toBe(asboblar.length);
  });

  it('inventarda BO‘SH/SINIQ sahifalar (uy sotish, buxgalteriya, foto, naryad…) Asboblarga kirmagan', () => {
    const asboblar = QOBIQ_REESTR.asboblar.flatMap((g) => g.sahifalar);
    for (const yoq of ['sotuv', 'buxgalteriya', 'foto', 'naryad', 'oferta', 'hr', 'qarzdorlik', 'ai-agentlar', 'tizim-sozlama', 'system-control']) expect(asboblar).not.toContain(yoq);
  });

  it('bolimYoldan: /q/a/* asboblar bo‘limiga, noma‘lum — uyga', () => {
    expect(bolimYoldan('/q/obyektlar/5')).toBe('obyektlar');
    expect(bolimYoldan('/q/tarmoq')).toBe('tarmoq');
    expect(bolimYoldan('/q/a/f2-tayyorlash')).toBe('asboblar');
    expect(bolimYoldan('/q')).toBe('suhbatlar');
    expect(bolimYoldan('/q/nomalum')).toBe('suhbatlar');
  });
});

describe('Asboblar panjarasi (ruxsat va modul hurmat qilinadi)', () => {
  it('boss ko‘radi: smeta studiyasi, fakt, F2, nakopitelniy, M-29, disk, moliya, ta‘minot, shartnoma', () => {
    const kalitlar = asboblarPanjarasi(BOSS).flatMap((g) => g.sahifalar.map((s) => s.kalit));
    for (const k of ['smeta-studio', 'fakt', 'f2-tayyorlash', 'nakopitelniy', 'm29', 'documents', 'moliya', 'logistika', 'shartnoma-liniya']) expect(kalitlar).toContain(k);
  });

  it('qobiqYol — /q/a/ ostida, asl /admin yo‘li saqlanadi', () => {
    const s = sahifaKalitKorinadi('f2-tayyorlash', BOSS);
    expect(s?.yol).toBe('/admin/f2-tayyorlash');
    expect(s?.qobiqYol).toBe('/q/a/f2-tayyorlash');
    expect(qobiqYoliga('/q/suhbatlar')).toBe('/q/suhbatlar');
  });

  it('faqat ko‘rish roli yozuvchi asboblarni ko‘rmaydi (menyu filtri bilan bir xil)', () => {
    const boss = asboblarPanjarasi(BOSS).flatMap((g) => g.sahifalar.map((s) => s.kalit));
    const kuz = asboblarPanjarasi(KUZATUVCHI).flatMap((g) => g.sahifalar.map((s) => s.kalit));
    expect(kuz.length).toBeLessThan(boss.length);
    expect(kuz).not.toContain('f2-tayyorlash');
    expect(kuz).not.toContain('smeta-studio');
  });

  it('modul o‘chirilgan bo‘lsa sahifa yashiriladi; bo‘sh guruh tushib qoladi', () => {
    const modullarsiz = asboblarPanjarasi({ ...BOSS, modullar: [] });
    expect(modullarsiz.every((g) => g.sahifalar.length > 0)).toBe(true);
  });

  it('reestrda yo‘q kalit — null', () => {
    expect(sahifaKalitKorinadi('yoq-sahifa', SUPER)).toBeNull();
  });

  it('Tarmoq: reestrdagi mavjud sahifalar (kontragentlar); katalog reestrga tushsa o‘zi paydo bo‘ladi', () => {
    const k = tarmoqSahifalari(BOSS).map((s) => s.kalit);
    expect(k).toContain('kontragentlar');
    for (const x of k) expect(QOBIQ_REESTR.tarmoq).toContain(x);
  });
});

describe('«+» tugmasi', () => {
  it('Yangi chat doim bor; Obyekt va Hujjat faqat sahifasi ko‘rinsa', () => {
    const boss = qoshishBandlari(BOSS);
    expect(boss.map((b) => b.kod)).toEqual(['chat', 'obyekt', 'hujjat']);
    expect(boss.find((b) => b.kod === 'chat')?.qobiqYol).toBe('/q/suhbatlar?yangi=1');
    expect(boss.find((b) => b.kod === 'obyekt')?.qobiqYol).toBe('/q/a/obyektlar');
    const bosh = qoshishBandlari({ superadmin: false, rol: '', permissions: [] });
    expect(bosh.map((b) => b.kod)).not.toContain('obyekt');
  });
});

describe('Suhbat chiplari', () => {
  const dm: ChipElement = { turi: 'dm', kompaniya_id: null };
  const shaxsiyGuruh: ChipElement = { turi: 'guruh', kompaniya_id: null };
  const kompGuruh: ChipElement = { turi: 'guruh', kompaniya_id: 5 };

  it('ma‘lumoti yo‘q chiplar (Obyektlar, Kanallar, Botlar) yashirin', () => {
    const c = suhbatChiplari([dm, shaxsiyGuruh, kompGuruh]).map((x) => x.kod);
    expect(c).toEqual(['hammasi', 'shaxsiy']);
  });

  it('sanoq va filtr', () => {
    const r = [dm, shaxsiyGuruh, kompGuruh];
    expect(suhbatChiplari(r).map((x) => [x.kod, x.soni])).toEqual([['hammasi', 3], ['shaxsiy', 2]]);
    expect(chipFiltr(r, 'hammasi')).toHaveLength(3);
    expect(chipFiltr(r, 'shaxsiy')).toEqual([dm, shaxsiyGuruh]);
    expect(chipFiltr(r, 'botlar')).toEqual([]);
  });

  it('bo‘sh ro‘yxatda chip yo‘q', () => {
    expect(suhbatChiplari([])).toEqual([]);
  });
});

describe('Ish joyi tanlagichi va ko‘rinish tanlovi', () => {
  const royxat = [{ id: 1, nom: 'NEW TIMES' }, { id: 2, nom: 'SINOV — Test (test)' }, { id: 3, nom: 'sinov-2 mijoz' }, { id: 4, nom: 'Shaxsiy' }];

  it('SINOV ish joylari yashirin; tanlangani istisno', () => {
    expect(korinadiganIshJoylari(royxat, 1).map((k) => k.id)).toEqual([1, 4]);
    expect(korinadiganIshJoylari(royxat, 2).map((k) => k.id)).toEqual([1, 2, 4]);
  });

  it('tanlov har foydalanuvchi uchun alohida eslab qolinadi', () => {
    localStorage.clear();
    expect(qobiqTanlandimi(7)).toBe(false);
    qobiqTanlovQoy(7, true);
    expect(qobiqTanlandimi(7)).toBe(true);
    expect(qobiqTanlandimi(8)).toBe(false);
    qobiqTanlovQoy(7, false);
    expect(qobiqTanlandimi(7)).toBe(false);
  });

  it('asbob oynasi (iframe) faqat bizning oyna nomi bilan aniqlanadi', () => {
    const top = {};
    expect(qobiqOynaMi({ name: 'qobiq-oyna', self: {}, top })).toBe(true);
    expect(qobiqOynaMi({ name: 'qobiq-oyna', self: top, top })).toBe(false);
    expect(qobiqOynaMi({ name: '', self: {}, top })).toBe(false);
    expect(qobiqOynaMi(undefined)).toBe(false);
  });
});

describe('oynaManzili (iframe xavfsizligi)', () => {
  it('faqat /admin ichki yo‘li; ochiq yo‘naltirish va .. o‘tmaydi', () => {
    expect(oynaManzili('f2-tayyorlash')).toBe('/admin/f2-tayyorlash');
    expect(oynaManzili('holat/42', '?x=1')).toBe('/admin/holat/42?x=1');
    expect(oynaManzili('//evil.com')).toBeNull();
    expect(oynaManzili('../boss')).toBeNull();
    expect(oynaManzili('https://evil.com')).toBeNull();
    expect(oynaManzili('a/../b')).toBeNull();
    expect(oynaManzili('')).toBeNull();
    expect(oynaManzili('x', '?a=1#h')).toBe('/admin/x');
  });
});
