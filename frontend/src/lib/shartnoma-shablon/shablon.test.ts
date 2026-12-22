import { describe, expect, it } from 'vitest';
import {
  KERAKLI_TOKEN_KALITLARI, ROLLAR, SHARTNOMA_HUJJAT_TOKEN, SHARTNOMA_TURLARI, SHARTNOMA_TUR_KALITLARI, amaldagiVariantlar, bogTuri,
  hujjatMaydonlari, hujjatModeli, pulMatn, rollarniMosla, soraladiganMaydonlar, sukutVariant, tomonRekvizit, tomonlargaQosh, turTaxmin,
  type HujjatTur, type RolKalit, type TomonRekvizit,
} from './index';
import { hujjatXlsx } from './hujjat';
import type { LiniyaTomon } from '../../api/t2-shartnoma-liniya';
import type { KompaniyaProfil } from '../../api/kompaniya-profil-yuklovchi';
import type { Kontragent } from '../../api/t2-kontragent';

const HUJJATLAR: HujjatTur[] = ['shartnoma', 'ds', 'bekor', 'qabul', 'pretenziya'];
const q = (v: string | null) => ({ v, m: v ? 'hujjat' as const : null });
const toliq = (nom: string): TomonRekvizit => ({ nom: q(nom), inn: q('300000001'), manzil: q('г. Тест'), bank: q('Тест банк'), hisobRaqam: q('20208000000000000001'), mfo: q('00000'), oked: q(null), telefon: q(null), rahbar: q('Тестов Т.Т.'), lavozim: q('Директор'), asos: q('Устава') });

const PROFIL: KompaniyaProfil = { id: 7, nom: 'Biz', kod: 'B', toliq_nom: 'ООО «Мы»', inn: '111111111', manzil: 'г. Мы', rahbar: 'Наш Н.Н.', telefon: null, bank: 'Наш банк', hisob_raqam: '2020', mfo: '01111', mavqe: null, versiya: 1, rahbar_lavozimi: 'Директор' };

describe('katalog', () => {
  it('14 shartnoma turi, kamida 5 tasida 3 tomonli sxema, har sxemada imzo va to‘lov yo‘nalishi bor', () => {
    expect(SHARTNOMA_TUR_KALITLARI.length).toBe(14);
    expect(SHARTNOMA_TUR_KALITLARI.filter((k) => SHARTNOMA_TURLARI[k].sxemalar.some((s) => s.tomonSoni === 3)).length).toBeGreaterThanOrEqual(5);
    for (const k of SHARTNOMA_TUR_KALITLARI) {
      const t = SHARTNOMA_TURLARI[k];
      expect(t.sxemalar[0].tomonSoni, k).toBe(2);
      for (const s of t.sxemalar) {
        expect(s.rollar.length, `${k}/${s.kalit}`).toBe(s.tomonSoni);
        expect(s.imzolaydi.every((r) => s.rollar.includes(r)), `${k}/${s.kalit}`).toBe(true);
        expect(s.tolovlar.length).toBeGreaterThan(0);
        for (const p of s.tolovlar) expect(s.rollar.includes(p.kim) && s.rollar.includes(p.kimga), `${k}/${s.kalit}`).toBe(true);
      }
      expect(t.normalar.length, k).toBeGreaterThan(0);
      expect(t.yurist.length, k).toBeGreaterThan(0);
    }
  });

  it('har tur × sxema × hujjat modeli quriladi va .xlsx yoziladi', () => {
    for (const k of SHARTNOMA_TUR_KALITLARI) for (const s of SHARTNOMA_TURLARI[k].sxemalar) for (const h of HUJJATLAR) {
      const tomonlar: Partial<Record<RolKalit, TomonRekvizit>> = Object.fromEntries(s.rollar.map((r) => [r, toliq(`ООО ${r}`)]));
      const m = hujjatModeli({ hujjat: h, tur: k, sxema: s, variant: sukutVariant(k), maydon: {}, tomonlar, summa: null });
      expect(m.sarlavha.length, `${k}/${s.kalit}/${h}`).toBeGreaterThan(5);
      expect(m.bolimlar.length).toBeGreaterThan(0);
      // Rus matnida o'zbek lotin so'zlari (katalog izohlari) yo'q.
      const butun = [m.sarlavha, m.kirish, ...m.bolimlar.flatMap((b) => [b.nom, ...b.bandlar])].join(' ');
      expect(/[ʻ‘’]|bo‘yicha|shartnoma/i.test(butun), `${k}/${s.kalit}/${h}`).toBe(false);
      if (h === 'shartnoma') expect(m.imzolar.length).toBe(s.imzolaydi.length);
    }
    const m = hujjatModeli({ hujjat: 'shartnoma', tur: 'subpudrat', sxema: SHARTNOMA_TURLARI.subpudrat.sxemalar[1], variant: sukutVariant('subpudrat'), maydon: { raqam: 'T-1', sana: '2026-12-01' }, tomonlar: {}, summa: null });
    const f = hujjatXlsx(m);
    expect(f.bytes.length).toBeGreaterThan(1000);
    expect(f.faylNomi).toMatch(/ДОГОВОР_ТРЁХСТОРОННИЙ/);
  });

  it('3 tomonli subpudrat: to‘g‘ridan-to‘g‘ri to‘lov bandi va uch imzo', () => {
    const s = SHARTNOMA_TURLARI.subpudrat.sxemalar[1];
    const m = hujjatModeli({ hujjat: 'shartnoma', tur: 'subpudrat', sxema: s, variant: sukutVariant('subpudrat'), maydon: {}, tomonlar: {}, summa: null });
    const uch = m.bolimlar.find((b) => b.nom.includes('ТРЁХСТОРОННЕГО'));
    expect(uch?.bandlar.join(' ')).toMatch(/Заказчиком непосредственно на расчётный счёт Субподрядчика/);
    expect(m.imzolar.map((i) => i.rol)).toEqual(['ЗАКАЗЧИК', 'ГЕНПОДРЯДЧИК', 'СУБПОДРЯДЧИК']);
    expect(m.sarlavha.startsWith('ТРЁХСТОРОННИЙ')).toBe(true);
  });
});

describe('variantlar faqat matn va maydonni o‘zgartiradi (pul hisoblanmaydi)', () => {
  const sx = SHARTNOMA_TURLARI.bosh_pudrat.sxemalar[0];
  const summa = { bezNds: 1000, nds: 120, jami: 1120 };
  const narx = (v: Record<string, string>, maydon: Record<string, string> = {}) =>
    hujjatModeli({ hujjat: 'shartnoma', tur: 'bosh_pudrat', sxema: sx, variant: v, maydon, tomonlar: {}, summa }).bolimlar[1].bandlar.join(' ');

  it('summa kiritilganicha formatlanadi (qo‘lda: 1 120,00 / 120,00 / 1 000,00)', () => {
    const m = narx({ narx: 'qatiy' });
    expect(m).toContain('1 120,00');
    expect(m).toContain('НДС 120,00 сум');
    expect(m).toContain('без НДС — 1 000,00 сум');
    expect(pulMatn(1234567.5)).toBe('1 234 567,50');
  });

  it('avans / ushlab qolish / penya — matn qo‘shiladi, maydon so‘raladi; avanssiz variantda avans matni yo‘q', () => {
    expect(narx({ avans: 'yoq' })).not.toMatch(/аванс/i);
    expect(narx({ avans: 'bor' }, { avansFoiz: '15', avansKun: '10' })).toContain('аванс в размере 15% от цены договора в течение 10 банковских дней');
    expect(narx({ ushlab: 'bor' }, { ushlabFoiz: '5' })).toContain('удерживает 5%');
    const k = soraladiganMaydonlar('bosh_pudrat', sx, { avans: 'bor', ushlab: 'bor', jarima: 'penya', narx: 'smeta' }).map((x) => x.kalit);
    expect(k).toEqual(expect.arrayContaining(['avansFoiz', 'avansKun', 'ushlabFoiz', 'penyaFoiz', 'penyaMaks', 'smetaAsos']));
    expect(soraladiganMaydonlar('bosh_pudrat', sx, sukutVariant('bosh_pudrat')).map((x) => x.kalit)).not.toContain('avansFoiz');
    const javob = hujjatModeli({ hujjat: 'shartnoma', tur: 'bosh_pudrat', sxema: sx, variant: { jarima: 'penya' }, maydon: { penyaFoiz: '0,1', penyaMaks: '10' }, tomonlar: {}, summa });
    expect(javob.bolimlar.find((b) => b.nom === 'ОТВЕТСТВЕННОСТЬ СТОРОН')!.bandlar.join(' ')).toContain('пеню в размере 0,1%');
  });

  it('summa noma‘lum (null) — 0 yozilmaydi, chiziq va «yetishmaydi»', () => {
    const m = hujjatModeli({ hujjat: 'shartnoma', tur: 'bosh_pudrat', sxema: sx, variant: { narx: 'qatiy' }, maydon: {}, tomonlar: {}, summa: null });
    expect(m.bolimlar[1].bandlar[0]).not.toMatch(/\b0,00/);
    expect(m.yetishmaydi.some((y) => y.nom === 'Цена договора')).toBe(true);
  });

  it('«Tashish haqi» varianti faqat tashuvchi bor sxemada', () => {
    const t = SHARTNOMA_TURLARI.yetkazib_berish;
    expect(amaldagiVariantlar('yetkazib_berish', t.sxemalar[0]).map((g) => g.guruh)).not.toContain('tashuv');
    expect(amaldagiVariantlar('yetkazib_berish', t.sxemalar[1]).map((g) => g.guruh)).toContain('tashuv');
  });
});

describe('ilova hujjatlari', () => {
  const sx = SHARTNOMA_TURLARI.ijara.sxemalar[0];
  it('DS o‘zgarishlar qatorlari raqamlanadi, bekor qilish — sana va hisob-kitob, qabul — tur akti nomi', () => {
    const ds = hujjatModeli({ hujjat: 'ds', tur: 'ijara', sxema: sx, variant: {}, maydon: { ozgarishlar: 'Срок продлён\nАдрес уточнён', raqam: '5', sana: '2026-01-10' }, tomonlar: {}, summa: null });
    expect(ds.bolimlar[0].bandlar).toEqual(['Стороны пришли к соглашению внести в Договор следующие изменения:', '1) Срок продлён', '2) Адрес уточнён']);
    expect(ds.ostSarlavha[0]).toContain('договору № 5 от 10.01.2026');
    const q = hujjatModeli({ hujjat: 'qabul', tur: 'ijara', sxema: sx, variant: {}, maydon: { bandlar: 'Склад; м2; 100' }, tomonlar: {}, summa: null });
    expect(q.sarlavha).toMatch(/^АКТ ПРИЁМА-ПЕРЕДАЧИ ИМУЩЕСТВА В АРЕНДУ/);
    expect(q.bolimlar[0].bandlar[0]).toBe('1) Склад — 100 м2');
    const p = hujjatModeli({ hujjat: 'pretenziya', tur: 'ijara', sxema: sx, variant: {}, maydon: {}, tomonlar: { ijarachi: toliq('ООО Арендатор') }, summa: null, pretenziya: { kimdan: 'ijarachi', kimga: 'ijaraga_beruvchi' } });
    expect(p.imzolar.map((i) => i.rol)).toEqual(['АРЕНДАТОР']);
    expect(p.yetishmaydi.some((y) => y.sabab === 'не указан адресат')).toBe(true);
  });
  it('hujjat maydonlari: ilovalarda shartnoma raqami/sanasi ham so‘raladi', () => {
    expect(hujjatMaydonlari('bekor', 'ijara', sx, {}).map((m) => m.kalit)).toEqual(expect.arrayContaining(['raqam', 'sana', 'bekorSana', 'hisobHolat']));
  });
});

describe('tomonlar: bir marta kiritish', () => {
  const tomonlar: LiniyaTomon[] = [
    { rol: 'Subpudratchi', nom: 'ООО Суб', inn: '222222222', rekvizit: { bank: 'Суб банк', rahbar: 'Суб С.С.' } },
    { rol: 'Pudratchi', nom: 'ООО Мы', inn: '111111111', tomon_kompaniya_id: 7 },
  ];
  it('rollar tartibga bog‘liq emas moslanadi', () => {
    const b = rollarniMosla(SHARTNOMA_TURLARI.subpudrat.sxemalar[0], tomonlar);
    expect(b.subpudratchi).toEqual({ tur: 'tomon', index: 0 });
    expect(b.bosh_pudratchi).toEqual({ tur: 'tomon', index: 1 });
    expect(rollarniMosla(SHARTNOMA_TURLARI.subpudrat.sxemalar[1], tomonlar).buyurtmachi).toEqual({ tur: 'yoq' });
  });
  it('ustunlik: hujjatda yozilgan > shartnoma tomoni > kompaniya profili / kontragent > sukut', () => {
    const m = { tomonlar, kompaniyaId: 7, profil: PROFIL, kontragentlar: [{ id: 1, kompaniya_id: 7, inn: '222222222', nom: 'Суб', rahbar: null, manzil: 'г. Суб', mfo: '02222', hisob_raqam: '3030', qqs_tolovchi: true, versiya: 1, yaratildi: '', mavqe: null } as unknown as Kontragent] };
    const sub = tomonRekvizit({ tur: 'tomon', index: 0 }, m);
    expect(sub.bank).toEqual({ v: 'Суб банк', m: 'shartnoma_tomoni' });
    expect(sub.manzil).toEqual({ v: 'г. Суб', m: 'kontragent' });
    expect(sub.asos).toEqual({ v: 'Устава', m: 'sukut' });
    expect(sub.lavozim).toEqual({ v: null, m: null });
    expect(tomonRekvizit({ tur: 'tomon', index: 0 }, m, { bank: 'Новый банк' }).bank).toEqual({ v: 'Новый банк', m: 'hujjat' });
    const oz = tomonRekvizit({ tur: 'tomon', index: 1 }, m);
    expect(oz.bank).toEqual({ v: 'Наш банк', m: 'kompaniya_profili' });
    expect(oz.nom).toEqual({ v: 'ООО Мы', m: 'shartnoma_tomoni' });
    // O'z kompaniyamiz bo'lmagan tomonga profil qo'shilmaydi.
    expect(tomonRekvizit({ tur: 'yoq' }, m).bank.v).toBeNull();
  });
  it('tomonlargaQosh: faqat bo‘sh kalitlar to‘ldiriladi, mavjud qiymat o‘zgarmaydi; yo‘q tomon yangi qator', () => {
    const y = tomonlargaQosh(tomonlar, { tur: 'tomon', index: 0 }, 'Subpudratchi', { bank: 'BOSHQA', mfo: '03333', rahbar_lavozimi: 'x' } as never);
    expect(y[0].rekvizit).toEqual({ bank: 'Суб банк', rahbar: 'Суб С.С.', mfo: '03333' });
    expect(tomonlar[0].rekvizit).toEqual({ bank: 'Суб банк', rahbar: 'Суб С.С.' });
    const z = tomonlargaQosh(tomonlar, { tur: 'yoq' }, 'Buyurtmachi', { nom: 'ООО Заказ', lavozim: 'Директор' });
    expect(z[2]).toMatchObject({ rol: 'Buyurtmachi', nom: 'ООО Заказ', rekvizit: { rahbar_lavozimi: 'Директор' } });
  });
});

describe('tur taxmini va token', () => {
  it('eng uzun kalit so‘z yutadi', () => {
    expect(turTaxmin('Subpudrat')).toBe('subpudrat');
    expect(turTaxmin('Bosh shartnoma')).toBe('bosh_pudrat');
    expect(turTaxmin('Ijara (texnika)')).toBe('texnika_ekipajsiz');
    expect(turTaxmin('Laboratoriya')).toBe('laboratoriya');
    expect(turTaxmin('')).toBeNull();
    expect(turTaxmin('noma’lum')).toBeNull();
  });
  it('token kaliti tasdiqlanmagan — barcha hujjat turlari yopiq, kerakli kalitlar ro‘yxati bor', () => {
    for (const h of HUJJATLAR) { expect(SHARTNOMA_HUJJAT_TOKEN[h]).toBeNull(); expect(KERAKLI_TOKEN_KALITLARI[h]).toMatch(/^[A-Z_]+$/); }
  });
  it('bog‘lash turi: shartnoma → asosiy, DS yozuvi bilan → ds, qolgani → ilova', () => {
    expect(bogTuri('shartnoma', null)).toBe('asosiy');
    expect(bogTuri('ds', 5)).toBe('ds');
    expect(bogTuri('ds', null)).toBe('ilova');
    expect(bogTuri('qabul', 5)).toBe('ilova');
  });
  it('har rolning rus shakllari to‘liq', () => {
    for (const r of Object.values(ROLLAR)) for (const v of Object.values(r.ru)) expect(v.length).toBeGreaterThan(2);
  });
});
