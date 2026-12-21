import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { hujjatTekshir } from '../hujjat-yozuvchi';
import { shablonYoz } from './shablon';
import { shablonToliqligi, defektQatorYetishmaydi, type ShablonKirish } from './toliqlik';
import { bushQator, defektQatorlari, ishdanQator, matnTakliflari, qoralamaOl, qoralamaYoz, smetaIshlari, xotiraOl, xotiraYoz, type OmborLike, type SmetaQatorMeta } from './defekt';
import { komissiyaReestrdan } from '../../admin/zakazchik/DefektAkt';
import { HUJJAT_TURLARI } from '../hujjat-dvigatel/reestr';

// Sintetik ma'lumot: haqiqiy nom, narx, STIR yo'q.
const SMETA: SmetaQatorMeta[] = [
  { id: 1, ota_id: null, tartib: 1, tur: 'rz', kod: null, nom: 'Кровля', birlik: null, hajm: null },
  { id: 2, ota_id: 1, tartib: 2, tur: 'bl', kod: 'Е1-1', nom: 'Разборка покрытий кровель', birlik: 'м2', hajm: 120.5 },
  { id: 3, ota_id: 2, tartib: 3, tur: 'mat', kod: 'М1', nom: 'Рубероид', birlik: 'м2', hajm: 130 },
  { id: 4, ota_id: 1, tartib: 4, tur: 'bl', kod: 'Е1-2', nom: 'Устройство стяжки', birlik: null, hajm: null },
  { id: 5, ota_id: null, tartib: 5, tur: 'rz', kod: null, nom: 'Полы', birlik: null, hajm: null },
  { id: 6, ota_id: 5, tartib: 6, tur: 'bl', kod: 'Е2-1', nom: 'Окраска стен', birlik: 'м2', hajm: 80 },
];

const KOMISSIYA = [{ nom: 'Иванов И.И.', lavozim: 'Представитель заказчика', tashkilot: 'ООО «Заказчик А»' }, { nom: 'Петров П.П.', lavozim: 'Технический надзор', tashkilot: null }];
const kirish = (qatorlar: ShablonKirish['defektQatorlar'], oz: Partial<ShablonKirish> = {}): ShablonKirish => ({
  raqam: '7', sana: '2026-12-20', obyekt: 'Объект А', manzil: 'г. Город, ул. Тестовая, 1', shartnoma: '№ 12, Договор А',
  zakazchik: 'ООО «Заказчик А»', pudratchi: 'ООО «Подрядчик А»', texnadzor: 'ООО «Надзор А»', komissiya: KOMISSIYA, xulosa: 'Работы включить в смету ремонта.',
  defektQatorlar: qatorlar, ...oz,
});
const TOLIQ = kirish([
  { nom: 'Кровля', nuqson: 'Вздутие и разрывы покрытия', tavsiya: 'Разборка покрытий кровель', birlik: 'м2', hajm: 120.5, izoh: 'по осям 1–4' },
  { nom: 'Полы', nuqson: 'Трещины в стяжке', tavsiya: 'Устройство стяжки', birlik: 'м2', hajm: 80, izoh: null },
]);
const katak = (bytes: Uint8Array) => hujjatTekshir(bytes).varaqlar.flatMap((v) => v.kataklar);

describe('Defekt akti (ta’mirlash): eksport tarkibi', () => {
  it('sarlavha, jadval ustunlari, qatorlar, komissiya, xulosa va imzolar chiqadi; narx yo‘q', () => {
    const r = shablonYoz('nuqson_dalolatnoma', TOLIQ);
    if (process.env.DEFEKT_XLSX_OUT) writeFileSync(process.env.DEFEKT_XLSX_OUT, r.bytes);
    const h = hujjatTekshir(r.bytes);
    const m = h.matnlar;
    expect(r.yetishmaydi).toBe(0);
    expect(r.faylNomi.endsWith('.xlsx')).toBe(true);
    for (const s of ['ДЕФЕКТНЫЙ АКТ', 'Адрес объекта:', 'Договор подряда:', 'г. Город, ул. Тестовая, 1', '№ 12, Договор А', 'ООО «Подрядчик А»', 'Выявленный дефект', 'Рекомендуемые работы', 'Ед. изм.', 'Кол-во', 'Вздутие и разрывы покрытия', 'Устройство стяжки', 'Комиссия в составе:', 'Заключение: Работы включить в смету ремонта.']) {
      expect(m.some((x) => x.includes(s)), s).toBe(true);
    }
    expect(m.some((x) => x.includes('Иванов И.И.') && x.includes('ООО «Заказчик А»'))).toBe(true);
    for (const rol of ['ЗАКАЗЧИК', 'ТЕХНАДЗОР', 'ПОДРЯДЧИК']) expect(m.some((x) => x.startsWith(rol + ':')), rol).toBe(true);
    // Narx / summa / normativ asos yo'q (ona shaklning «Основание», «Срок устранения» sarlavhalari ham chiqmaydi).
    expect(m.some((x) => /сум|цена|стоимост|Основание|Срок устранения/i.test(x))).toBe(false);
    expect(h.taqiqlangan).toEqual([]);
    expect(h.dollarFormulalar).toEqual([]);
    expect(h.varaqlar.every((v) => v.a4 && v.bittaEnli && v.printArea)).toBe(true);
  });

  it('«№ п/п» ustuni 1, 2, ... bilan to‘ladi (A15, A16)', () => {
    const k = katak(shablonYoz('nuqson_dalolatnoma', TOLIQ).bytes);
    const a = (ref: string) => k.find((x) => x.ref === ref);
    expect(a('A15')?.v ?? a('A15')?.matn).toBe('1');
    expect(a('A16')?.v ?? a('A16')?.matn).toBe('2');
  });

  it('hajm raqam sifatida (1-qator 120,5), birlik va tavsiya smetadagi qiymat', () => {
    const k = katak(shablonYoz('nuqson_dalolatnoma', TOLIQ).bytes);
    const raqamlar = k.filter((x) => x.v != null && x.matn == null).map((x) => Number(x.v));
    expect(raqamlar).toContain(120.5);
    expect(raqamlar).toContain(80);
    expect(k.some((x) => x.matn === 'м2')).toBe(true);
  });

  it('smeta nomi/birligi/hajmi — ishdanQator orqali; nuqson BO‘SH qoladi (o‘ylab topilmaydi)', () => {
    const ish = smetaIshlari(SMETA).find((i) => i.kod === 'Е1-1')!;
    const q = ishdanQator(ish);
    expect(q).toMatchObject({ qatorId: 2, kod: 'Е1-1', tavsiya: 'Разборка покрытий кровель', birlik: 'м2', hajm: 120.5, joy: 'Кровля', nuqson: '', izoh: '' });
  });
});

describe('Defekt akti: ma’lumot yetishmaydigan qatorlar', () => {
  const NOMA = kirish([
    { nom: 'Кровля', nuqson: 'Протечка', tavsiya: 'Разборка покрытий кровель', birlik: 'м2', hajm: 10 },
    { nom: 'Полы', nuqson: null, tavsiya: 'Устройство стяжки', birlik: null, hajm: null },
  ], { komissiya: [], zakazchik: null });

  it('nuqson/birlik/hajm noma‘lum — katak bo‘sh, 0 yoki taxmin emas; hujjatda «ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ» pozitsiya raqami bilan', () => {
    const r = shablonYoz('nuqson_dalolatnoma', NOMA);
    const h = hujjatTekshir(r.bytes);
    expect(r.yetishmaydi).toBeGreaterThan(0);
    expect(h.matnlar.some((x) => x.includes('ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ'))).toBe(true);
    expect(h.matnlar.some((x) => x.includes('не описан дефект в позициях: 2'))).toBe(true);
    expect(h.matnlar.some((x) => x.includes('не указаны ед. изм. или объём в позициях: 2'))).toBe(true);
    const sonlar = katak(r.bytes).filter((x) => x.v != null && x.matn == null).map((x) => Number(x.v));
    expect(sonlar).toContain(10);
    expect(sonlar).not.toContain(0);
  });

  it('toliqlik: komissiya yo‘q, buyurtmachi bo‘sh va qator tafsiloti ro‘yxatlanadi; narx/muddat talab qilinmaydi', () => {
    const nomlar = shablonToliqligi('nuqson_dalolatnoma', NOMA).map((y) => y.nom);
    expect(nomlar).toEqual(['Описание дефектов по позициям', 'Единица и объём по позициям', 'Комиссия']);
    expect(defektQatorYetishmaydi(NOMA)).toEqual([{ tartib: 2, nuqson: true, birlik: true, hajm: true }]);
    expect(shablonToliqligi('nuqson_dalolatnoma', TOLIQ)).toEqual([]);
  });

  it('hech bir qatorda nuqson yo‘q — «Выявленные дефекты» talab; bo‘sh ro‘yxat ham hujjat beradi', () => {
    expect(shablonToliqligi('nuqson_dalolatnoma', kirish([])).map((y) => y.nom)).toContain('Выявленные дефекты');
    const t = hujjatTekshir(shablonYoz('nuqson_dalolatnoma', kirish([])).bytes);
    expect(t.matnlar.some((x) => x.includes('ДЕФЕКТНЫЙ АКТ'))).toBe(true);
  });

  it('defektQatorlari: butunlay bo‘sh qator tushadi, bo‘sh matn null (0/«» emas)', () => {
    const q = defektQatorlari([bushQator(), { ...bushQator(), tavsiya: ' Ремонт ', hajm: null }]);
    expect(q).toEqual([{ nom: null, nuqson: null, tavsiya: 'Ремонт', birlik: null, hajm: null, izoh: null }]);
  });

  it('eski texnik nazorat shakli (defektQatorlar yo‘q) o‘zgarmagan: nuqsonlar va muddat majburiy', () => {
    const eski: ShablonKirish = { raqam: '6', sana: '2026-12-05', obyekt: 'Объект А', pudratchi: 'Подрядчик А', nuqsonlar: [] };
    expect(shablonToliqligi('nuqson_dalolatnoma', eski).map((y) => y.nom)).toEqual(['Выявленные дефекты', 'Срок устранения']);
  });

  it('reestrdagi tur/token kaliti o‘zgarmagan (yangi narx kaliti yo‘q)', () => {
    expect(HUJJAT_TURLARI.nuqson_dalolatnoma.tokenKalit).toBe('DEFEKT_VEDOMOST');
  });
});

describe('Defekt akti: smeta ishlari, xotira, qoralama', () => {
  it('faqat ish qatorlari (bl), bo‘lim nomi ota qatordan, smeta tartibida; resurs qatori kirmaydi', () => {
    const i = smetaIshlari(SMETA);
    expect(i.map((x) => x.kod)).toEqual(['Е1-1', 'Е1-2', 'Е2-1']);
    expect(i.map((x) => x.razdel)).toEqual(['Кровля', 'Кровля', 'Полы']);
    expect(i[1]).toMatchObject({ birlik: null, hajm: null });
  });

  const ombor = (): OmborLike & { m: Map<string, string> } => { const m = new Map<string, string>(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }; };

  it('avval yozilgan nuqson matni shu obyektda shu ish kodi uchun TAKLIF qilinadi (o‘zi qo‘yilmaydi), boshqa obyektda yo‘q', () => {
    const o = ombor();
    xotiraYoz(o, 1, 100, [{ ...bushQator(), kod: 'Е1-1', nuqson: ' Вздутие ', joy: 'Кровля' }, { ...bushQator(), kod: null, nuqson: 'kodsiz' }, { ...bushQator(), kod: 'Е1-2', nuqson: '  ' }]);
    const x = xotiraOl(o, 1, 100);
    expect(Object.keys(x)).toEqual(['Е1-1']);
    const yangi = { ...bushQator(), kod: 'Е1-1' };
    expect(yangi.nuqson).toBe('');
    expect(matnTakliflari(x, yangi)).toEqual({ nuqson: 'Вздутие', joy: 'Кровля' });
    expect(matnTakliflari(x, { kod: 'Е1-1', nuqson: 'Вздутие' })).toBeNull();
    expect(matnTakliflari(xotiraOl(o, 1, 101), yangi)).toBeNull();
    expect(matnTakliflari(xotiraOl(o, 2, 100), yangi)).toBeNull();
  });

  it('qoralama obyekt bo‘yicha saqlanadi va qaytadi; buzilgan yozuv jim e‘tiborsiz', () => {
    const o = ombor();
    const q = ishdanQator(smetaIshlari(SMETA)[0]);
    qoralamaYoz(o, 1, 100, { qatorlar: [{ ...q, nuqson: 'X' }] });
    expect(qoralamaOl(o, 1, 100)?.qatorlar[0]).toMatchObject({ kod: 'Е1-1', nuqson: 'X' });
    expect(qoralamaOl(o, 1, 101)).toBeNull();
    o.m.set('defekt-qoralama:1:5', '{buzuq');
    expect(qoralamaOl(o, 1, 5)).toBeNull();
  });

  it('komissiya reestrdan: FIO bor a‘zo to‘ldiriladi, FIO yo‘q a‘zoning nomi bo‘sh (to‘ldirilmagan), bo‘sh rol tushadi', () => {
    const imz = (rol: string, e: { tashkilot?: string; lavozim?: string; fio?: string } | null) => ({ rol, effektiv: e }) as never;
    const k = komissiyaReestrdan([imz('zakazchik', { tashkilot: 'ООО А', fio: 'Иванов И.И.', lavozim: 'Директор' }), imz('texnadzor', { tashkilot: 'ООО Н' }), imz('pudratchi', null)]);
    expect(k).toEqual([{ nom: 'Иванов И.И.', lavozim: 'Директор', tashkilot: 'ООО А' }, { nom: '', lavozim: 'Технический надзор', tashkilot: 'ООО Н' }]);
  });
});
