import { describe, expect, it } from 'vitest';
import { birlikBoyicha, haftaOraligi, kunFarqi, kunQosh } from './umumiy';
import { kirishJurnali, type KirimYozuv } from './kirish-jurnal';
import { brigadaDavri, brigadaHisoboti, naryadFaolmi, type NaryadKirish } from './brigada-hisobot';
import { texnikaKunlik } from './texnika-kunlik';
import { bugunTaxta } from './bugun-taxta';
import { ijroToliqlik } from './ijro-toliqlik';
import { kuzatuv } from './eslatma-kuzatuv';
import type { Kamchilik } from '../nuqson/royxat';
import type { GrafikQator } from '../grafik/reja';
import type { ProcurementRequest } from '../../api/t2-zayavka';

describe('umumiy', () => {
  it('kun va hafta hisobi', () => {
    expect(kunQosh('2026-12-31', 1)).toBe('2027-01-01');
    expect(kunFarqi('2026-12-20', '2026-12-22')).toBe(2);
    // 2026-12-22 — seshanba: hafta 21 (dushanba) .. 27 (yakshanba)
    expect(haftaOraligi('2026-12-22')).toEqual({ dan: '2026-12-21', gacha: '2026-12-27' });
    expect(haftaOraligi('2026-12-27')).toEqual({ dan: '2026-12-21', gacha: '2026-12-27' });
  });
  it('birlik bo‘yicha yig‘indi (pul emas), birliksiz alohida', () => {
    expect(birlikBoyicha([{ birlik: 'м3', hajm: 1.1 }, { birlik: 'м3 ', hajm: 2.2 }, { birlik: null, hajm: 5 }, { birlik: 'т', hajm: Number.NaN }]))
      .toEqual([{ birlik: '', hajm: 5 }, { birlik: 'м3', hajm: 3.3 }]);
  });
});

describe('kirish nazorati jurnali (ombor kirimlaridan)', () => {
  const k = (x: Partial<KirimYozuv> & { id: number }): KirimYozuv => ({ sana: '2026-12-10', nomi: 'Цемент М400', birlik: 'т', hajm: 10, yetkazuvchi: 'Таъминотчи-1', izoh: null, ombor: 'Asosiy', ...x });
  it('davr, tartib, ogohlantirish va jami; sertifikat noma’lum', () => {
    const j = kirishJurnali([
      k({ id: 3, sana: '2026-12-11', hajm: 5 }),
      k({ id: 1 }),
      k({ id: 2, yetkazuvchi: null, birlik: null, hajm: 2 }),
      k({ id: 4, sana: '2026-11-30' }), // davrdan tashqari
      k({ id: 5, sana: 'xato' }), // noto'g'ri sana
      k({ id: 6, sana: '2026-12-11', hajm: -1 }),
    ], '2026-12-01', '2026-12-31');
    expect(j.qatorlar.map((q) => [q.id, q.tartib])).toEqual([[1, 1], [2, 2], [3, 3], [6, 4]]);
    expect(j.qatorlar[1].ogoh).toEqual(['yetkazuvchi_yoq', 'birlik_yoq']);
    expect(j.qatorlar[3].ogoh).toEqual(['storno']);
    expect(j.qatorlar.every((q) => q.sertifikat === null && q.natija === 'nomalum')).toBe(true);
    expect(j.kunlar).toEqual([{ sana: '2026-12-10', soni: 2 }, { sana: '2026-12-11', soni: 2 }]);
    // т: 10 + 5 − 1 = 14; birliksiz: 2
    expect(j.jami).toEqual([{ birlik: '', hajm: 2 }, { birlik: 'т', hajm: 14 }]);
    expect(j.yetkazuvchilar).toEqual([{ nom: 'Таъминотчи-1', soni: 3 }]);
    expect(j.ogohSoni).toBe(2);
    expect(j.tushirildi).toBe(1);
  });
});

describe('brigada kunlik hisoboti', () => {
  const n = (x: Partial<NaryadKirish>): NaryadKirish => ({ raqam: 'N-1', usta: 'Usta A', brigada: 'B1', dan: '2026-12-01', gacha: '2026-12-10', yaratildi: '2026-12-01T09:00:00Z', qatorIdlar: [10, 11], ...x });
  const fakt = [
    { sana: '2026-12-05', qatorId: 10, kod: '01-01', nom: 'Бетон', birlik: 'м3', hajm: 3 },
    { sana: '2026-12-05', qatorId: 10, kod: '01-01', nom: 'Бетон', birlik: 'м3', hajm: 1.5 },
    { sana: '2026-12-05', qatorId: 12, kod: '01-03', nom: 'Кладка', birlik: 'м3', hajm: 2 },
    { sana: '2026-12-05', qatorId: 20, kod: '02-01', nom: 'Штукатурка', birlik: 'м2', hajm: 40 },
    { sana: '2026-12-06', qatorId: 10, kod: '01-01', nom: 'Бетон', birlik: 'м3', hajm: 9 },
  ];
  const odam = [{ sana: '2026-12-05', ism: 'Ali' }, { sana: '2026-12-05', ism: 'Vali' }, { sana: '2026-12-05', ism: 'Ali' }, { sana: '2026-12-06', ism: 'Soli' }];
  it('ish naryad orqali brigadaga; ikki naryadda — ikkilangan; naryadsiz — brigadasiz', () => {
    const naryad = [n({}), n({ raqam: 'N-2', usta: 'Usta B', brigada: null, qatorIdlar: [12] }), n({ raqam: 'N-3', usta: 'Usta C', qatorIdlar: [12] }), n({ raqam: 'N-4', dan: '2026-12-07', gacha: '2026-12-09' })];
    const h = brigadaHisoboti({ sana: '2026-12-05', fakt, odam, naryad });
    expect(h.brigadalar.map((b) => b.raqam)).toEqual(['N-1', 'N-2', 'N-3']);
    expect(h.brigadalar[0].ishlar).toEqual([{ qatorId: 10, kod: '01-01', nom: 'Бетон', birlik: 'м3', hajm: 4.5 }]);
    expect(h.brigadalar[0].jami).toEqual([{ birlik: 'м3', hajm: 4.5 }]);
    expect(h.ikkilangan.map((x) => [x.qatorId, x.naryadlar])).toEqual([[12, ['N-2', 'N-3']]]);
    expect(h.brigadasiz.map((x) => x.qatorId)).toEqual([20]);
    expect(h.odamlar).toEqual(['Ali', 'Vali']);
    expect(h.jami).toEqual([{ birlik: 'м2', hajm: 40 }, { birlik: 'м3', hajm: 6.5 }]);
  });
  it('tafsiloti o‘qilmagan naryad: ish bog‘lanmaydi, belgisi bor', () => {
    const h = brigadaHisoboti({ sana: '2026-12-05', fakt, odam: [], naryad: [n({ qatorIdlar: null })] });
    expect(h.brigadalar[0].tafsilotYoq).toBe(true);
    expect(h.brigadasiz.map((x) => x.qatorId)).toEqual([10, 12, 20]);
  });
  it('davrsiz naryad — yaratilgan kun; davr ko‘rinishi', () => {
    expect(naryadFaolmi({ dan: null, gacha: null, yaratildi: '2026-12-05T10:00:00Z' }, '2026-12-05')).toBe(true);
    expect(naryadFaolmi({ dan: null, gacha: null, yaratildi: '2026-12-05T10:00:00Z' }, '2026-12-06')).toBe(false);
    expect(brigadaDavri({ kunlar: ['2026-12-05', '2026-12-06'], fakt, odam, naryad: [n({})] }))
      .toEqual([{ sana: '2026-12-05', ishSoni: 3, odamSoni: 2, brigadaSoni: 1 }, { sana: '2026-12-06', ishSoni: 1, odamSoni: 1, brigadaSoni: 1 }]);
  });
});

describe('texnika kunlik jurnali', () => {
  const mashina = { id: 1, nomi: 'КамАЗ', davlat_raqami: '01A111AA', turi: 'samosval', yoqilgi_turi: 'dizel', norma_100km: 30, norma_motosoat: null, haydovchi_id: 7 };
  const reys = (x: Partial<Parameters<typeof texnikaKunlik>[0]['reyslar'][number]> & { id: number }) => ({
    raqam: null, holat: 'yetkazildi', sana: '2026-12-05', mashina_id: 1, haydovchi_id: null, km_boshi: null, km_oxiri: null, fakt_km: 10, moto_boshi: null, moto_oxiri: null,
    ish_soat: null, boshlandi: null, tugadi: null, kutish_daqiqa: null, yoqilgi_sarfi_l: null, yoqilgi_quyildi_l: null, norma_koef: null, izoh: null, ...x,
  });
  it('faqat bekati shu obyektda bo‘lgan bajarilgan reyslar; km yig‘indi; haydovchi mashinadan', () => {
    const r = texnikaKunlik({
      obyektId: 5, dan: '2026-12-01', gacha: '2026-12-31', mashinalar: [mashina], haydovchilar: [{ id: 7, ism: 'Haydovchi', telefon: null }],
      reyslar: [reys({ id: 1 }), reys({ id: 2, fakt_km: 15 }), reys({ id: 3, holat: 'reja' }), reys({ id: 4 }), reys({ id: 5, fakt_km: null })],
      bekatlar: [{ reys_id: 1, tartib: 1, turi: null, nom: null, obyekt_id: 5 }, { reys_id: 2, tartib: 1, turi: null, nom: null, obyekt_id: 5 }, { reys_id: 3, tartib: 1, turi: null, nom: null, obyekt_id: 5 }, { reys_id: 4, tartib: 1, turi: null, nom: null, obyekt_id: 9 }, { reys_id: 5, tartib: 1, turi: null, nom: null, obyekt_id: 5 }],
    });
    expect(r.reysSoni).toBe(3);
    expect(r.qatorlar).toHaveLength(1);
    const q = r.qatorlar[0];
    expect([q.reysSoni, q.km, q.haydovchilar, q.raqam]).toEqual([3, 25, ['Haydovchi'], '01A111AA']);
    expect(q.soat).toBeNull(); // hech bir reysda soat yo'q — 0 emas
    expect(r.boglanmagan).toBe(0);
  });
});

describe('prorab «bugun» taxtasi', () => {
  const g = (x: Partial<GrafikQator> & { id: number }): GrafikQator => ({
    otaId: null, daraja: 1, nom: `Ish ${x.id}`, kod: null, grafiksiz: false, summaOz: null, summaJami: null, narxsiz: 0, bosh: null, tugash: null,
    rejaFoiz: null, faktFoiz: 0, faktBosh: null, faktTugash: null, holat: 'vaqtida', kechikishKun: 0,
    oz: { chelSoat: 8, brigada: 1, smena: 8, kun: 3, kunManba: 'hisob', bosh: '2026-12-20', tugash: '2026-12-24', override: false }, ...x,
  } as GrafikQator);
  const z = (x: Partial<ProcurementRequest> & { id: number }): ProcurementRequest => ({ kompaniyaId: 1, obyektId: 5, materialId: null, itemText: 'Арматура', requestedQty: 2, unit: 'т', requiredDate: '2026-12-22', priority: null, note: null, status: 'approved', deliveredQty: 0, remainingQty: 2, version: 1, ...x });
  it('reja, kechikish, material, odam, aktlar', () => {
    const t = bugunTaxta({
      bugun: '2026-12-22',
      grafik: { ok: true, qatorlar: [g({ id: 1 }), g({ id: 2, faktFoiz: 1 }), g({ id: 3, holat: 'kechikmoqda', kechikishKun: 4 }), g({ id: 4, oz: null }), g({ id: 5, holat: 'kechikmoqda', kechikishKun: 9, oz: { chelSoat: 8, brigada: 1, smena: 8, kun: 3, kunManba: 'hisob', bosh: '2026-12-01', tugash: '2026-12-05', override: false } })] },
      zayavka: { ok: true, qatorlar: [z({ id: 1 }), z({ id: 2, requiredDate: '2026-12-25' }), z({ id: 3, status: 'delivered' }), z({ id: 4, requiredDate: '2026-12-20' }), z({ id: 5, requiredDate: null }), z({ id: 6, requiredDate: '2026-12-24' })] },
      odamlar: { ok: true, qatorlar: [{ ism: 'Ali', belgi: 'K', tatil: null }, { ism: 'Vali', belgi: 'N', tatil: null }, { ism: 'Soli', belgi: null, tatil: 'kasal' }, { ism: 'Gani', belgi: null, tatil: null }] },
      aosr: { ok: true, qatorlar: [{ raqam: 'A-1', ish_nomi: 'Армирование', holat: 'yangi', sana: '2026-12-21' }, { raqam: 'A-2', ish_nomi: 'x', holat: 'tasdiqlangan', sana: null }] },
      lab: { ok: false, sabab: 'ruxsat yo‘q' },
    });
    expect(t.reja.ok && t.reja.qatorlar.map((x) => x.id)).toEqual([1, 3]);
    expect(t.kechikayotgan.ok && t.kechikayotgan.qatorlar.map((x) => x.id)).toEqual([5, 3]);
    // oyna: bugun + 2 = 24-dekabr; 25 kirmaydi; muddatsiz kirmaydi; yetkazilgan kirmaydi
    expect(t.material.ok && t.material.qatorlar.map((x) => [x.id, x.muddatOtgan])).toEqual([[4, true], [1, false], [6, false]]);
    expect(t.odam).toEqual({ ok: true, kelmadi: [{ ism: 'Soli', sabab: 'Kasal' }, { ism: 'Vali', sabab: 'Kelmadi' }], keldi: 1, belgilanmagan: 1 });
    expect(t.aktlar).toEqual({ ok: true, qatorlar: [{ tur: 'aosr', raqam: 'A-1', nom: 'Армирование', sana: '2026-12-21' }], toliqEmas: true });
  });
  it('manba o‘qilmasa — sabab bilan «yo‘q», bo‘sh ro‘yxat emas', () => {
    const y = { ok: false as const, sabab: 'xato' };
    const t = bugunTaxta({ bugun: '2026-12-22', grafik: y, zayavka: y, odamlar: y, aosr: y, lab: y });
    expect([t.reja.ok, t.kechikayotgan.ok, t.material.ok, t.odam.ok, t.aktlar.ok]).toEqual([false, false, false, false, false]);
  });
});

describe('ijro hujjatlari to‘liqligi', () => {
  it('АОСР holati, lab (to‘g‘ridan va АОСР orqali), noma’lum sxema/sertifikat', () => {
    const r = ijroToliqlik({
      qamrov: [
        { qator_id: 1, kod: '01', nom: 'Армирование', birlik: 'т', fakt_hajm: 2, yashirin: true, akt_bor: true },
        { qator_id: 2, kod: '02', nom: 'Гидроизоляция', birlik: 'м2', fakt_hajm: 10, yashirin: true, akt_bor: false },
        { qator_id: 3, kod: '03', nom: 'Окраска', birlik: 'м2', fakt_hajm: 50, yashirin: false, akt_bor: false },
        { qator_id: 4, kod: '04', nom: 'Бетон', birlik: 'м3', fakt_hajm: 5, yashirin: true, akt_bor: true, akt_holat: 'yangi' },
        { qator_id: 5, kod: '05', nom: 'Faktsiz', birlik: 'м3', fakt_hajm: 0, yashirin: true, akt_bor: false },
      ],
      aosrlar: [{ id: 100, raqam: 'A-1', holat: 'tasdiqlangan', materiallar_soni: 2 }, { id: 101, raqam: 'A-0', holat: 'bekor', materiallar_soni: 0 }],
      aosrBog: new Map([[100, [1]], [101, [2]]]),
      lab: [
        { id: 1, raqam: 'L-1', natija: 'mos_emas', holat: 'faol', aosr_ids: [100], qator_ids: [] },
        { id: 2, raqam: 'L-2', natija: 'mos', holat: 'faol', aosr_ids: [], qator_ids: [4] },
        { id: 3, raqam: 'L-3', natija: 'mos_emas', holat: 'bekor', aosr_ids: [], qator_ids: [3] },
      ],
    });
    const b = new Map(r.qatorlar.map((q) => [q.qatorId, q]));
    expect(r.qatorlar).toHaveLength(4); // faktsiz qator kirmaydi
    expect(b.get(1)).toMatchObject({ aosr: 'tasdiqlangan', aosrRaqamlar: ['A-1'], lab: { soni: 1, mosEmas: 1 }, materiallarYozilgan: true, malumQismToliq: false });
    expect(b.get(2)).toMatchObject({ aosr: 'yoq', kamchilik: ['АОСР yo‘q (yashirin ish)'], materiallarYozilgan: null }); // bekor АОСР hisobga olinmaydi
    expect(b.get(3)).toMatchObject({ aosr: 'kerak_emas', lab: { soni: 0 }, malumQismToliq: true }); // bekor protokol hisobga olinmaydi
    expect(b.get(4)).toMatchObject({ aosr: 'yangi', lab: { soni: 1, mos: 1 }, kamchilik: ['АОСР imzolanmagan'] });
    expect(r.qatorlar.every((q) => q.sxema === 'nomalum' && q.sertifikat === 'nomalum')).toBe(true);
    expect(r.son).toEqual({ jami: 4, yashirin: 3, aosrYoq: 1, aosrImzosiz: 1, labMosEmas: 1, malumToliq: 1 });
  });
});

describe('remark / predpisaniya kuzatuvchisi', () => {
  const k = (x: Partial<Kamchilik> & { kalit: string }): Kamchilik => ({
    manba: 'remark', obyektId: 5, joy: null, qatorId: null, qatorMatn: null, sarlavha: 'Eslatma', matn: null, fotoSoni: null, bildirgan: null, sana: '2026-12-01',
    muddat: null, masul: null, holat: 'ochiq', menga: true, muhimlik: null, havola: '/admin/murojaatlar?id=1', ...x,
  });
  it('kechikkan oldin, keyin muddat; yopilgan tushadi; HSE qo‘shiladi', () => {
    const r = kuzatuv({
      bugun: '2026-12-22',
      kamchiliklar: [k({ kalit: 'a', muddat: '2026-12-25' }), k({ kalit: 'b', muddat: '2026-12-20', manba: 'predpisaniya' }), k({ kalit: 'c', holat: 'yopilgan', muddat: '2026-12-01' }), k({ kalit: 'd' }), k({ kalit: 'e', holat: 'tekshiruvda', muddat: '2026-12-29' })],
      hse: [
        { odam: { kadrId: 7, ism: 'Ali', lavozim: 'Usta', dan: null, gacha: null }, h: { holat: 'otgan', asos: null, keyingi: '2026-12-10', kirishBor: true, oxirgi: null } },
        { odam: { kadrId: 8, ism: 'Vali', lavozim: null, dan: null, gacha: null }, h: { holat: 'joyida', asos: null, keyingi: '2027-03-01', kirishBor: true, oxirgi: null } },
      ],
      hseDavrOy: 3,
    });
    expect(r.qatorlar.map((q) => [q.kalit, q.qolganKun, q.kechikkan])).toEqual([['hse:7', -12, true], ['b', -2, true], ['a', 3, false], ['e', 7, false], ['d', null, false]]);
    expect(r.son).toEqual({ ochiq: 5, kechikkan: 2, yaqin7: 2, muddatsiz: 1, tekshiruvda: 1 });
    expect(r.hseDavrYoq).toBe(false);
  });
  it('HSE davri kiritilmagan — belgi', () => {
    expect(kuzatuv({ bugun: '2026-12-22', kamchiliklar: [], hse: [], hseDavrOy: null }).hseDavrYoq).toBe(true);
    expect(kuzatuv({ bugun: '2026-12-22', kamchiliklar: [], hse: null, hseDavrOy: null }).hseDavrYoq).toBe(false);
  });
});
