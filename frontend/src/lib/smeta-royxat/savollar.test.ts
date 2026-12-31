import { describe, expect, it } from 'vitest';
import type { AiKatalog } from '../smeta-ai/worker';
import { hajmSavolMatni, izohKutadi, qatorHolati, royxatMosla } from './moslash';
import { royxatQatorlardan } from './oqish-jadval';
import { hajmTasdiqla, hajmYakkaTasdiq, ichidaJavobi, izohJavobi, normaTasdiqla, qarorlar, savollar, ustunJavobi } from './savollar';
import type { Xom } from './oqish-katak';
import type { RoyxatQatori } from './turlar';

/** Norma tanlovi shart emas: hamma qatorga bitta ishonchsiz norma beriladi. */
const katalog = {} as AiKatalog;
const norma = { id: 'n1', kod: 'Е1-1', nom: 'НОРМА', birlik: null, ishonch: 0.6 };
const mosla = (rows: Xom[][]): Promise<RoyxatQatori[]> => royxatMosla(royxatQatorlardan([{ nom: 'Лист1', rows }], { fayl: 'x', tur: 'excel' }).ishlar, katalog, { mosla: async l => l.map(() => ({ holat: 'NOMZODLAR', nomzodlar: [norma], avto: null }) as never) }, null);
const hajmlar = (l: readonly RoyxatQatori[]) => l.map(q => q.niyat.hajm?.qiymat ?? null);

describe('hajm savollari ustun va birlik bo‘yicha guruhlanadi', () => {
  it('oddiy ro‘yxat: har birlikka bitta guruh, har qatorning asl yozuvi o‘qilgan hajm yonida, tasdiqdan keyin savol qolmaydi', async () => {
    const q = await mosla([['№', 'Наименование', 'Ед.', 'Кол-во'], [1, 'Штукатурка стен', '100 м2', '3,4'], [2, 'Окраска потолка', '100 м2', 12], [3, 'Обои', '100 м2', 0.5], [4, 'Кладка стен', 'м3', 7]]);
    const s = savollar(q);
    expect(s.hajm.map(g => [g.ustun, g.birlik, g.olchov, g.koef, g.qatorlar.length])).toEqual([['Кол-во', '100 м2', 'м2', '100', 3], ['Кол-во', 'м3', 'м3', '1', 1]]);
    expect(s.hajm[0].qatorlar.map(x => [x.ish.asl?.hajm, x.niyat.hajm?.qiymat])).toEqual([['3,4', '340'], ['12', '1200'], ['0.5', '50']]);
    expect(qarorlar(q).hajm).toBe(1);
    expect(qarorlar(q.map(hajmTasdiqla)).hajm).toBe(0);
  });
  it('bir necha hajm ustuni: bitta javob hamma qatorga o‘z qiymatini qo‘yadi, birlik masshtabi saqlanadi', async () => {
    const q = await mosla([['№', 'Наименование', 'Ед.', '1 этаж', '2 этаж'], [1, 'Кладка стен', 'м3', 20, 35], [2, 'Штукатурка', '100 м2', 2, 3], [3, 'Стяжка', 'м2', 40, '']]);
    const s = savollar(q);
    expect(s.ustun.map(x => [x.tur, x.javoblar, x.qatorlar.length])).toEqual([['USTUN', ['1 этаж', '2 этаж', 'Hammasining yig‘indisi'], 1], ['USTUN', ['1 этаж', '2 этаж', 'Hammasining yig‘indisi'], 1]]);
    expect(hajmlar(q.map(x => ustunJavobi(x, 'Hammasining yig‘indisi', katalog)))).toEqual(['55', '500', '40']);
    expect(hajmlar(q.map(x => ustunJavobi(x, '2 этаж', katalog)))).toEqual(['35', '300', '40']);
  });
  it('sarlavhadagi masshtab va «12.500»: javob hajmni o‘zgartiradi yoki o‘zicha qoldiradi', async () => {
    const a = await mosla([['№', 'Наименование', 'Ед.', 'Кол-во, х100'], [1, 'Штукатурка стен', 'м2', 3], [2, 'Окраска', 'м2', 4]]);
    expect(savollar(a).ustun).toHaveLength(1);
    expect(hajmlar(a.map(q => ustunJavobi(q, '× 100', katalog)))).toEqual(['300', '400']);
    const b = await mosla([['№', 'Наименование', 'Ед.', 'Кол-во'], [1, 'Штукатурка стен', 'м2', '12.500'], [2, 'Окраска', 'м2', '1.250']]);
    const [k] = savollar(b).ustun;
    expect([k.tur, k.qatorlar.length]).toEqual(['ONLIK', 2]);
    expect([k.javoblar[0], k.javoblar[1]].map(j => hajmlar(b.map(q => ustunJavobi(q, j, katalog))))).toEqual([['12.5', '1.25'], ['12500', '1250']]);
    expect(qarorlar(b.map(q => ustunJavobi(q, k.javoblar[1], katalog))).hajm).toBe(0);
  });
  it('qatorning o‘zidagi g‘alati yozuv ustun javobi bilan yopilmaydi', async () => {
    const q = await mosla([['№', 'Наименование', 'Ед.', 'Кол-во', 'Примечание'], [1, 'Штукатурка стен', 'м2', 30, ''], [2, 'Окраска', 'м2', 40, 'не выполнять']]);
    const s = savollar(q);
    expect([s.hajm[0].qatorlar.map(x => x.ish.nom), s.ustun]).toEqual([['Штукатурка стен'], []]);
    expect(qarorlar(q).hajm).toBe(2);
  });
});

it('jami va qismlari bitta savol; bitta norma bir necha qatorga bitta savol, boshqa norma alohida', async () => {
  const q = await mosla([['№', 'Наименование', 'Ед.', 'Кол-во'], [1, 'Штукатурка стен', 'м2', 300], ['1.1', 'фасад', 'м2', 120], ['1.2', 'цоколь', 'м2', 180], [2, 'Штукатурка потолка', 'м2', 90]]);
  const s = savollar(q);
  expect(s.ichida.map(g => g.qatorlar.map(x => x.ish.nom))).toEqual([['Штукатурка стен', 'фасад', 'цоколь']]);
  expect(s.norma.map(g => [g.tanlangan.kod, g.qatorlar.length, g.birXilNom])).toEqual([['Е1-1', 4, false]]);
  const keyin = q.map(x => (x.ish.ichidaGuruh ? ichidaJavobi(x, x.ish.nom === 'Штукатурка стен') : x)).map(x => normaTasdiqla(x, false)).map(hajmTasdiqla);
  expect(keyin.map(x => x.chiqarilgan)).toEqual([false, true, true, false]);
  expect(qarorlar(keyin)).toEqual({ hajm: 0, norma: 0, jami: 0 });
});

it('yengil shubhali qatorlar o‘ntadan bo‘laklarga bo‘linadi, almashgan so‘zli norma esa doim alohida so‘raladi', async () => {
  const q = (await mosla([['№', 'Наименование', 'Ед.', 'Кол-во'], ...Array.from({ length: 13 }, (_, i) => [i + 1, `Иш ${'абвгдежзиклмн'[i]}`, 'м2', i + 1])])).map(({ yakka: _y, ...x }, i) => ({ ...x, ...(i === 12 ? { yakka: true as const } : {}), niyat: { ...x.niyat, taxmin: null, tanlangan: { ...x.niyat.tanlangan!, workId: `n${i}`, kod: `Е1-${i}`, taxmin: true } } }));
  expect(savollar(q).birga).toHaveLength(12);
  expect(qarorlar(q).norma).toBe(3);
});

it('norma qo‘shimchasining o‘z yozuvi («на каждые 5 мм… добавлять или исключать») hajm savolini ochmaydi, qatordagi boshqa shubha esa ochadi', async () => {
  const q = await mosla([['№', 'Наименование', 'Ед.', 'Кол-во'], [1, 'Стяжка: на каждые 5 мм изменения толщины добавлять или исключать к норме 11-01-011-1', 'м2', 40], [2, 'Установка арматуры /исключить зат. труда/', 'т', 2], [3, 'Окраска стен (исключить)', 'м2', 9]]);
  expect(savollar(q).hajm.flatMap(g => g.qatorlar.map(x => x.ish.raqam))).toEqual(['1', '2']);
});

it('«3 м2 гача», «10 метргача», «экскаватор 0,25 куб» norma o‘lchami: hajm savoli emas; «340 м2» va «20 метрча» esa so‘raladi', async () => {
  const q = await mosla([['№', 'Наименование', 'Ед.', 'Кол-во'], [1, 'Эшик ўрнатиш, проём 3 м2 гача', '100 м2', 4], [2, 'Тупроқни 10 метргача суриш', '1000 м3', 2], [3, 'Траншея кавлаш, экскаватор 0,25 куб', '1000 м3', 3], [4, 'Штукатурка 340 м2', 'м2', 12], [5, 'Суваш 20 метрча', 'м2', 5]]);
  expect(savollar(q).hajm.flatMap(g => g.qatorlar.map(x => x.ish.raqam))).toEqual(['1', '2', '3']);
});

it('tushunilmagan izoh hajm yonida bir marta so‘raladi: o‘zgartirmasa yopiladi, o‘zgartirsa faqat o‘sha qator alohida so‘raladi', async () => {
  const q = await mosla([['№', 'Наименование', 'Ед.', 'Кол-во', 'Примечание'], [1, 'Штукатурка стен', 'м2', 30, 'устранено'], [2, 'Окраска', 'м2', 40, 'устранено'], [3, 'Обои', 'м2', 50, 'принять половину позже'], [4, 'Плинтус', 'м2', 60, 'лист 5']]);
  const s = savollar(q);
  expect(s.izoh.map(g => [g.izoh, g.qatorlar.map(x => x.ish.raqam)])).toEqual([['устранено', ['1', '2']]]);
  expect([q.map(izohKutadi), hajmSavolMatni(q[2]) != null]).toEqual([[true, true, true, false], true]);
  // Hajm tasdig'i izohni yopmaydi, izoh javobi hajmni tasdiqlamaydi.
  expect(q.map(hajmTasdiqla).filter(izohKutadi)).toHaveLength(3);
  // Izohi ko'rilmagan qator hajmi tasdiqlansa ham «tayyor» emas.
  expect(qatorHolati(hajmTasdiqla(q[0]))).not.toBe('TAYYOR');
  const yoq = izohJavobi(q, ['устранено'], new Set());
  expect([yoq.map(izohKutadi), yoq.some(x => x.hajmTasdiq)]).toEqual([[false, false, true, false], false]);
  const ha = izohJavobi(q.map(hajmTasdiqla), ['устранено'], new Set(['устранено']));
  expect(ha.map(x => [!!x.hajmTasdiq, hajmSavolMatni(x) != null])).toEqual([[false, true], [false, true], [true, false], [true, false]]);
  expect(savollar(ha).izoh.map(g => g.izoh)).not.toContain('устранено');
  expect(izohKutadi(hajmYakkaTasdiq(ha[0]))).toBe(false);
});

it('qalinlik qo‘shimchasi har xil bo‘lgan qatorlar bitta norma savoliga tushmaydi', async () => {
  const q = (await mosla([['№', 'Наименование', 'Ед.', 'Кол-во'], [1, 'Стяжка', 'м2', 30], [2, 'Стяжка пола', 'м2', 50], [3, 'Стяжка полов', 'м2', 80]])).map((x, i) => {
    const niyat = { ...x.niyat, taxmin: null, tanlangan: { workId: 'n1', kod: 'Е11-1', nom: 'СТЯЖКА', birlik: 'М2', sabab: 'yaqin', taxmin: true as const } };
    return { ...x, niyat, qoshimchalar: [{ ...niyat, id: `${x.ish.id}:q`, koeffitsientlar: [{ nom: 'k', qiymat: i === 2 ? '6' : '2', qollanish: 'ALL' as const, asos: '' }] }] };
  });
  expect(savollar(q).norma.map(g => g.qatorlar.map(x => x.ish.raqam))).toEqual([['1', '2']]);
});
