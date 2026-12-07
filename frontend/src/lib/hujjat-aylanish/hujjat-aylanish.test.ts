import { describe, expect, it } from 'vitest';
import { hujjatTekshir } from '../hujjat-yozuvchi';
import { navbatdagiQadam, qarorQollash, qaytaYuborish, egasiAmallari, menQarorChiqaraman, STANDART_ZANJIRLAR, type ZanjirModel } from './zanjir';
import { shablonToliqligi, SHABLON_TURLARI, type ShablonKirish } from './toliqlik';
import { chetlanishFoiz, shablonYoz, takliflarMinimumi } from './shablon';
import { namunaQatori, nuqsonQatori, sonOl, taklifQatori } from './kiritma';

// Sintetik ma'lumot: haqiqiy nom, summa yoki INN yo'q.
const zanjir = (): ZanjirModel => ({
  holat: 'jarayonda', meniki: false,
  qadamlar: [{ tartib: 1, holat: 'navbat', men: true }, { tartib: 2, holat: 'kutilmoqda', men: false }],
});

describe('tasdiq zanjiri holat mashinasi', () => {
  it('tasdiqlash navbatni keyingi qadamga o‘tkazadi, oxirgisida yakunlaydi', () => {
    const a = qarorQollash(zanjir(), 'tasdiqlash');
    expect(a.ok && a.zanjir.holat).toBe('jarayonda');
    expect(a.ok && a.zanjir.qadamlar.map((q) => q.holat)).toEqual(['tasdiqlandi', 'navbat']);
    const z2: ZanjirModel = a.ok ? { ...a.zanjir, qadamlar: a.zanjir.qadamlar.map((q) => ({ ...q, men: true })) } : zanjir();
    const b = qarorQollash(z2, 'tasdiqlash');
    expect(b.ok && b.zanjir.holat).toBe('tasdiqlandi');
    expect(navbatdagiQadam(b.ok ? b.zanjir : zanjir())).toBeNull();
  });
  it('rad va qaytarishda izoh majburiy; rad yakuniy, qaytarish qayta yuborishga olib keladi', () => {
    expect(qarorQollash(zanjir(), 'rad', ' ')).toEqual({ ok: false, code: 'IZOH_KERAK' });
    expect(qarorQollash(zanjir(), 'qaytarish', 'xx')).toEqual({ ok: false, code: 'IZOH_KERAK' });
    const rad = qarorQollash(zanjir(), 'rad', 'Mos emas');
    expect(rad.ok && rad.zanjir.holat).toBe('rad');
    const q = qarorQollash(zanjir(), 'qaytarish', 'Sana yo‘q');
    expect(q.ok && q.zanjir.holat).toBe('qaytarildi');
    const qayta = qaytaYuborish(q.ok ? { ...q.zanjir, meniki: true } : zanjir());
    expect(qayta?.holat).toBe('jarayonda');
    expect(qayta?.qadamlar.map((x) => x.holat)).toEqual(['navbat', 'kutilmoqda']);
  });
  it('navbatsiz kishi qaror chiqara olmaydi; yakuniy zanjir qayta ochilmaydi', () => {
    const z = zanjir();
    expect(menQarorChiqaraman({ ...z, qadamlar: [{ ...z.qadamlar[0], men: false }, z.qadamlar[1]] })).toBe(false);
    expect(qarorQollash({ ...z, holat: 'tasdiqlandi' }, 'tasdiqlash')).toEqual({ ok: false, code: 'NAVBAT_EMAS' });
    expect(qaytaYuborish({ ...z, holat: 'rad' })).toBeNull();
    expect(egasiAmallari({ ...z, meniki: true, holat: 'qaytarildi' })).toEqual({ qayta: true, bekor: true });
    expect(egasiAmallari({ ...z, meniki: true, holat: 'tasdiqlandi' })).toEqual({ qayta: false, bekor: false });
  });
});

const TOLIQ: Record<string, ShablonKirish> = {
  lab_protokol: { raqam: '1', sana: '2026-11-04', obyekt: 'Объект А', laboratoriya: 'Лаборатория А', sinovTuri: 'Прочность бетона', normativ: 'ГОСТ 10180', xulosa: 'Соответствует',
    korsatkichlar: [{ nom: 'Прочность на сжатие', birlik: 'МПа', talab: '≥ 25', natija: '27,4', xulosa: 'соотв.' }] },
  akt_osvidetelstvovaniya: { raqam: '2', sana: '2026-11-04', obyekt: 'Объект А', ishNomi: 'Армирование фундамента', loyiha: 'Шифр 01-КЖ', ishTavsifi: 'Армирование выполнено', xulosa: 'Разрешается бетонирование' },
  predpisaniya: { raqam: '3', sana: '2026-11-04', obyekt: 'Объект А', pudratchi: 'Подрядчик А', muddat: '2026-11-10', normativ: 'ШНК 3.03.01', nuqsonlar: [{ matn: 'Защитный слой меньше проектного', joy: 'ось 1–3' }] },
  soprovod_xat: { raqam: '4', sana: '2026-11-04', qabulQiluvchi: 'Заказчик А', mavzu: 'Передача исполнительной документации', ilovalar: [{ nom: 'АОСР № 1', varaqlar: 3 }] },
  yakuniy_qabul: { raqam: '5', sana: '2026-12-05', obyekt: 'Объект А', zakazchik: 'Заказчик А', pudratchi: 'Генподрядчик А', shartnoma: '№ 1 от 01.01.2026', ishBoshlanishi: '2026-01-10', ishTugashi: '2026-11-30',
    komissiya: [{ nom: 'Иванов И.И.', lavozim: 'Председатель', tashkilot: 'Заказчик А' }], qabulQarori: 'qabul' },
  nuqson_dalolatnoma: { raqam: '6', sana: '2026-12-05', obyekt: 'Объект А', pudratchi: 'Подрядчик А', muddat: '2026-12-20', nuqsonlar: [{ matn: 'Трещины в стяжке пола', joy: 'кв. 12' }] },
  namuna_akti: { raqam: '7', sana: '2026-12-05', obyekt: 'Объект А', laboratoriya: 'Лаборатория А', konstruksiya: 'Плита перекрытия, оси 1–4/А–В, отм. +3.000', marka: 'B25',
    normativ: 'ГОСТ 10180-2012', yetkazuvchi: 'БСЗ А', betonHajmi: '42', namunalar: [{ seriya: '7-1', soni: 6, joy: 'ось 2/Б' }] },
  taklif_solishtirma: { raqam: '8', sana: '2026-12-05', obyekt: 'Объект А', mavzu: 'Устройство кровли', golib: 'ООО Б',
    takliflar: [{ ishtirokchi: 'ООО А', summa: 120_000_000 }, { ishtirokchi: 'ООО Б', summa: 100_000_000, muddat: '45 дней' }] },
};

describe('shablon to‘liqligi', () => {
  it('to‘liq kirishda yetishmagan maydon yo‘q', () => {
    for (const tur of SHABLON_TURLARI) expect(shablonToliqligi(tur, TOLIQ[tur]), tur).toEqual([]);
  });
  it('bo‘sh kirishda majburiy maydonlar sanaladi, o‘ylab topilmaydi', () => {
    for (const tur of SHABLON_TURLARI) expect(shablonToliqligi(tur, {}).length, tur).toBeGreaterThanOrEqual(4);
  });
  it('predpisaniyada muddat har nuqsonda bo‘lsa umumiy muddat shart emas', () => {
    const k: ShablonKirish = { ...TOLIQ.predpisaniya, muddat: null, nuqsonlar: [{ matn: 'A', muddat: '2026-11-10' }] };
    expect(shablonToliqligi('predpisaniya', k).map((y) => y.nom)).not.toContain('Срок устранения');
    expect(shablonToliqligi('predpisaniya', { ...k, nuqsonlar: [{ matn: 'A' }] }).map((y) => y.nom)).toContain('Срок устранения');
  });
});

describe('yakuniy_qabul (KS-11 turidagi akt)', () => {
  it('qabul qilinmasa nuqsonlar ro‘yxati majburiy; qaror tanlanmasa — yetishmaydi', () => {
    expect(shablonToliqligi('yakuniy_qabul', { ...TOLIQ.yakuniy_qabul, qabulQarori: 'qabul_emas' }).map((y) => y.nom)).toEqual(['Перечень недоделок']);
    expect(shablonToliqligi('yakuniy_qabul', { ...TOLIQ.yakuniy_qabul, qabulQarori: null }).map((y) => y.nom)).toEqual(['Решение комиссии']);
  });
  it('akt matni ruscha: qaror, nuqsonlar va 5 imzo roli', () => {
    const r = shablonYoz('yakuniy_qabul', { ...TOLIQ.yakuniy_qabul, qabulQarori: 'qabul_emas', nuqsonlar: [{ matn: 'Не завершено благоустройство', joy: 'двор' }] });
    expect(r.yetishmaydi).toBe(0);
    const t = hujjatTekshir(r.bytes);
    expect(t.matnlar.some((x) => x.includes('объект не принят в эксплуатацию'))).toBe(true);
    expect(t.matnlar.some((x) => x.includes('Не завершено благоустройство'))).toBe(true);
    for (const rol of ['ЗАКАЗЧИК', 'ПОДРЯДЧИК', 'ТЕХНАДЗОР', 'ПРОЕКТИРОВЩИК', 'ЭКСПЛУАТИРУЮЩАЯ ОРГАНИЗАЦИЯ']) expect(t.matnlar.some((x) => x.startsWith(rol + ':')), rol).toBe(true);
    expect(JSON.stringify(t.matnlar)).not.toMatch(/юридическ|qonuniy/i);
  });
  it('standart zanjir: pudratchi → texnadzor → buyurtmachi', () => { expect(STANDART_ZANJIRLAR.yakuniy_qabul).toEqual(['pudratchi', 'texnadzor', 'buyurtmachi']); });
});

describe('shablon hujjatlari (hujjat-yozuvchi standarti)', () => {
  for (const tur of SHABLON_TURLARI) {
    it(`${tur}: A4, texnik matn yo'q, imzo bloki bor`, () => {
      const kirish = { ...TOLIQ[tur], nuqsonlar: tur === 'predpisaniya' ? [{ matn: 'Защитный слой меньше проектного', joy: 'ось 1–3' }] : TOLIQ[tur].nuqsonlar };
      const r = shablonYoz(tur, kirish);
      expect(r.yetishmaydi).toBe(0);
      expect(r.faylNomi.endsWith('.xlsx')).toBe(true);
      const t = hujjatTekshir(r.bytes);
      expect(t.taqiqlangan).toEqual([]);
      expect(t.dollarFormulalar).toEqual([]);
      expect(t.varaqlar.every((v) => v.a4 && v.bittaEnli && v.printArea)).toBe(true);
      expect(t.matnlar.some((x) => x.includes('подпись'))).toBe(true);
    });
  }
  it('yetishmagan maydonlar hujjatda «ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ» sifatida chiqadi', () => {
    const r = shablonYoz('lab_protokol', { obyekt: 'Объект А' });
    expect(r.yetishmaydi).toBeGreaterThan(0);
    expect(hujjatTekshir(r.bytes).matnlar.some((x) => x.includes('ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ'))).toBe(true);
  });
});

describe('nazorat hujjatlari: nuqson dalolatnomasi, namuna akti, takliflar solishtirmasi', () => {
  it('nuqson dalolatnomasi: nuqsonlar va muddat majburiy; 3 imzo (buyurtmachi, texnadzor, pudratchi)', () => {
    expect(shablonToliqligi('nuqson_dalolatnoma', { ...TOLIQ.nuqson_dalolatnoma, nuqsonlar: [] }).map((y) => y.nom)).toEqual(['Выявленные дефекты']);
    expect(shablonToliqligi('nuqson_dalolatnoma', { ...TOLIQ.nuqson_dalolatnoma, nuqsonlar: [], muddat: null }).map((y) => y.nom)).toEqual(['Выявленные дефекты', 'Срок устранения']);
    const t = hujjatTekshir(shablonYoz('nuqson_dalolatnoma', TOLIQ.nuqson_dalolatnoma).bytes);
    expect(t.matnlar.some((x) => x.includes('ДЕФЕКТНЫЙ АКТ'))).toBe(true);
    expect(t.matnlar.some((x) => x.includes('Трещины в стяжке пола'))).toBe(true);
    for (const rol of ['ЗАКАЗЧИК', 'ТЕХНАДЗОР', 'ПОДРЯДЧИК']) expect(t.matnlar.some((x) => x.startsWith(rol + ':')), rol).toBe(true);
  });

  it('namuna akti: soni noma’lum seriya hisobga olinmaydi; laboratoriya imzo qo‘yadi', () => {
    expect(shablonToliqligi('namuna_akti', { ...TOLIQ.namuna_akti, namunalar: [{ seriya: '7-1', soni: null }] }).map((y) => y.nom)).toEqual(['Образцы']);
    const t = hujjatTekshir(shablonYoz('namuna_akti', TOLIQ.namuna_akti).bytes);
    expect(t.matnlar.some((x) => x.includes('АКТ ОТБОРА ОБРАЗЦОВ БЕТОНА'))).toBe(true);
    expect(t.matnlar.some((x) => x.startsWith('ЛАБОРАТОРИЯ:') && x.includes('Лаборатория А'))).toBe(true);
  });

  it('takliflar: kamida 2 ta summali taklif; g‘olib ishtirokchilardan bo‘lishi shart', () => {
    expect(shablonToliqligi('taklif_solishtirma', { ...TOLIQ.taklif_solishtirma, takliflar: [{ ishtirokchi: 'ООО А', summa: 1 }, { ishtirokchi: 'ООО Б', summa: null }], golib: 'ООО А' }).map((y) => y.nom)).toEqual(['Предложения']);
    expect(shablonToliqligi('taklif_solishtirma', { ...TOLIQ.taklif_solishtirma, golib: 'ООО В' }).map((y) => y.sabab)).toEqual(['победитель не из числа участников']);
    expect(shablonToliqligi('taklif_solishtirma', { ...TOLIQ.taklif_solishtirma, golib: ' ооо б ' })).toEqual([]);
  });

  it('minimaldan chetlanish: kiritilgan summadan hisoblanadi, noma’lum — null (0 emas)', () => {
    const min = takliflarMinimumi([{ summa: 120 }, { summa: 100 }, { summa: null }, { summa: -5 }]);
    expect(min).toBe(100);
    expect(chetlanishFoiz(120, min)).toBe(20);
    expect(chetlanishFoiz(100, min)).toBe(0);
    expect(chetlanishFoiz(null, min)).toBeNull();
    expect(chetlanishFoiz(120, null)).toBeNull();
    expect(takliflarMinimumi([])).toBeNull();
  });

  it('standart zanjirlar', () => {
    expect(STANDART_ZANJIRLAR.nuqson_dalolatnoma).toEqual(['pudratchi', 'buyurtmachi']);
    expect(STANDART_ZANJIRLAR.namuna_akti).toEqual(['texnadzor', 'laboratoriya']);
    expect(STANDART_ZANJIRLAR.taklif_solishtirma).toBeUndefined(); // ichki hujjat: tomonlar zanjiri yo'q
  });
});

describe('forma qatorlarini o‘qish (kiritma)', () => {
  it('son: bo‘shliq va vergul kasr; son emas — null', () => {
    expect(sonOl('1 250 000,50')).toBe(1250000.5);
    expect(sonOl('')).toBeNull();
    expect(sonOl('bir million')).toBeNull();
  });
  it('taklif, namuna va nuqson qatorlari «;» bilan', () => {
    expect(taklifQatori('ООО А; 1 200 000,5; 45 дней; 2 года')).toEqual({ ishtirokchi: 'ООО А', summa: 1200000.5, muddat: '45 дней', kafolat: '2 года', izoh: null });
    expect(taklifQatori('ООО Б')).toEqual({ ishtirokchi: 'ООО Б', summa: null, muddat: null, kafolat: null, izoh: null });
    expect(namunaQatori('7-1; 6; ось 2/Б')).toEqual({ seriya: '7-1', soni: 6, joy: 'ось 2/Б', izoh: null });
    expect(nuqsonQatori('Трещины; кв. 12')).toEqual({ matn: 'Трещины', joy: 'кв. 12' });
  });
});
