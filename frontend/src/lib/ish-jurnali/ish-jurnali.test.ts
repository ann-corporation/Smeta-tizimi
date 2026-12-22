import { describe, expect, it } from 'vitest';
import { hujjatTekshir } from '../hujjat-yozuvchi';
import { jurnalYigish, kunBoshmi, kunlarRoyxati, type Manba, type ManbaToplam } from './yigish';
import { jurnalYoz } from './hujjat';
import { bushQoshimcha, qoshimchaOl, qoshimchaYoz, type OmborLike } from './qoshimcha';

const bo = <T,>(q: T[]): Manba<T> => ({ ok: true, qatorlar: q });
const MANBA: ManbaToplam = {
  fakt: bo([
    { sana: '2026-12-10', qatorId: 1, kod: 'Е1-1', nom: 'Разборка кровли', birlik: 'м2', hajm: 10.5 },
    { sana: '2026-12-10', qatorId: 1, kod: 'Е1-1', nom: 'Разборка кровли', birlik: 'м2', hajm: 4.5 },
    { sana: '2026-12-11', qatorId: 1, kod: 'Е1-1', nom: 'Разборка кровли', birlik: 'м2', hajm: 20 },
    { sana: '2026-12-11', qatorId: 2, kod: 'Е2-1', nom: 'Окраска стен', birlik: 'м2', hajm: 7.25 },
    { sana: '2026-12-11', qatorId: 3, kod: null, nom: 'Бетон', birlik: 'м3', hajm: 3 },
    { sana: '2026-11-01', qatorId: 3, kod: null, nom: 'Бетон', birlik: 'м3', hajm: 99 },
  ]),
  odam: bo([{ sana: '2026-12-10', ism: 'Алиев А.' }, { sana: '2026-12-10', ism: 'Алиев А.' }, { sana: '2026-12-10', ism: 'Вали В.' }]),
  naryad: bo([{ raqam: 'N-1', usta: 'Усто 1', brigada: 'Б1', dan: '2026-12-10', gacha: '2026-12-11', yaratildi: null }]),
  texnika: bo([{ sana: '2026-12-11', nom: 'Самосвал', raqam: '01A123BC', haydovchi: 'Карим' }]),
  material: bo([{ sana: '2026-12-10', nomi: 'Цемент', birlik: 'т', hajm: 5, yetkazuvchi: 'ООО Поставщик' }]),
  aosr: bo([{ sana: '2026-12-11', raqam: '5', nom: 'Устройство основания', holat: 'yangi' }]),
  lab: { ok: false, sabab: 'Laboratoriya protokollari o‘qilmadi' },
  murojaat: bo([
    { id: 1, turi: 'remark', sarlavha: 'Трещина', holat: 'yopildi', berildi: '2026-12-10T08:00:00Z', yopildi: '2026-12-11T09:00:00Z', muddat: '2026-12-12' },
    { id: 2, turi: 'predpisaniya', sarlavha: 'Ограждение', holat: 'ochiq', berildi: '2026-12-09T08:00:00Z', yopildi: null, muddat: null },
  ]),
  foto: bo([{ sana: '2026-12-10', soni: 4 }]),
};

describe('Ish jurnali: kun modeli', () => {
  const m = jurnalYigish(MANBA, '2026-12-09', '2026-12-12');
  it('davrdan tashqari fakt kirmaydi; bir kunda bir ish qo‘shiladi; jami birlik bo‘yicha', () => {
    expect(m.kunlar.map((k) => k.sana)).toEqual(['2026-12-09', '2026-12-10', '2026-12-11']);
    expect(m.kunlar[1].ishlar).toEqual([{ kod: 'Е1-1', nom: 'Разборка кровли', birlik: 'м2', hajm: 15 }]);
    expect(m.jami).toEqual([{ birlik: 'м2', hajm: 42.25 }, { birlik: 'м3', hajm: 3 }]);
  });
  it('odamlar takrorlanmaydi, naryad davr bo‘yicha, remark berilgan/yopilgan kunlarda', () => {
    expect(m.kunlar[1].odamlar).toEqual(['Алиев А.', 'Вали В.']);
    expect(m.kunlar[1].brigadalar).toHaveLength(1); expect(m.kunlar[2].brigadalar).toHaveLength(1);
    expect(m.kunlar[1].berilgan.map((x) => x.id)).toEqual([1]); expect(m.kunlar[2].yopilgan.map((x) => x.id)).toEqual([1]);
    expect(m.kunlar[1].fotoSoni).toBe(4);
  });
  it('o‘qilmagan manba «yo‘q» deb qayd etiladi (0 emas)', () => {
    expect(m.yoq).toEqual([{ bolim: 'lab', sabab: 'Laboratoriya protokollari o‘qilmadi' }]);
    expect(m.kunlar[2].lab).toEqual([]);
  });
  it('kunlarRoyxati chegarasi va noto‘g‘ri kirish', () => {
    expect(kunlarRoyxati('2026-12-05', '2026-12-01')).toEqual([]);
    expect(kunlarRoyxati('2026-01-01', '2026-12-31')).toHaveLength(62);
    expect(kunBoshmi(undefined)).toBe(true);
  });
});

describe('Ish jurnali: Excel — fayldan qayta o‘qiladi, ekran bilan teng', () => {
  const m = jurnalYigish(MANBA, '2026-12-09', '2026-12-12');
  const kirish = {
    model: m, obyekt: 'Объект А', manzil: 'г. Город, ул. Тестовая, 1', shartnoma: '№ 12', raqam: '1',
    qoshimcha: { '2026-12-10': { ...bushQoshimcha(), obHavo: 'Дождь', harorat: '+5', toxtash: 'Нет бетона', toxtashSoat: 2.5, izoh: 'Остановка из-за дождя' } },
    tomonlar: { zakazchik: 'ООО «Заказчик»', pudratchi: 'ООО «Подрядчик»', texnadzor: 'ООО «Надзор»' },
    masullar: [{ rol: 'Заказчик', nom: 'Иванов И.И.', manba: 'реестр подписантов' }],
  };
  const r = jurnalYoz(kirish);
  const h = hujjatTekshir(r.bytes);
  const katak = h.varaqlar.flatMap((v) => v.kataklar);
  it('varaqlar, sarlavhalar, remark va qo‘shimcha matnlar bor', () => {
    expect(h.varaqlar.map((v) => v.nom)).toEqual(['Титульный лист', 'Сведения о работах', 'Замечания и предписания']);
    for (const s of ['ОБЩИЙ ЖУРНАЛ РАБОТ', 'Сведения о выполнении работ', 'Погода: Дождь, +5', 'Простои: 2.5 ч. Нет бетона', 'Трещина', 'Ограждение', 'Иванов И.И.', 'ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ', 'Лабораторные испытания'])
      expect(h.matnlar.some((x) => x.includes(s)), s).toBe(true);
    expect(r.yetishmaydi).toBe(1);
  });
  it('ish hajmlari va jami fayldagi sonlar bilan ekran modeli aynan teng', () => {
    const sonlar = h.varaqlar.find((v) => v.nom === 'Сведения о работах')!.kataklar.filter((x) => x.v != null && x.matn == null).map((x) => Number(x.v));
    const kunJami = m.kunlar.flatMap((k) => k.ishlar.map((i) => i.hajm));
    for (const x of [...kunJami, ...m.jami.map((j) => j.hajm)]) expect(sonlar, String(x)).toContain(x);
    expect(katak.some((x) => x.matn === 'м3')).toBe(true);
    expect(sonlar).not.toContain(99);
  });
});

describe('Ish jurnali: qo‘shimcha qoralama', () => {
  const ombor = (): OmborLike & { d: Record<string, string> } => { const d: Record<string, string> = {}; return { d, getItem: (k) => d[k] ?? null, setItem: (k, v) => { d[k] = v; } }; };
  it('yoziladi, qaytib o‘qiladi; yaroqsiz sana/qiymat tashlanadi', () => {
    const o = ombor();
    qoshimchaYoz(o, 1, 2, { '2026-12-10': { ...bushQoshimcha(), izoh: 'x', tasdiq: true, toxtashSoat: 1.5 } });
    expect(qoshimchaOl(o, 1, 2)['2026-12-10']).toMatchObject({ izoh: 'x', tasdiq: true, toxtashSoat: 1.5 });
    o.setItem('ish-jurnali:1:3', JSON.stringify({ bad: { izoh: 'a' }, '2026-12-10': { toxtashSoat: -4 } }));
    expect(qoshimchaOl(o, 1, 3)).toEqual({ '2026-12-10': { ...bushQoshimcha() } });
    o.setItem('ish-jurnali:1:4', '{"x"'); expect(qoshimchaOl(o, 1, 4)).toEqual({});
  });
});
