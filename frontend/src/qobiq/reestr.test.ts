import { describe, expect, it } from 'vitest';
import { LUGAT_EN as en, LUGAT_RU as ru } from '../i18n/lugat';
import { SAHIFALAR } from '../lib/reestr/sahifa';
import type { NavKontekst } from '../lib/nav/navFiltr';
import {
  QOBIQ_BOLIMLAR, QOBIQ_REESTR, QOBIQ_UY, asboblarPanjarasi, bolimYoldan, chipFiltr, korinadiganIshJoylari, oynaManzili, qobiqOynaMi,
  qobiqTanlandimi, qobiqTanlovQoy, qobiqYoliga, qoshishBandlari, sahifaKalitKorinadi, suhbatChiplari, tarmoqSahifalari,
  type ChipElement, obyektQoshilgan, obyektSahifaManzili, obyektTablari, oxirgiQosh, OXIRGI_MAX, pinAlmashtir, pinOl,
} from './reestr';

const BOSS: NavKontekst = { superadmin: false, rol: 'boss' };
const SUPER: NavKontekst = { superadmin: true, rol: 'superadmin' };
const KUZATUVCHI: NavKontekst = { superadmin: false, rol: 'kuzatuvchi' };

describe('Qobiq bo‘limlar reestri', () => {
  it('v3: 8 bo‘lim reestr tartibida (Bosh uy), lucide belgi, Pult faqat superadmin/veb, Tarmoq yashirin', () => {
    expect(QOBIQ_REESTR.versiya).toBe(3);
    expect(QOBIQ_BOLIMLAR.map((b) => b.kod)).toEqual(['bosh', 'suhbat', 'asboblar', 'logistika', 'ai', 'kompaniya', 'pult', 'men']);
    expect(QOBIQ_BOLIMLAR.map((b) => b.belgi)).toEqual(['House', 'MessageSquare', 'LayoutDashboard', 'Truck', 'Bot', 'Building2', 'Crown', 'User']);
    expect(QOBIQ_UY.kod).toBe('bosh');
    expect(QOBIQ_BOLIMLAR.filter((b) => b.uy)).toHaveLength(1);
    for (const b of QOBIQ_BOLIMLAR) expect(b.yol).toBe(`/q/${b.kod}`);
    const pult = QOBIQ_BOLIMLAR.find((b) => b.kod === 'pult')!;
    expect(pult.kim).toBe('superadmin');
    expect(pult.platforma).toEqual(['veb']);
    expect(QOBIQ_BOLIMLAR.find((b) => b.kod === 'kompaniya')!.kim).toBe('ruxsatli');
    expect(QOBIQ_BOLIMLAR.filter((b) => b.kim === 'hamma').map((b) => b.kod)).toEqual(['bosh', 'suhbat', 'asboblar', 'logistika', 'ai', 'men']);
    expect(QOBIQ_REESTR.tarmoq).toEqual([]);
  });

  it('bo‘lim yo‘ldan: /q/a/* — Asboblar, /q/suhbat, /q/ai, /q/men/…; noma’lum — Bosh', () => {
    expect(bolimYoldan('/q/a/fakt')).toBe('asboblar');
    expect(bolimYoldan('/q/suhbat')).toBe('suhbat');
    expect(bolimYoldan('/q/ai')).toBe('ai');
    expect(bolimYoldan('/q/men/profil')).toBe('men');
    expect(bolimYoldan('/q/kompaniya/rekvizit')).toBe('kompaniya');
    expect(bolimYoldan('/q/tarmoq')).toBe('bosh');
  });
  it('har matn (bo‘lim, chip, «+», guruh) ru va en tarjimasiga ega', () => {
    const matnlar = [
      ...QOBIQ_BOLIMLAR.map((b) => b.nom),
      ...QOBIQ_REESTR.suhbatChiplari.map((c) => c.nom),
      ...QOBIQ_REESTR.boshChiplari.map((c) => c.nom),
      ...QOBIQ_REESTR.obyektTablari.map((c) => c.nom),
      ...Object.values(QOBIQ_REESTR.asbobNomlari),
      ...QOBIQ_REESTR.qoshish.map((b) => b.nom),
      ...QOBIQ_REESTR.asboblar.map((g) => g.guruh),
    ];
    const yoq = matnlar.filter((m) => !(m in ru) || !(m in en));
    expect(yoq).toEqual([]);
  });

  it('asbob/tarmoq/«+»/umumiy sahifa kalitlari sahifa reestrida bor, texnik emas va takrorlanmaydi', () => {
    const kalitlar = [...QOBIQ_REESTR.asboblar.flatMap((g) => g.sahifalar), QOBIQ_REESTR.obyektlarUmumiy, ...QOBIQ_REESTR.obyektTablari.map((x) => x.sahifa),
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
    expect(bolimYoldan('/q/bosh')).toBe('bosh');
    expect(bolimYoldan('/q/a/f2-tayyorlash')).toBe('asboblar');
    expect(bolimYoldan('/q')).toBe('bosh');
    expect(bolimYoldan('/q/nomalum')).toBe('bosh');
  });
});

describe('Asboblar panjarasi (ruxsat va modul hurmat qilinadi)', () => {
  it('boss ko‘radi: smeta studiyasi, fakt, F2, nakopitelniy, M-29, disk, moliya, ta‘minot, shartnoma', () => {
    const kalitlar = asboblarPanjarasi(BOSS).flatMap((g) => g.sahifalar.map((s) => s.kalit));
    for (const k of ['smeta-studio', 'holat', 'narxlar', 'fakt', 'f2-tayyorlash', 'm29', 'aosr', 'documents', 'moliya', 'solishtiruv', 'logistika', 'shartnoma-liniya']) expect(kalitlar).toContain(k);
    expect(kalitlar.length).toBeLessThanOrEqual(12);
  });

  it('F-2 variantlari BITTA plitka; sozlamalar (Kompaniya, Tokenlar, Hujjat dizayni, Korzinka) asbob emas', () => {
    const kalitlar = asboblarPanjarasi(SUPER).flatMap((g) => g.sahifalar.map((s) => s.kalit));
    expect(kalitlar.filter((k) => k.startsWith('f2'))).toEqual(['f2-tayyorlash']);
    expect(asboblarPanjarasi(SUPER).flatMap((g) => g.sahifalar).find((s) => s.kalit === 'f2-tayyorlash')?.nom).toBe('F-2');
    for (const k of ['kompaniya', 'tokenlar', 'hujjat-dizayn', 'korzinka']) expect(kalitlar).not.toContain(k);
  });

  it('qobiqYol — /q/a/ ostida, asl /admin yo‘li saqlanadi', () => {
    const s = sahifaKalitKorinadi('f2-tayyorlash', BOSS);
    expect(s?.yol).toBe('/admin/f2-tayyorlash');
    expect(s?.qobiqYol).toBe('/q/a/f2-tayyorlash');
    expect(qobiqYoliga('/q/bosh')).toBe('/q/bosh');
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

  it('Tarmoq 5-bosqichgacha yashirin: reestrda sahifa yo‘q', () => {
    expect(tarmoqSahifalari(BOSS)).toEqual([]);
  });
});

describe('«+» tugmasi', () => {
  it('Yangi obyekt (yaratish oynasini to‘g‘ridan-to‘g‘ri ochadi) va Yangi chat', () => {
    const boss = qoshishBandlari(BOSS);
    expect(boss.map((b) => b.kod)).toEqual(['obyekt', 'chat']);
    expect(boss[0].qobiqYol).toBe('/q/a/obyektlar?yangi=1');
    expect(boss[1].qobiqYol).toBe('/q/bosh?yangi=1');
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
    expect(qobiqTanlandimi(7)).toBe(true); // 17.12: tanlov yo'q — yangi ko'rinish (sukut)
    qobiqTanlovQoy(7, false);
    expect(qobiqTanlandimi(7)).toBe(false);
    expect(qobiqTanlandimi(8)).toBe(true);
    qobiqTanlovQoy(7, true);
    expect(qobiqTanlandimi(7)).toBe(true);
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

describe('Obyekt konteksti (PR-A): tab mavjud sahifani SHU obyekt bilan ochadi', () => {
  it('manzil: obyekt va loyiha parametri, holat sahifasida obyekt yo‘lda', () => {
    expect(obyektSahifaManzili('/admin/f2-tayyorlash', 42)).toBe('/admin/f2-tayyorlash?obyekt=42');
    expect(obyektSahifaManzili('/admin/f2-tayyorlash', 42, 7)).toBe('/admin/f2-tayyorlash?obyekt=42&loyiha=7');
    expect(obyektSahifaManzili('/admin/holat', 42, null, true)).toBe('/admin/holat/42');
    expect(obyektSahifaManzili('/admin/holat', 42, 7, true)).toBe('/admin/holat/42?loyiha=7');
  });

  it('har tab o‘z sahifasini shu obyekt bilan ochadi; ruxsatsiz tab chiqmaydi', () => {
    const tablar = obyektTablari(SUPER, 42, 7);
    expect(tablar.map((x) => x.kod)).toEqual(['holat', 'fakt', 'f2', 'hujjatlar', 'pul', 'ombor']);
    expect(tablar.find((x) => x.kod === 'f2')?.manzil).toBe('/admin/f2-tayyorlash?obyekt=42&loyiha=7');
    expect(tablar.find((x) => x.kod === 'holat')?.manzil).toBe('/admin/holat/42?loyiha=7');
    expect(tablar.find((x) => x.kod === 'fakt')?.manzil).toBe('/admin/fakt?obyekt=42&loyiha=7');
    expect(tablar.find((x) => x.kod === 'holat')?.nom).toBe('Smeta va fakt');
    expect(tablar.find((x) => x.kod === 'fakt')?.nom).toBe('Fakt kiritish');
    for (const x of tablar) expect(oynaManzili(x.manzil.slice('/admin/'.length).split('?')[0], '?' + (x.manzil.split('?')[1] ?? ''))).toBe(x.manzil);
    const kuz = obyektTablari(KUZATUVCHI, 42).map((x) => x.kod);
    expect(kuz).not.toContain('f2');
  });

  it('asbob oynasida oxirgi obyekt manzilga qo‘shiladi, mavjud obyektni almashtirmaydi', () => {
    expect(obyektQoshilgan('/admin/fakt', 5)).toBe('/admin/fakt?obyekt=5');
    expect(obyektQoshilgan('/admin/fakt?obyekt=9', 5)).toBe('/admin/fakt?obyekt=9');
    expect(obyektQoshilgan('/admin/fakt?x=1', 5)).toBe('/admin/fakt?x=1&obyekt=5');
    expect(obyektQoshilgan('/admin/fakt', null)).toBe('/admin/fakt');
    expect(obyektQoshilgan('https://evil.com', 5)).toBe('https://evil.com');
  });
});

describe('Brauzer xotirasi: oxirgi ishlatilganlar va qadash', () => {
  it('oxirgi: yangisi boshida, takrorsiz, 6 tagacha', () => {
    let r: ReturnType<typeof oxirgiQosh> = [];
    for (let i = 0; i < 9; i++) r = oxirgiQosh(r, { tur: 'asbob', kalit: 'k' + i, nom: 'n' + i, yol: '/q/a/x' + i });
    expect(r).toHaveLength(OXIRGI_MAX);
    expect(r[0].kalit).toBe('k8');
    r = oxirgiQosh(r, { tur: 'asbob', kalit: 'k5', nom: 'n5', yol: '/q/a/x5' });
    expect(r.map((x) => x.kalit)).toEqual(['k5', 'k8', 'k7', 'k6', 'k4', 'k3']);
  });

  it('qadash har foydalanuvchi va ish joyi uchun alohida', () => {
    localStorage.clear();
    expect(pinAlmashtir(1, 10, 'o:5')).toEqual(['o:5']);
    expect(pinOl(1, 10)).toEqual(['o:5']);
    expect(pinOl(2, 10)).toEqual([]);
    expect(pinOl(1, 11)).toEqual([]);
    expect(pinAlmashtir(1, 10, 'o:5')).toEqual([]);
  });
});
