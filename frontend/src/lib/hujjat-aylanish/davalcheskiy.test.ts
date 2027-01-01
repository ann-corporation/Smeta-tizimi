import { describe, expect, it } from 'vitest';
import { hujjatTekshir } from '../hujjat-yozuvchi';
import { HUJJAT_TURLARI } from '../hujjat-dvigatel/reestr';
import { m29Hisobla, type M29Kirish, type M29SmetaQator } from '../m29';
import { davalcheskiyYoz } from './davalcheskiy-hujjat';
import { birlikJami, davEskiTanlov, davalcheskiyQatorlari, davalcheskiyToliqligi, davrOxiri, smetaMateriallari, type DavKirish } from './davalcheskiy';
import type { OmborLike } from './defekt';

// Sintetik ma'lumot: haqiqiy nom, narx, STIR yo'q. Narx har qatorda null — bu hujjatlarda narx kerak emas.
const q = (o: Partial<M29SmetaQator> & { id: number }): M29SmetaQator => ({ ota_id: null, tur: 'bl', kod: null, nom: null, birlik: null, hajm: null, narx: null, norma: null, kat: null, ...o });
const SMETA: M29SmetaQator[] = [
  q({ id: 10, tur: 'bl', kod: 'Е1', nom: 'Устройство стяжки', birlik: 'м2', hajm: 100 }),
  q({ id: 11, ota_id: 10, tur: 'rs', nom: 'Цемент М400', birlik: 'т', hajm: 50, norma: 0.5, kat: 'МАТ' }),
  q({ id: 12, ota_id: 15, tur: 'rs', nom: 'Арматура А500', birlik: 'т', hajm: 5, norma: 0.05, kat: 'МАТ' }),
  q({ id: 13, ota_id: 15, tur: 'mat', nom: 'Песок', birlik: 'м3', hajm: 10, norma: 0.1 }),
  q({ id: 14, ota_id: 10, tur: 'rs', nom: 'Рабочие-строители', birlik: 'чел.-ч', hajm: 400, kat: 'ЧЕЛ' }),
  q({ id: 15, tur: 'bl', kod: 'Е2', nom: 'Окраска', birlik: 'м2', hajm: 10 }),
  q({ id: 16, ota_id: 15, tur: 'mat', nom: 'Цемент М400', birlik: 'т', hajm: 2, norma: 0.2 }),
];
const KIRISH: M29Kirish = {
  smeta: SMETA,
  f2: [{ qator_id: 10, oy: '2026-11-01', hajm: 60, akt_holat: 'tasdiqlangan' }],
  sklad: [
    { operatsiya: 'prixod', sana: '2026-10-05', nomi: 'Цемент М400', birligi: 'т', obyomi: 45 },
    { operatsiya: 'rasxod', sana: '2026-11-10', nomi: 'Цемент М400', birligi: 'т', obyomi: 20 },
    { operatsiya: 'prixod', sana: '2026-10-06', nomi: 'Арматура А500', birligi: 'т', obyomi: 3 },
  ],
  kochirish: [],
  // Kirimdagi belgi: shu uch kirimni buyurtmachi bergan (qum kirimining miqdori yozilmagan).
  buyurtmachi: [
    { sana: '2026-10-05', nomi: 'Цемент М400', birligi: 'т', miqdor: 45 }, { sana: '2026-10-06', nomi: 'Арматура А500', birligi: 'т', miqdor: 3 }, { sana: '2026-10-07', nomi: 'Песок', birligi: 'м3', miqdor: null },
  ],
};
const natija = m29Hisobla(KIRISH, '2026-11');
const royxat = smetaMateriallari(SMETA);
const QATORLAR = davalcheskiyQatorlari(royxat, natija);
const qator = (nom: string) => QATORLAR.find((x) => x.nom === nom)!;

const kirish = (oz: Partial<DavKirish> = {}): DavKirish => ({
  raqam: '5', sana: '2026-12-20', obyekt: 'Объект А', manzil: 'г. Город, ул. Тестовая, 1', shartnoma: '№ 12, Договор А',
  zakazchik: 'ООО «Заказчик А»', pudratchi: 'ООО «Подрядчик А»', texnadzor: 'ООО «Надзор А»', davr: '2026-11', qatorlar: QATORLAR, ...oz,
});
const katak = (bytes: Uint8Array) => hujjatTekshir(bytes).varaqlar.flatMap((v) => v.kataklar);
/** Material nomi turgan qatorning katagi (ustun harfi bo'yicha) — fayldan QAYTA o'qiladi. */
function qatorKataklari(bytes: Uint8Array, nom: string) {
  const k = katak(bytes);
  const nomKatak = k.find((x) => x.matn === nom);
  if (!nomKatak) throw new Error(`qator topilmadi: ${nom}`);
  const r = nomKatak.ref.replace(/^[A-Z]+/, '');
  return (harf: string) => k.find((x) => x.ref === `${harf}${r}`);
}
const son = (x: { v?: unknown; matn?: unknown } | undefined) => (x?.v != null && x.matn == null ? Number(x.v) : null);

describe('давальческие: smeta materiallari va miqdorlar (m29 hisobidan, yangi formulasiz)', () => {
  it('smetadan faqat material/uskuna resurslari (ЧЕЛ/МАШ, ish qatori kirmaydi); bir xil nom+birlik yig‘iladi; narxsiz', () => {
    expect(royxat.map((x) => [x.nom, x.birlik, x.smeta])).toEqual([['Арматура А500', 'т', 5], ['Песок', 'м3', 10], ['Цемент М400', 'т', 52]]);
    expect(Object.keys(royxat[0])).not.toContain('narx');
  });

  it('kirim/norma/fakt/qoldiq/farq M-29 natijasidagi qiymatlar bilan bir xil', () => {
    const m = natija.guruhlar.flatMap((g) => g.materiallar).find((x) => x.nom === 'Цемент М400')!;
    expect(qator('Цемент М400')).toMatchObject({ smeta: 52, qabul: m.kirimJami, norma: m.normaJami, fakt: m.faktJami, qoldiq: m.skladQoldiq, farq: m.farqJami });
    expect(qator('Цемент М400')).toMatchObject({ qabul: 45, norma: 30, fakt: 20, qoldiq: 25, farq: -10 });
  });

  it('noma‘lum miqdor null (0 emas): F2 yo‘q — norma va farq; ombor yo‘q — kirim/fakt/qoldiq', () => {
    expect(qator('Арматура А500')).toMatchObject({ qabul: 3, norma: null, farq: null, qoldiq: 3 });
    expect(qator('Песок')).toMatchObject({ smeta: 10, qabul: null, norma: null, fakt: null, qoldiq: null, farq: null });
  });

  it('natija yo‘q (M-29 o‘qilmadi) — hamma miqdor null', () => {
    const q0 = davalcheskiyQatorlari(royxat, null);
    expect(q0.every((x) => x.qabul == null && x.norma == null && x.fakt == null && x.qoldiq == null && x.farq == null)).toBe(true);
  });

  it('faqat kirimida «buyurtmachi bergan» belgisi bor materiallar hujjatga tushadi; belgisiz — hech narsa', () => {
    const faqat = davalcheskiyQatorlari(royxat, m29Hisobla({ ...KIRISH, buyurtmachi: [KIRISH.buyurtmachi![0]] }, '2026-11'));
    expect(faqat.map((x) => x.nom)).toEqual(['Цемент М400']);
    expect(davalcheskiyQatorlari(royxat, m29Hisobla({ ...KIRISH, buyurtmachi: [] }, '2026-11'))).toEqual([]);
  });

  it('pudratchining shu materiali ham kelgan: qabul aniq, sarf/qoldiq/farq noma‘lum (taxmin qilinmaydi), sababi hujjatda', () => {
    const k = davalcheskiyQatorlari(royxat, m29Hisobla({ ...KIRISH, buyurtmachi: [{ sana: '2026-10-05', nomi: 'Цемент М400', birligi: 'т', miqdor: 30 }] }, '2026-11'));
    expect(k).toEqual([expect.objectContaining({ nom: 'Цемент М400', qabul: 30, norma: 30, fakt: null, qoldiq: null, farq: null, aralash: true })]);
    const y = davalcheskiyToliqligi('hisobot', kirish({ qatorlar: k }));
    expect(y.map((x) => x.nom)).toEqual(['Чей материал израсходован']);
  });

  it('smetada yo‘q material ham yo‘qolmaydi (smeta miqdori noma‘lum)', () => {
    const k = davalcheskiyQatorlari(royxat, m29Hisobla({ ...KIRISH, sklad: [...KIRISH.sklad, { operatsiya: 'prixod', sana: '2026-10-08', nomi: 'Плитка', birligi: 'м2', obyomi: 7 }], buyurtmachi: [{ sana: '2026-10-08', nomi: 'Плитка', birligi: 'м2', miqdor: 7 }] }, '2026-11'));
    expect(k).toEqual([expect.objectContaining({ nom: 'Плитка', birlik: 'м2', smeta: null, qabul: 7, norma: null, farq: null })]);
  });

  it('birlik bo‘yicha jami: hammasi ma‘lum bo‘lsa yig‘indi, bittasi noma‘lum bo‘lsa null; birliklar aralashmaydi', () => {
    const j = birlikJami(QATORLAR, ['smeta', 'qabul', 'norma']);
    const t = j.find((x) => x.birlik === 'т')!;
    expect(t.qiymat.smeta).toBe(57);
    expect(t.qiymat.qabul).toBe(48);
    expect(t.qiymat.norma).toBeNull();
    expect(j.find((x) => x.birlik === 'м3')!.qiymat.qabul).toBeNull();
    expect(j).toHaveLength(2);
  });

  it('davr oxiri va avvalgi brauzer tanlovi (faqat o‘qiladi; buzilgan yozuv jim e‘tiborsiz)', () => {
    expect(davrOxiri('2026-02')).toBe('28.02.2026');
    expect(davrOxiri('')).toBeNull();
    const m = new Map<string, string>();
    const ombor: OmborLike = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
    ombor.setItem('davalcheskiy-qoralama:1:100', JSON.stringify({ tanlangan: ['a||т', 5] }));
    expect([...davEskiTanlov(ombor, 1, 100)]).toEqual(['a||т']);
    expect(davEskiTanlov(ombor, 1, 101).size).toBe(0);
    m.set('davalcheskiy-qoralama:1:5', '{buzuq');
    expect(davEskiTanlov(ombor, 1, 5).size).toBe(0);
  });

  it('M-29 token kaliti mavjud kalit; yangi narx kaliti qo‘shilmagan', () => {
    expect(HUJJAT_TURLARI.m29.tokenKalit).toBe('M-29');
  });
});

describe('давальческие: Excel (fayldan qayta o‘qiladi)', () => {
  it('hisobot: sarlavha, titul, ustunlar, raqamlar, bo‘sh kataklar va birlik jami; narx yo‘q', () => {
    const r = davalcheskiyYoz('hisobot', kirish());
    const h = hujjatTekshir(r.bytes);
    for (const s of ['ОТЧЁТ ОБ ИСПОЛЬЗОВАНИИ ДАВАЛЬЧЕСКИХ МАТЕРИАЛОВ', 'Заказчик:', 'ООО «Заказчик А»', 'Договор подряда:', '№ 12, Договор А', 'с начала работ по 30.11.2026 включительно',
      'Получено от заказчика', 'Остаток к возврату заказчику', 'Отклонение (факт − норма)', 'Итого, т']) {
      expect(h.matnlar.some((x) => x.includes(s)), s).toBe(true);
    }
    for (const rol of ['ПОДРЯДЧИК', 'ЗАКАЗЧИК', 'ТЕХНАДЗОР']) expect(h.matnlar.some((x) => x.startsWith(rol + ':')), rol).toBe(true);
    expect(h.matnlar.some((x) => /сум|цена|стоимост|НДС|руб/i.test(x))).toBe(false);
    expect(h.taqiqlangan).toEqual([]);
    expect(h.varaqlar.every((v) => v.a4 && v.bittaEnli && v.printArea)).toBe(true);
    // Цемент: D qabul, E norma, F fakt, G qoldiq, H farq (manfiy = tejash).
    const s = qatorKataklari(r.bytes, 'Цемент М400');
    expect([son(s('D')), son(s('E')), son(s('F')), son(s('G')), son(s('H'))]).toEqual([45, 30, 20, 25, -10]);
    // Арматура: norma va farq noma'lum — katak bo'sh (0 emas); песок — hammasi bo'sh.
    const a = qatorKataklari(r.bytes, 'Арматура А500');
    expect([son(a('D')), son(a('E')), son(a('G'))]).toEqual([3, null, 3]);
    expect(a('E')?.v ?? null).toBeNull(); expect(a('H')?.v ?? null).toBeNull();
    const p = qatorKataklari(r.bytes, 'Песок');
    for (const c of ['D', 'E', 'F', 'G', 'H']) expect(p(c)?.v ?? null, c).toBeNull();
    // Jami «т»: kirim 45+3=48 ma'lum; norma 30+noma'lum — jami bo'sh.
    const jt = qatorKataklari(r.bytes, 'Итого, т');
    expect(son(jt('D'))).toBe(48);
    expect(jt('E')?.v ?? null).toBeNull();
    expect(son(jt('G'))).toBe(28);
    // Noma'lum katakda 0 yo'q. Арматура: kirim bor, chiqim yozilmagan → fakt noma'lum (bo'sh), «sarflanmagan» (0) emas.
    expect(a('F')?.v ?? null).toBeNull();
    expect(katak(r.bytes).filter((x) => x.v != null && x.matn == null && Number(x.v) === 0)).toHaveLength(0);
  });

  it('qabul akti: ustunlar, qabul miqdori, smeta miqdori, imzolar (ЗАКАЗЧИК/ПОДРЯДЧИК), ma‘lumot yetishmasa diqqat bloki', () => {
    const r = davalcheskiyYoz('qabul', kirish());
    const h = hujjatTekshir(r.bytes);
    for (const s of ['АКТ ПРИЁМА-ПЕРЕДАЧИ ДАВАЛЬЧЕСКИХ МАТЕРИАЛОВ', 'Количество по смете', 'Принято от заказчика (по данным склада)', 'Заказчик передал, а Подрядчик принял']) {
      expect(h.matnlar.some((x) => x.includes(s)), s).toBe(true);
    }
    for (const rol of ['ЗАКАЗЧИК', 'ПОДРЯДЧИК']) expect(h.matnlar.some((x) => x.startsWith(rol + ':')), rol).toBe(true);
    expect(h.matnlar.some((x) => x.startsWith('ТЕХНАДЗОР:'))).toBe(false);
    const s = qatorKataklari(r.bytes, 'Цемент М400');
    expect([son(s('D')), son(s('E'))]).toEqual([52, 45]);
    const p = qatorKataklari(r.bytes, 'Песок');
    expect(son(p('D'))).toBe(10);
    expect(p('E')?.v ?? null).toBeNull();
    expect(r.yetishmaydi).toBe(1);
    expect(h.matnlar.some((x) => x.includes('ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ'))).toBe(true);
    expect(h.matnlar.some((x) => x.includes('нет данных склада о поступлении в позициях: 2'))).toBe(true);
    expect(h.dollarFormulalar).toEqual([]);
  });
});

describe('давальческие: ma‘lumot yetishmaydigan holatlar', () => {
  it('hech narsa kiritilmagan: tomonlar, shartnoma, davr, material — hammasi sanaladi', () => {
    const nomlar = davalcheskiyToliqligi('hisobot', { qatorlar: [] }).map((y) => y.nom);
    expect(nomlar).toEqual(expect.arrayContaining(['Номер документа', 'Дата', 'Объект', 'Заказчик', 'Подрядчик', 'Договор', 'Период', 'Материалы']));
  });

  it('hisobotda norma/fakt noma‘lum pozitsiya raqami bilan; to‘liq ma‘lumotda bo‘sh ro‘yxat', () => {
    const y = davalcheskiyToliqligi('hisobot', kirish());
    expect(y.find((x) => x.nom === 'Расход по норме по позициям')?.sabab).toContain('в позициях: 1, 2');
    expect(y.find((x) => x.nom === 'Фактический расход по позициям')?.sabab).toContain('в позициях: 1'); // faqat kirim bor
    const toliq = [{ kalit: 'a', nom: 'Цемент', birlik: 'т', smeta: 1, qabul: 1, norma: 1, fakt: 1, qoldiq: 0, farq: 0 }];
    expect(davalcheskiyToliqligi('hisobot', kirish({ qatorlar: toliq }))).toEqual([]);
    expect(davalcheskiyToliqligi('qabul', kirish({ qatorlar: toliq }))).toEqual([]);
  });

  it('material tanlanmagan bo‘lsa ham hujjat chiqadi (bo‘sh jadval), tanlanmagan material haqida diqqat', () => {
    const r = davalcheskiyYoz('qabul', kirish({ qatorlar: [] }));
    const h = hujjatTekshir(r.bytes);
    expect(h.matnlar.some((x) => x.includes('ни одно поступление не отмечено как материал заказчика'))).toBe(true);
  });

  it('birligi noma‘lum material alohida «ед. изм. не указана» guruhida', () => {
    const j = birlikJami([{ kalit: 'x', nom: 'Х', birlik: null, smeta: 2, qabul: 1, norma: null, fakt: null, qoldiq: null, farq: null }], ['smeta']);
    expect(j).toEqual([{ birlik: null, soni: 1, qiymat: expect.objectContaining({ smeta: 2 }) }]);
  });
});
