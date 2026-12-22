import { describe, expect, it, vi } from 'vitest';
import { hujjatTekshir } from '../../hujjat-yozuvchi';
import type { HrOy, HrXodim } from '../../../api/t2-hr';
import type { KompaniyaProfil } from '../../../api/kompaniya-profil-yuklovchi';
import { HR_HUJJAT_TOKEN, kalendarKunlar, kirishYasa, yetishmaydi, type KadrQolda } from './kirish';
import { boshatishBuyrugi, hujjatYoz, mehnatShartnomasi, qabulBuyrugi, shaxsiyKarta, tabelYoz, tatilBuyrugi } from './yoz';
import { oxirgiRaqam, qoldaOl, qoldaYoz, raqamniEslab } from './xotira';

// Sintetik ma'lumot: haqiqiy shaxs, STIR, pasport yo'q.
const XODIM: HrXodim = {
  kadr_id: 7, ism: 'Каримов Тест Тестович', lavozim: 'Монтажник', holat: 'faol', foydalanuvchi_id: null, hr_bor: true, rol: 'ishchi', grafik: 5,
  baza_turi: 'oylik', baza_summa: 3_500_000, sxema_id: null, qabul_sana: '2026-12-01', bosh_sana: '2026-12-31', versiya: 1,
  obyektlar: [{ obyekt_id: 1, obyekt: 'Объект А', ulush_foiz: 100, rol: null, dan: null, gacha: null }],
  pii: { pinfl: '12345678901234', pasport: 'AA 0000000', telefon: '+998900000000', manzil: 'г. Город, ул. Тестовая, 5' },
};
const KOMP = { id: 1, nom: 'Тест-Строй', kod: 'T', toliq_nom: 'ООО «Тест-Строй»', inn: '123456789', manzil: 'г. Город, ул. Центральная, 1', rahbar: 'Иванов Иван Иванович', rahbar_lavozimi: 'Директор', telefon: '+998711111111', bank: 'Тест-банк', hisob_raqam: '20208000000000000001', mfo: '00000', bosh_hisobchi: null, mavqe: null, versiya: 1 } as KompaniyaProfil;
const RUXSAT = { maosh: true, pii: true };
const qolda: KadrQolda = { raqam: '15', asos: '№ 8 от 01.12.2026', bolim: 'Монтажный участок' };
const kirish = (o: Partial<Parameters<typeof kirishYasa>[0]> = {}) => kirishYasa({ xodim: XODIM, kompaniya: KOMP, kunSoat: 8, ruxsat: RUXSAT, bugun: '2026-12-22', qolda, ...o });
const matn = (bytes: Uint8Array) => hujjatTekshir(bytes).matnlar;
const bor = (m: string[], s: string) => m.some((x) => x.includes(s));
const raqamlar = (m: string[]) => m.join('\n');

describe('Qabul buyrug‘i: maydonlar HR ma’lumotidan', () => {
  it('Ф.И.О., должность, дата, оклад, режим, основание, руководитель, организация va raqam/sana', () => {
    const r = qabulBuyrugi(kirish());
    const h = hujjatTekshir(r.bytes);
    expect(r.yetishmaydi).toBe(0);
    expect(r.faylNomi.endsWith('.xlsx')).toBe(true);
    for (const s of ['ПРИКАЗ О ПРИЁМЕ НА РАБОТУ', 'ООО «Тест-Строй»', '15', '22.12.2026', 'Принять Каримов Тест Тестович на должность Монтажник с 01.12.2026',
      'подразделение «Монтажный участок»', 'место работы: Объект А', 'оклад 3 500 000 сум в месяц', '5-дневная рабочая неделя, рабочий день 8 ч.', 'трудовой договор № 8 от 01.12.2026',
      'Директор: Иванов Иван Иванович', 'С приказом ознакомлен(а): Каримов Тест Тестович']) {
      expect(bor(h.matnlar, s), s).toBe(true);
    }
    expect(h.taqiqlangan).toEqual([]);
    expect(h.dollarFormulalar).toEqual([]);
    expect(h.varaqlar.every((v) => v.a4 && v.bittaEnli && v.printArea)).toBe(true);
  });

  it('manba saqlanadi: xodim kartasi / kompaniya profili / HR sozlamasi / shu hujjatda yozilgan', () => {
    const k = kirish();
    expect(k.ism).toEqual({ v: 'Каримов Тест Тестович', m: 'xodim' });
    expect(k.rahbar.m).toBe('kompaniya');
    expect(k.kunSoat).toEqual({ v: '8', m: 'sozlama' });
    expect(k.obyekt.m).toBe('obyekt');
    expect(k.raqam).toEqual({ v: '15', m: 'qolda' });
    expect(k.sana).toEqual({ v: '2026-12-22', m: 'bugun' });
  });

  it('«O‘zgartirish»: qo‘lda yozilgan qiymat avtomatik qiymatdan ustun; bo‘sh yozilgan — bo‘sh', () => {
    const k = kirish({ qolda: { ...qolda, lavozim: 'Старший монтажник', rahbar: '' } });
    expect(k.lavozim).toEqual({ v: 'Старший монтажник', m: 'qolda' });
    expect(k.rahbar).toEqual({ v: null, m: 'qolda' });
  });
});

describe('Ma’lumot yetishmaganda: ko‘rinadigan bo‘sh joy va «ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ»', () => {
  const bosh = kirishYasa({ xodim: { ...XODIM, lavozim: null, qabul_sana: null, bosh_sana: null, baza_summa: null, obyektlar: [], pii: null }, kompaniya: null, ruxsat: RUXSAT, bugun: null, qolda: {} });
  it('hujjat baribir chiqadi; yetishmaganlar ro‘yxatda; «null»/0/taxmin yo‘q', () => {
    const r = qabulBuyrugi(bosh);
    const h = hujjatTekshir(r.bytes);
    expect(r.yetishmaydi).toBeGreaterThan(0);
    expect(bor(h.matnlar, 'ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ')).toBe(true);
    for (const s of ['Номер приказа', 'Дата приказа', 'Должность', 'Дата приёма', 'Подразделение', 'Основание', 'Оплата труда', 'Руководитель']) expect(bor(h.matnlar, s), s).toBe(true);
    expect(bor(h.matnlar, '________________')).toBe(true);
    expect(h.taqiqlangan).toEqual([]);
    expect(raqamlar(h.matnlar)).not.toMatch(/оклад 0|null|undefined/);
  });
  it('yetishmaydi(): har tur uchun to‘g‘ri maydonlar; bo‘shatish sanasi, tatil sanalari tartibi tekshiriladi', () => {
    expect(yetishmaydi('bosh_buyruq', bosh).map((y) => y.kalit)).toEqual(expect.arrayContaining(['raqam', 'sana', 'boshSana', 'asos']));
    const teskari = kirish({ qolda: { ...qolda, tatilTuri: 'отпуск', tatilDan: '2026-12-20', tatilGacha: '2026-12-10' } });
    expect(yetishmaydi('tatil_buyruq', teskari).some((y) => y.kalit === 'tatilGacha')).toBe(true);
    expect(yetishmaydi('mehnat_shartnoma', bosh).map((y) => y.kalit)).toEqual(expect.arrayContaining(['muddat', 'inn', 'manzil', 'maosh', 'pasport', 'pinfl']));
    expect(yetishmaydi('shaxsiy_karta', bosh).some((y) => y.kalit === 'qoshimcha')).toBe(true);
  });
});

describe('Ruxsat: maosh va shaxsiy ma’lumot', () => {
  const yopiq = kirish({ ruxsat: { maosh: false, pii: false } });
  it('maosh ruxsati yo‘q — raqam hech bir hujjatda yo‘q (xodim ma’lumotida bo‘lsa ham)', () => {
    expect(yopiq.maosh).toBeNull();
    for (const f of [qabulBuyrugi, mehnatShartnomasi, shaxsiyKarta]) {
      const r = f(yopiq);
      const m = raqamlar(matn(r.bytes));
      expect(m, f.name).not.toMatch(/3\s?500\s?000|3500000/);
      expect(bor(matn(r.bytes), 'данные об оплате труда закрыты'), f.name).toBe(true);
    }
    expect(bor(matn(qabulBuyrugi(yopiq).bytes), 'условия оплаты труда — согласно трудовому договору')).toBe(true);
  });
  it('PII ruxsati yo‘q — PINFL, pasport, telefon, manzil hujjatda yo‘q; ruxsat bilan bor', () => {
    for (const f of [mehnatShartnomasi, shaxsiyKarta]) {
      const m = raqamlar(matn(f(yopiq).bytes));
      expect(m, f.name).not.toMatch(/12345678901234|AA 0000000|\+998900000000|Тестовая, 5/);
    }
    const ochiq = raqamlar(matn(mehnatShartnomasi(kirish()).bytes));
    for (const s of ['12345678901234', 'AA 0000000', 'г. Город, ул. Тестовая, 5']) expect(ochiq).toContain(s);
  });
  it('server baza_summani bermasa (maosh_yopiq) ham raqam yo‘q va «Оплата труда» yetishmaydi sifatida', () => {
    const k = kirish({ xodim: { ...XODIM, baza_summa: null }, ruxsat: { maosh: true, pii: true } });
    const m = matn(qabulBuyrugi(k).bytes);
    expect(bor(m, 'оплата труда: ________________ сум')).toBe(true);
    expect(yetishmaydi('qabul_buyruq', k).some((y) => y.kalit === 'maosh')).toBe(true);
  });
  it('donabay — summasiz matn (nol yozilmaydi)', () => {
    const k = kirish({ xodim: { ...XODIM, baza_turi: 'donabay', baza_summa: null } });
    expect(bor(matn(qabulBuyrugi(k).bytes), 'сдельная, по нарядам')).toBe(true);
    expect(yetishmaydi('qabul_buyruq', k).some((y) => y.kalit === 'maosh')).toBe(false);
  });
});

describe('Boshqa hujjatlar', () => {
  it('bo‘shatish buyrug‘i: sana va asos; maosh yo‘q', () => {
    const m = matn(boshatishBuyrugi(kirish({ qolda: { ...qolda, asos: 'по соглашению сторон' } })).bytes);
    for (const s of ['ПРИКАЗ О ПРЕКРАЩЕНИИ ТРУДОВОГО ДОГОВОРА', 'Прекратить трудовой договор с Каримов Тест Тестович', '31.12.2026 — последний день работы', 'Основание: по соглашению сторон']) expect(bor(m, s), s).toBe(true);
    expect(raqamlar(m)).not.toMatch(/3\s?500\s?000/);
  });
  it('ta’til buyrug‘i: kalendar kunlar soni sanalardan hisoblanadi', () => {
    expect(kalendarKunlar('2026-12-01', '2026-12-14')).toBe(14);
    expect(kalendarKunlar('2026-12-14', '2026-12-01')).toBeNull();
    expect(kalendarKunlar(null, '2026-12-01')).toBeNull();
    const m = matn(tatilBuyrugi(kirish({ qolda: { ...qolda, tatilTuri: 'отпуск', tatilDan: '2026-12-01', tatilGacha: '2026-12-14', asos: 'заявление работника' } })).bytes);
    expect(bor(m, 'отпуск с 01.12.2026 по 14.12.2026 (календарных дней: 14)')).toBe(true);
  });
  it('mehnat shartnomasi: tomonlar rekvizitlari, shartlar, imzolar; qonun moddasi keltirilmaydi', () => {
    const r = mehnatShartnomasi(kirish({ qolda: { ...qolda, muddat: 'на неопределённый срок' } }));
    const m = matn(r.bytes);
    for (const s of ['ТРУДОВОЙ ДОГОВОР', 'на неопределённый срок', 'Монтажный участок', '123456789', 'г. Город, ул. Центральная, 1', '20208000000000000001', 'оклад 3 500 000 сум в месяц', 'РАБОТОДАТЕЛЬ: Директор Иванов Иван Иванович', 'РАБОТНИК: Каримов Тест Тестович', 'проверке юристом']) expect(bor(m, s), s).toBe(true);
    expect(raqamlar(m)).not.toMatch(/ст\.\s?\d|статья\s+\d|Статья/);
    expect(r.yetishmaydi).toBe(0);
  });
  it('shaxsiy karta: HR dagi maydonlar to‘lgan, tizimda yo‘q maydonlar bo‘sh chiziq va ro‘yxatda', () => {
    const r = shaxsiyKarta(kirish());
    const m = matn(r.bytes);
    for (const s of ['ЛИЧНАЯ КАРТОЧКА РАБОТНИКА', '12345678901234', '01.12.2026', 'Монтажник', 'Объект А', '31.12.2026', 'Дата рождения']) expect(bor(m, s), s).toBe(true);
    expect(r.yetishmaydi).toBe(1);
    expect(bor(m, 'в системе нет таких полей')).toBe(true);
  });
  it('hujjatYoz() har tur uchun fayl beradi', () => {
    for (const t of ['qabul_buyruq', 'bosh_buyruq', 'tatil_buyruq', 'mehnat_shartnoma', 'shaxsiy_karta'] as const) expect(hujjatYoz(t, kirish()).bytes.length).toBeGreaterThan(1000);
  });
});

describe('Tabel (rasmiy hujjat)', () => {
  const kunlar = Array.from({ length: 31 }, (_, i) => ({ sana: `2026-12-${String(i + 1).padStart(2, '0')}`, hafta: 1, tur5: 'ish' as const, tur6: 'ish' as const, nom: null }));
  const kirishT = (holat: 'qoralama' | 'tasdiqlangan') => ({
    kompaniyaNom: 'ООО «Тест-Строй»', rahbar: 'Иванов Иван Иванович', rahbarLavozim: 'Директор', oy: '2026-12', kunlar,
    xodimlar: [{ kadr_id: 7, ism: 'Каримов Тест Тестович', lavozim: 'Монтажник' }, { kadr_id: 8, ism: 'Алиев Тест', lavozim: null }],
    tabel: [{ kadr_id: 7, kunlar: { '1': 'K', '2': 'K', '3': 'N', '4': 'O', '5': 'B', '6': 'D', '7': 'K' }, holat, versiya: 1, yopiq: false }],
  });
  it('kunlar, belgilar va K/N/O/B/D yig‘indilari formulada (keshlangan qiymat bilan); tabelsiz xodim bo‘sh va ro‘yxatda', () => {
    const r = tabelYoz(kirishT('tasdiqlangan'));
    const h = hujjatTekshir(r.bytes);
    const kat = h.varaqlar.flatMap((v) => v.kataklar);
    expect(bor(h.matnlar, 'ТАБЕЛЬ УЧЁТА РАБОЧЕГО ВРЕМЕНИ')).toBe(true);
    expect(bor(h.matnlar, 'ЧЕРНОВИК')).toBe(false);
    // 3 ta «K» katak (1, 2, 7-kun) + jami ustunining sarlavhasi.
    expect(h.matnlar.filter((x) => x === 'K').length).toBe(4);
    const f = kat.filter((x) => x.f && x.f.startsWith('COUNTIF'));
    expect(f).toHaveLength(10);
    expect(f.slice(0, 5).map((x) => Number(x.v))).toEqual([3, 1, 1, 1, 1]);
    expect(h.dollarFormulalar).toEqual([]);
    expect(h.keshsizFormulalar).toEqual([]);
    expect(r.yetishmaydi).toBe(1);
    expect(bor(h.matnlar, 'табель не заполнен: Алиев Тест')).toBe(true);
    expect(raqamlar(h.matnlar)).not.toMatch(/сум|оклад|\d{6,}/);
  });
  it('tasdiqlanmagan tabel — «ЧЕРНОВИК» va sabab', () => {
    const r = tabelYoz(kirishT('qoralama'));
    const m = matn(r.bytes);
    expect(bor(m, '(ЧЕРНОВИК)')).toBe(true);
    expect(bor(m, 'табель не утверждён: Каримов Тест Тестович')).toBe(true);
  });
});

describe('Bir marta kiritish: xotira va raqam', () => {
  const ombor = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
  it('qo‘lda yozilgan qiymatlar xodim+tur bo‘yicha qaytadi; boshqa xodim/turda yo‘q; buzuq yozuv jim', () => {
    const o = ombor();
    qoldaYoz(o, 1, 7, 'qabul_buyruq', { raqam: '15', bolim: 'Участок' });
    expect(qoldaOl(o, 1, 7, 'qabul_buyruq')).toEqual({ raqam: '15', bolim: 'Участок' });
    expect(qoldaOl(o, 1, 8, 'qabul_buyruq')).toEqual({});
    expect(qoldaOl(o, 1, 7, 'bosh_buyruq')).toEqual({});
    o.setItem('kadr-hujjat:1:9:qabul_buyruq', '{buzuq');
    expect(qoldaOl(o, 1, 9, 'qabul_buyruq')).toEqual({});
  });
  it('raqam o‘ylab topilmaydi: oxirgi yozilgani faqat taklif; bo‘sh raqam eslab qolinmaydi', () => {
    const o = ombor();
    expect(oxirgiRaqam(o, 1, 'qabul_buyruq')).toBeNull();
    raqamniEslab(o, 1, 'qabul_buyruq', '  ');
    expect(oxirgiRaqam(o, 1, 'qabul_buyruq')).toBeNull();
    raqamniEslab(o, 1, 'qabul_buyruq', '15');
    expect(oxirgiRaqam(o, 1, 'qabul_buyruq')).toBe('15');
    expect(oxirgiRaqam(o, 2, 'qabul_buyruq')).toBeNull();
    expect(kirishYasa({ xodim: XODIM, kompaniya: KOMP, ruxsat: RUXSAT }).raqam.v).toBeNull();
  });
});

describe('Token kalitlari', () => {
  it('yangi kalit o‘ylab topilmagan: faqat tabel mavjud kalitni ishlatadi, qolganlari null (egasi tasdiqlashi kerak)', () => {
    expect(HR_HUJJAT_TOKEN).toEqual({ qabul_buyruq: null, bosh_buyruq: null, tatil_buyruq: null, mehnat_shartnoma: null, shaxsiy_karta: null, tabel: 'ISH_HAQI_VEDOMOST' });
  });
});

describe('API chegarasi: { ok: true } javobi', () => {
  it('hrXodimlarOl va hrOyOl ro‘yxatsiz javobda yiqilmaydi — oddiy xato qaytaradi', async () => {
    vi.resetModules();
    vi.doMock('../../../api/vaqtli-fetch', () => ({ vaqtliOqish: async () => ({ json: async () => ({ ok: true, natija: { ok: true } }) }) }));
    const api = await import('../../../api/t2-hr');
    const a = await api.hrXodimlarOl(1);
    const b = await api.hrOyOl(1, '2026-12');
    expect(a).toMatchObject({ ok: false });
    expect(b).toMatchObject({ ok: false });
    expect((a as { error: string }).error).toContain('xodimlar');
    vi.doUnmock('../../../api/vaqtli-fetch');
  });
  it('to‘liq javob o‘tadi', async () => {
    vi.resetModules();
    const oy: Partial<HrOy> = { ok: true, kunlar: [], tabel: [], tatillar: [], tuzatmalar: [], istisnolar: [] };
    vi.doMock('../../../api/vaqtli-fetch', () => ({ vaqtliOqish: async () => ({ json: async () => ({ ok: true, natija: oy }) }) }));
    const api = await import('../../../api/t2-hr');
    expect(await api.hrOyOl(1, '2026-12')).toMatchObject({ ok: true });
    vi.doUnmock('../../../api/vaqtli-fetch');
  });
});
