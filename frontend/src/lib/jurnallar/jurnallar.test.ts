/** Jurnallar: taklif (tizimdan to'ldirish), oy tasmasi, sinx qoidalari va .xlsx maketlari. Hamma ma'lumot sintetik, qiymatlar qo'lda hisoblangan. */
import { describe, expect, it } from 'vitest';
import { betonMarkasi, birlikOqi, takliflar, type JurnalYozuv } from './taklif';
import { JURNAL_TURLARI, TARIFLAR, qiymatlarTozala } from './turlar';
import { oyChegarasi, oyKunlari, oySur } from './oy';
import { birlashtir, bushKunmi, kochadiganKunlar, navbatOl, navbatYoz } from './sinx';
import { maxsusJurnalYoz, kirishJurnalYoz, type TitulKirish } from './hujjat';
import { bushQoshimcha } from '../ish-jurnali/qoshimcha';
import { hujjatKorinishi } from '../hujjat-yozuvchi';
import { HUJJAT_TURLARI } from '../hujjat-dvigatel/reestr';
import type { FaktYozuv, LabYozuv } from '../ish-jurnali/yigish';
import { jurnalQisqalari } from './reestr';

const f = (nom: string, birlik: string, hajm: number, qatorId = 1, sana = '2026-12-10'): FaktYozuv => ({ sana, qatorId, aktId: 50, kod: 'Е1', nom, birlik, hajm });
const lab: LabYozuv[] = [{ id: 9, sana: '2026-12-10', raqam: 'LP-7', tur: 'Бетон', natija: 'Соответствует', konstruksiya: null, sinovTuri: 'beton', marka: 'В22.5' }];
const bosh = { lab: [], material: [], yozuvlar: [] as JurnalYozuv[] };

describe('taklif', () => {
  it('birlik va beton klassi', () => {
    expect(birlikOqi('100 м3')).toEqual({ k: 100, b: 'm3' });
    expect(birlikOqi('м³')).toEqual({ k: 1, b: 'm3' });
    expect(birlikOqi('10 шт')).toEqual({ k: 10, b: 'dona' });
    expect(birlikOqi('компл. наборов')).toBeNull();
    expect(betonMarkasi('Бетон тяжелый В25')).toBe('В25');
    expect(betonMarkasi('Устройство из бетона B7,5')).toBe('В7.5');
    expect(betonMarkasi('Раствор М200')).toBe('М200');
    expect(betonMarkasi('Устройство бетонной подготовки')).toBeUndefined();
  });
  it('beton: hajm birlik ko‘paytuvchisi bilan, protokol va kirim bog‘lanadi', () => {
    const r = takliflar('beton', { ...bosh, lab,
      fakt: [f('Устройство бетонных фундаментов', '100 м3', 0.125), f('Монтаж сборных бетонных блоков', 'шт', 4, 2), f('Кладка стен', 'м3', 3, 3)],
      material: [{ id: 77, sana: '2026-12-10', nomi: 'Бетонная смесь В25', birlik: 'м3', hajm: 13, yetkazuvchi: 'Завод А' }] });
    expect(r).toHaveLength(1);
    expect(r[0].qiymatlar).toEqual({ konstruksiya: 'Устройство бетонных фундаментов', hajm: 12.5, marka: 'В22.5', yetkazuvchi: 'Завод А', protokol: '№ LP-7', mustahkamlik: 'Соответствует' });
    expect(r[0].boglam).toEqual({ manba_kalit: 'fakt:50:1', qator_id: 1, akt_id: 50, lab_id: 9, kirim_id: 77 });
  });
  it('yozilgan manba qayta taklif qilinmaydi; minus fakt taklif emas; m3 bo‘lmasa hajm bo‘sh (0 emas)', () => {
    const yozildi = { id: 3, tur: 'beton', manba_kalit: 'fakt:50:1' } as JurnalYozuv;
    expect(takliflar('beton', { ...bosh, yozuvlar: [yozildi], fakt: [f('Бетонирование плиты', 'м3', 5)] })).toEqual([]);
    expect(takliflar('beton', { ...bosh, fakt: [f('Бетонирование плиты', 'м3', -5)] })).toEqual([]);
    expect(takliflar('beton', { ...bosh, fakt: [f('Бетонирование стяжки', 'м2', 40)] })[0].qiymatlar.hajm).toBeUndefined();
  });
  it('payvand, montaj, qoziq, antikor ish nomidan taniladi', () => {
    const fakt = [f('Сварка арматурных стыков', 'шт', 6, 1), f('Монтаж стальных балок', 'т', 2.5, 2), f('Погружение железобетонных свай', 'м3', 4, 3), f('Огрунтовка металлических конструкций', '100 м2', 0.8, 4), f('Свайка не в счёт', 'шт', 1, 5)];
    expect(takliflar('payvand', { ...bosh, fakt }).map((x) => x.boglam.qator_id)).toEqual([1]);
    expect(takliflar('montaj', { ...bosh, fakt }).map((x) => [x.boglam.qator_id, x.qiymatlar.massa])).toEqual([[2, 2.5]]);
    expect(takliflar('qoziq', { ...bosh, fakt }).map((x) => x.boglam.qator_id)).toEqual([3]);
    expect(takliflar('antikor', { ...bosh, fakt }).map((x) => x.qiymatlar.maydon)).toEqual([80]);
  });
  it('parvarish jurnali beton jurnalidagi yozuvdan boshlanadi', () => {
    const y: JurnalYozuv = { id: 8, tur: 'beton', sana: '2026-12-09', qiymatlar: { konstruksiya: 'Плита', hajm: 7 }, qator_id: 1, akt_id: null, lab_id: null, kirim_id: null, manba_kalit: null, versiya: 1 };
    const r = takliflar('beton_parvarish', { ...bosh, fakt: [], yozuvlar: [y] });
    expect(r[0].qiymatlar).toEqual({ konstruksiya: 'Плита', hajm: 7, betonlash_sana: '2026-12-09' });
    expect(r[0].boglam.manba_kalit).toBe('beton:8');
  });
});

describe('turlar', () => {
  it('har turda asosiy maydon ustunlar ichida, dvigatel kaliti reestrda va narx kaliti yo‘q', () => {
    for (const t of JURNAL_TURLARI) {
      expect(TARIFLAR[t].ustunlar.some((c) => c.k === TARIFLAR[t].asosiy)).toBe(true);
      expect(HUJJAT_TURLARI[TARIFLAR[t].dvigatel].tokenKalit).toBeNull();
    }
  });
  it('qiymatlarTozala: begona va bo‘sh maydon tushadi, son matni songa, noto‘g‘ri son matn bo‘lib qoladi', () => {
    expect(qiymatlarTozala('beton', { hajm: '12,5', marka: ' В25 ', begona: 'x', zichlash: '', osadka: 'oz' })).toEqual({ hajm: 12.5, marka: 'В25', osadka: 'oz' });
  });
});

describe('oy tasmasi', () => {
  it('oy chegarasi va surish', () => {
    expect(oyChegarasi('2026-02')).toEqual({ dan: '2026-02-01', gacha: '2026-02-28' });
    expect(oySur('2026-01', -1)).toBe('2025-12');
    expect(oySur('2026-12', 1)).toBe('2027-01');
  });
  it('holatlar: to‘ldirilgan ustun, kelajak, davrdan tashqari, kutayotgan, bo‘sh', () => {
    const k = oyKunlari('2026-12', { bugun: '2026-12-10', dan: '2026-12-02', gacha: '2026-12-10', toldirilgan: new Set(['2026-12-03']), faoliyat: new Set(['2026-12-03', '2026-12-04']) });
    expect(k).toHaveLength(31);
    expect([k[0].holat, k[2].holat, k[3].holat, k[4].holat, k[10].holat]).toEqual(['nomalum', 'toldirilgan', 'kutmoqda', 'bosh', 'kelajak']);
  });
});

describe('sinx', () => {
  const q = (o: object) => ({ ...bushQoshimcha(), ...o });
  it('faqat bo‘sh bo‘lmagan kunlar ko‘chiriladi', () => {
    expect(bushKunmi(bushQoshimcha())).toBe(true);
    expect(kochadiganKunlar({ '2026-12-02': q({ izoh: 'a' }), '2026-12-01': q({ toxtashSoat: 0 }), '2026-12-03': q({}) }).map((x) => x.sana)).toEqual(['2026-12-01', '2026-12-02']);
  });
  it('server asosiy; navbatdagi (yuborilmagan) kun brauzerdagicha qoladi', () => {
    const r = birlashtir({ '2026-12-01': q({ izoh: 'brauzer 1' }), '2026-12-02': q({ izoh: 'brauzer 2' }) },
      [{ sana: '2026-12-01', versiya: 2, ...q({ izoh: 'server 1' }) }, { sana: '2026-12-02', versiya: 1, ...q({ izoh: 'server 2' }) }], { '2026-12-02': 1 });
    expect(r['2026-12-01'].izoh).toBe('server 1');
    expect(r['2026-12-02'].izoh).toBe('brauzer 2');
  });
  it('navbat saqlanadi, buzuq matn bo‘sh navbat', () => {
    const m = new Map<string, string>();
    const o = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } };
    navbatYoz(o, 1, 2, { '2026-12-01': null });
    expect(navbatOl(o, 1, 2)).toEqual({ '2026-12-01': null });
    o.setItem('ish-jurnali-navbat:1:2', '{');
    expect(navbatOl(o, 1, 2)).toEqual({});
  });
});

const titul: TitulKirish = { obyekt: 'Объект А', manzil: 'г. Город', shartnoma: '№ 1', raqam: '3', razdel: 'Каркас',
  tomonlar: { zakazchik: 'ООО «Заказчик»', pudratchi: 'ООО «Подрядчик»' }, masullar: [{ rol: 'Подрядчик', nom: 'Прораб И.' }] };
const matn = (b: Uint8Array) => hujjatKorinishi(b).flatMap((v) => v.qatorlar.flatMap((q) => q.kataklar.map((k) => k.matn))).join('\n');

describe('jurnal .xlsx', () => {
  it('titul + raqamlangan jadval: obyekt, tomonlar, razdel, ustunlar, yozuv', () => {
    const y: JurnalYozuv = { id: 1, tur: 'beton', sana: '2026-12-10', qiymatlar: { konstruksiya: 'Фундамент Фм-1', marka: 'В25', hajm: 12.5 }, qator_id: null, akt_id: null, lab_id: null, kirim_id: null, manba_kalit: null, versiya: 1 };
    const r = maxsusJurnalYoz('beton', [y, { ...y, id: 2, tur: 'payvand' }], titul);
    const v = hujjatKorinishi(r.bytes);
    expect(v.map((x) => x.nom)).toEqual(['Титульный лист', 'Записи журнала']);
    const m = matn(r.bytes);
    for (const s of ['ЖУРНАЛ БЕТОННЫХ РАБОТ', 'Объект А', 'ООО «Заказчик»', 'ООО «Подрядчик»', 'Каркас', 'Класс (марка) бетона', 'Фундамент Фм-1', '10.12.2026', 'Прораб И.']) expect(m).toContain(s);
    expect(m.match(/Фундамент Фм-1/g)).toHaveLength(1);
    expect(r.faylNomi).toMatch(/\.xlsx$/);
  });
  it('har tur bo‘sh jurnalda ham ochiladi', () => {
    for (const t of JURNAL_TURLARI) expect(matn(maxsusJurnalYoz(t, [], titul).bytes)).toContain(TARIFLAR[t].ru);
  });
  it('kirish nazorati: tayyor jadval varaqqa tushadi, «—» katak bo‘sh', () => {
    const r = kirishJurnalYoz({ sarlavha: 'ЖУРНАЛ ВХОДНОГО КОНТРОЛЯ МАТЕРИАЛОВ, ИЗДЕЛИЙ И КОНСТРУКЦИЙ', qism: ['Объект: Объект А'], ustunlar: ['№ п/п', 'Дата поступления', 'Наименование материала'], qatorlar: [['1', '10.12.2026', 'Арматура'], ['2', '11.12.2026', '—']], imzolar: [] }, ['2026-12-10'], titul);
    expect(matn(r.bytes)).toContain('Арматура');
    expect(matn(r.bytes)).not.toContain('—\n');
  });
});

describe('ijro reestri uchun jurnal qisqasi', () => {
  it('har jurnalga bitta yozuv; tasdiqlanmagan kun sanaladi; takror id bir marta; yozuvsiz jurnal yo‘q', () => {
    const y = (id: number, sana: string, qator_id: number | null) => ({ id, tur: 'beton', sana, qator_id }) as unknown as JurnalYozuv;
    const r = jurnalQisqalari([{ sana: '2026-12-02', tasdiq: true }, { sana: '2026-12-01', tasdiq: false }], [y(1, '2026-12-05', 7), y(1, '2026-12-05', 7), y(2, '2026-12-03', null)]);
    expect(r).toEqual([
      { tur: 'umumiy', nom: 'Общий журнал работ', soni: 2, sana: '2026-12-02', tasdiqsiz: 1, qatorIds: [] },
      { tur: 'beton', nom: TARIFLAR.beton.ru, soni: 2, sana: '2026-12-05', tasdiqsiz: 0, qatorIds: [7] },
    ]);
    expect(jurnalQisqalari([], [])).toEqual([]);
  });
});
