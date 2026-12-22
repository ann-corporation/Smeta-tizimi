import { describe, expect, it } from 'vitest';
import { chetlanishHisob, chetlanishlarXulosa, geodezistNavbati, ijroRoyxatOqi, ijroXaritasi, nazoratFormaXato, nazoratRoyxatOqi, nuqtaHisob, onlik, onlikSatr, asbobYaroqli, type NazoratYozuv } from './sifat';
import { kirishJurnali, type KirimYozuv } from './kirish-jurnal';
import { ijroToliqlik } from './ijro-toliqlik';

describe('aniq onlik', () => {
  it('satr va son, vergul, nollar', () => {
    expect(onlikSatr(onlik('-0.300')!)).toBe('-0.3');
    expect(onlikSatr(onlik('12,50')!)).toBe('12.5');
    expect(onlik('1e-7')).toBeNull();
    expect(onlik('abc')).toBeNull();
    expect(onlikSatr(onlik(0.008)!)).toBe('0.008');
  });
});

describe('ijro sxemasi chetlanishlari (qo‘lda hisoblangan)', () => {
  it('ichida / chetda / chegara / noma’lum', () => {
    // −0.292 − (−0.300) = +0.008 ≤ 0.010 — ichida
    expect(chetlanishHisob({ nom: 'Belgi', loyiha: '-0.300', haqiqiy: '-0.292', dopusk_minus: '0.010', dopusk_plus: '0.010' })).toMatchObject({ farq: '0.008', ichida: true });
    // 12 − 0 = 12 > 10 — chetda
    expect(chetlanishHisob({ nom: 'Siljish', loyiha: '0', haqiqiy: '12', dopusk_minus: '10', dopusk_plus: '10' })).toMatchObject({ farq: '12', ichida: false });
    // 395 − 400 = −5 = −5 — chegara ichida
    expect(chetlanishHisob({ nom: 'Qalinlik', loyiha: '400', haqiqiy: '395', dopusk_minus: '5', dopusk_plus: '8' })).toMatchObject({ farq: '-5', ichida: true });
    // 12.0001 − 10 = 2.0001 > 2 — suzuvchi nuqtada ham chetda bo'lishi shart
    expect(chetlanishHisob({ nom: 'Nozik', loyiha: '10', haqiqiy: '12.0001', dopusk_plus: '2' })).toMatchObject({ farq: '2.0001', ichida: false });
    // 0.1 + 0.2 klassik: loyiha 0.3, haqiqiy 0.1+0.2 ≠ 0.30000000000000004 — satr bilan aniq 0
    expect(chetlanishHisob({ nom: 'Nol', loyiha: '0.3', haqiqiy: '0.30', dopusk_minus: '0', dopusk_plus: '0' })).toMatchObject({ farq: '0', ichida: true });
    // Faqat yuqori dopusk: pastga −1 — dopusk_minus yo'q = 0 → chetda
    expect(chetlanishHisob({ nom: 'Bir tomon', loyiha: '5', haqiqiy: '4', dopusk_plus: '3' })).toMatchObject({ farq: '-1', ichida: false });
    expect(chetlanishHisob({ nom: 'Dopusksiz', loyiha: '1', haqiqiy: '2' })).toMatchObject({ farq: '1', ichida: null });
    expect(chetlanishHisob({ nom: 'Yomon', loyiha: '1', haqiqiy: '2', dopusk_plus: '-1' }).xato).toBeTruthy();
    expect(chetlanishHisob({ nom: '', loyiha: '1', haqiqiy: '2' }).xato).toBeTruthy();
  });
  it('xulosa sonlari', () => {
    const x = chetlanishlarXulosa([
      { nom: 'a', loyiha: '0', haqiqiy: '1', dopusk_plus: '1' }, { nom: 'b', loyiha: '0', haqiqiy: '2', dopusk_plus: '1' },
      { nom: 'c', loyiha: '0', haqiqiy: '2' }, { nom: 'd', loyiha: 'x', haqiqiy: '2' },
    ]);
    expect([x.ichida, x.chetda, x.nomalum, x.xato]).toEqual([1, 1, 1, 1]);
  });
});

describe('geodezik nuqtalar (qo‘lda hisoblangan, metr → mm)', () => {
  it('razbivka: 3-4-5 uchburchak chegarada, 5.1 chetda, balandlik chetda', () => {
    // dx = 3 mm, dy = 4 mm → plan 5 mm = dopusk 5 → ichida; dz = +2 ≤ 3
    expect(nuqtaHisob({ nom: 'A1', x_l: '100.000', y_l: '200.000', z_l: '50.000', x_h: '100.003', y_h: '200.004', z_h: '50.002' }, 'razbivka', '5', '3'))
      .toMatchObject({ dx: '3', dy: '4', dz: '2', plan: 5, ichida: true });
    // dy = 5.1 mm > 5 → chetda
    expect(nuqtaHisob({ nom: 'A2', x_l: '100', y_l: '206', x_h: '100', y_h: '206.0051' }, 'razbivka', '5', '3')).toMatchObject({ dx: '0', dy: '5.1', plan: 5.1, ichida: false });
    // dz = −3.5 mm, |dz| > 3 → chetda (plan 1 mm ichida bo'lsa ham)
    expect(nuqtaHisob({ nom: 'A3', x_l: '106', y_l: '200', z_l: '50', x_h: '106.001', y_h: '200', z_h: '49.9965' }, 'razbivka', '5', '3')).toMatchObject({ dz: '-3.5', plan: 1, ichida: false });
    // dx² + dy² = 3² + 4.0001² = 25.0008… > 25 — yaxlitlangan plan 5.0 bo'lsa ham CHETDA
    const n = nuqtaHisob({ nom: 'A4', x_l: '0', y_l: '0', x_h: '0.003', y_h: '0.0040001' }, 'razbivka', '5', null);
    expect(n.plan).toBe(5);
    expect(n.ichida).toBe(false);
  });
  it('dopuski yo‘q o‘q — noma’lum; reper — hisoblanmaydi; xatolar', () => {
    expect(nuqtaHisob({ nom: 'B', x_l: '1', y_l: '1', z_l: '1', x_h: '1.001', y_h: '1', z_h: '1.001' }, 'syomka', '5', null).ichida).toBeNull();
    expect(nuqtaHisob({ nom: 'Rp1', z_l: '51.230' }, 'reper', null, null)).toMatchObject({ ichida: null, xato: null });
    expect(nuqtaHisob({ nom: 'C', x_l: '1', y_l: '2' }, 'razbivka', '5', null).xato).toBe('Haqiqiy koordinata');
    expect(nuqtaHisob({ nom: 'D', x_l: 'a', y_l: '2' }, 'razbivka', '5', null).xato).toBe('Koordinata son bo‘lsin');
  });
  it('asbob qiyoslash muddati', () => {
    expect(asbobYaroqli('2026-06-01', '2027-06-01', '2026-12-03')).toBe(true);
    expect(asbobYaroqli('2026-06-01', '2026-12-01', '2026-12-03')).toBe(false);
    expect(asbobYaroqli(null, '2027-06-01', '2026-12-03')).toBeNull();
  });
});

const NAZ = { ok: true, yozuvlar: [
  { id: 1, tartib: 1, harakat_id: 11, kirim_sana: '2026-12-01', nomi: 'Sement', birligi: 't', miqdor: 10, yetkazuvchi: 'A', qator_id: 100, sertifikat_raqam: 'S-1', sertifikat_amal_gacha: '2027-01-01',
    natija: 'qabul', tekshiruv_sana: '2026-12-01', holat: 'faol', lab_namuna: false },
  { id: 2, tartib: 2, harakat_id: 12, kirim_sana: '2026-12-02', nomi: 'Armatura', birligi: 't', miqdor: 4, natija: 'rad', izoh: 'Diametr', rad_miqdor: 4, qator_id: 101,
    tekshiruv_sana: '2026-12-02', holat: 'faol', lab_namuna: true },
  { id: 3, harakat_id: 13, natija: 'qabul' }, // buzuq — tashlanadi
], karantin: [{ nomi: 'Armatura', birligi: 't', miqdor: 4, nazorat_idlar: [2], sabab: 'Diametr' }] };

describe('server javobi chegarada', () => {
  it('kirish nazorati: faqat to‘liq qatorlar, {ok:true} siz — null', () => {
    const r = nazoratRoyxatOqi(NAZ)!;
    expect(r.yozuvlar.map((y) => y.id)).toEqual([1, 2]);
    expect(r.tashlandi).toBe(1);
    expect(r.karantin[0]).toEqual({ nomi: 'Armatura', birligi: 't', miqdor: 4, nazoratIdlar: [2], sabab: 'Diametr' });
    expect(nazoratRoyxatOqi({ ok: true })).toBeNull();
    expect(nazoratRoyxatOqi({ yozuvlar: [], karantin: [] })).toBeNull();
    expect(nazoratRoyxatOqi(null)).toBeNull();
  });
  it('faqat { ok: true } — bo‘sh emas, null (noma’lum)', () => {
    expect(nazoratRoyxatOqi({ ok: true })).toBeNull();
    expect(ijroRoyxatOqi({ ok: true })).toBeNull();
  });
});

describe('kirish jurnaliga nazorat ulash', () => {
  const k = (x: Partial<KirimYozuv> & { id: number }): KirimYozuv => ({ sana: '2026-12-01', nomi: 'Sement', birlik: 't', hajm: 10, yetkazuvchi: 'A', izoh: null, ombor: 'O', ...x });
  it('xarita bor: tekshirilmagan / qabul / rad + karantin ogohi', () => {
    const r = nazoratRoyxatOqi(NAZ)!;
    const xarita = new Map<number, NazoratYozuv>(r.yozuvlar.map((y) => [y.harakatId, y]));
    const j = kirishJurnali([k({ id: 11 }), k({ id: 12, nomi: 'Armatura', hajm: 4, sana: '2026-12-02' }), k({ id: 14, sana: '2026-12-03' })], '2026-12-01', '2026-12-31', xarita);
    expect(j.qatorlar.map((q) => [q.id, q.natija, q.sertifikat])).toEqual([[11, 'qabul', 'S-1'], [12, 'rad', null], [14, 'tekshirilmagan', null]]);
    expect(j.qatorlar[1].ogoh).toEqual(['sertifikat_yoq', 'rad_karantin']);
    expect(j.nazoratSon).toEqual({ tekshirilmagan: 1, qabul: 1, izohli: 0, rad: 1 });
  });
  it('xarita yo‘q: avvalgidek noma’lum', () => {
    const j = kirishJurnali([k({ id: 11 })], '2026-12-01', '2026-12-31');
    expect(j.qatorlar[0]).toMatchObject({ natija: 'nomalum', sertifikat: null, nazorat: null });
    expect(j.nazoratSon).toBeNull();
  });
});

const IJRO = { ok: true,
  sxemalar: [
    { id: 5, aosr_id: 70, aosr_raqam: 'A-1', qator_id: null, nom: 'Plita', sana: '2026-12-04', chizdi_fio: 'G', chetlanishlar: [], olchov_soni: 3, chetda_soni: 1 },
    { id: 6, aosr_id: null, qator_id: 3, nom: 'Devor', sana: '2026-12-05', chizdi_fio: 'G', chetlanishlar: [], olchov_soni: 2, chetda_soni: 0 },
  ],
  geodez: [{ id: 9, tur: 'razbivka', raqam: 'R-1', sana: '2026-12-03', qator_id: 50, asbob_nom: 'T', bajardi_fio: 'G', nuqtalar: [], imzochilar: [{ rol: 'loyihachi', topilmadi: true }] }],
};

describe('ijro to‘liqligi — haqiqiy holat', () => {
  it('АОСР orqali va to‘g‘ridan sxema; material rad; yashirin sxemasiz', () => {
    const ijro = ijroRoyxatOqi(IJRO)!;
    expect(ijro.geodez[0].imzochilar[0]).toMatchObject({ rol: 'loyihachi', topilmadi: true });
    const nz = nazoratRoyxatOqi(NAZ)!;
    const aosrBog = new Map([[70, [1]]]);
    const x = ijroXaritasi({ ijro, nazorat: nz.yozuvlar, aosrBog });
    const r = ijroToliqlik({
      qamrov: [
        { qator_id: 1, kod: '01', nom: 'Plita', birlik: 'м3', fakt_hajm: 5, yashirin: true, akt_bor: true },
        { qator_id: 2, kod: '02', nom: 'Gidroizolyatsiya', birlik: 'м2', fakt_hajm: 9, yashirin: true, akt_bor: false },
        { qator_id: 3, kod: '03', nom: 'Devor', birlik: 'м3', fakt_hajm: 4, yashirin: false, akt_bor: false },
        { qator_id: 101, kod: '04', nom: 'Armatura', birlik: 'т', fakt_hajm: 1, yashirin: false, akt_bor: false },
      ],
      aosrlar: [{ id: 70, raqam: 'A-1', holat: 'tasdiqlangan', materiallar_soni: 1 }], aosrBog, lab: [], xarita: x,
    });
    const b = new Map(r.qatorlar.map((q) => [q.qatorId, q]));
    expect(b.get(1)).toMatchObject({ sxema: 'chetda', malumQismToliq: false });
    expect(b.get(2)).toMatchObject({ sxema: 'yoq', sertifikat: 'bogsiz' });
    expect(b.get(3)).toMatchObject({ sxema: 'bor', sertifikat: 'bogsiz', malumQismToliq: true });
    expect(b.get(101)).toMatchObject({ sxema: 'kerak_emas', sertifikat: 'rad', malumQismToliq: false });
    expect(r.ijroSon).toEqual({ sxemaYoq: 1, sxemaChetda: 1, materialRad: 1 });
    expect(r.ijroMalum).toBe(true);
    expect(x.aosrSxema.get(70)?.map((s) => s.id)).toEqual([5]);
  });
});

describe('geodezist navbati', () => {
  it('АОСР kutmoqda, yashirin sxemasiz, kalendar bo‘yicha razbivka; tayyorlari chiqmaydi', () => {
    const ijro = ijroRoyxatOqi(IJRO)!;
    const n = geodezistNavbati({
      bugun: '2026-12-10',
      grafik: [
        { id: 50, kod: 'R1', nom: 'Fundament', bosh: '2026-12-08', tugash: '2026-12-30', holat: 'jarayonda', qatorId: 50 }, // razbivka bor — chiqmaydi
        { id: 51, kod: 'R2', nom: 'Karkas', bosh: '2026-12-05', tugash: '2026-12-30', holat: 'jarayonda', qatorId: 51 },    // boshlangan, razbivka yo'q
        { id: 52, kod: 'R3', nom: 'Tom', bosh: '2026-12-15', tugash: '2027-01-30', holat: 'reja', qatorId: 52 },             // 5 kundan keyin
        { id: 53, kod: 'R4', nom: 'Fasad', bosh: '2027-01-20', tugash: '2027-03-01', holat: 'reja', qatorId: 53 },           // uzoq — chiqmaydi
      ],
      aosrlar: [{ id: 70, raqam: 'A-1', holat: 'yangi' }, { id: 71, raqam: 'A-2', holat: 'yangi' }, { id: 72, raqam: 'A-3', holat: 'tasdiqlangan' }],
      aosrBog: new Map([[70, [1]], [71, [2]]]),
      qamrov: [
        { qator_id: 2, kod: '02', nom: 'Gidro', yashirin: true, fakt_hajm: 9 },  // АОСР 71 orqali chiqdi — takrorlanmaydi
        { qator_id: 7, kod: '07', nom: 'Drenaj', yashirin: true, fakt_hajm: 3 }, // sxemasiz
        { qator_id: 3, kod: '03', nom: 'Devor', yashirin: true, fakt_hajm: 4 },  // sxema bor
      ],
      ijro,
    });
    expect(n.map((x) => [x.kalit, x.tur])).toEqual([['g:51', 'razbivka'], ['aosr:71', 'syomka'], ['g:52', 'razbivka'], ['q:7', 'sxema']]);
    expect(n[0]).toMatchObject({ kechikish: 5, sabab: 'Ish boshlangan — razbivka akti yo‘q' });
  });
});

describe('kirish nazorati formasi tekshiruvi', () => {
  const b = { natija: 'qabul' as const, izoh: '', amalGacha: '', tekshiruvSana: '2026-12-20', bugun: '2026-12-22', kirimSana: '2026-12-19', radMiqdor: '10', hajm: 10 };
  it('to‘g‘ri forma — null', () => { expect(nazoratFormaXato(b)).toBeNull(); });
  it('natija yo‘q', () => { expect(nazoratFormaXato({ ...b, natija: null })).toBe('Natijani tanlang'); });
  it('rad — sabab majburiy', () => { expect(nazoratFormaXato({ ...b, natija: 'rad', izoh: 'ab' })).toBe('Sababini yozing'); });
  it('muddati o‘tgan sertifikat bilan qabul yo‘q', () => { expect(nazoratFormaXato({ ...b, amalGacha: '2026-12-19' })).toMatch(/muddati/); });
  it('o‘sha kuni tugagan sertifikat — yaroqli', () => { expect(nazoratFormaXato({ ...b, amalGacha: '2026-12-20' })).toBeNull(); });
  it('tekshiruv kirimdan oldin yoki kelajakda emas', () => {
    expect(nazoratFormaXato({ ...b, tekshiruvSana: '2026-12-18' })).toMatch(/Tekshiruv sanasi/);
    expect(nazoratFormaXato({ ...b, tekshiruvSana: '2026-12-23' })).toMatch(/Tekshiruv sanasi/);
  });
  it('rad miqdori 0 < x <= kirim', () => {
    const r = { ...b, natija: 'rad' as const, izoh: 'yoriq bor' };
    expect(nazoratFormaXato({ ...r, radMiqdor: '10' })).toBeNull();
    expect(nazoratFormaXato({ ...r, radMiqdor: '2,5' })).toBeNull();
    expect(nazoratFormaXato({ ...r, radMiqdor: '10.001' })).toMatch(/Rad miqdori/);
    expect(nazoratFormaXato({ ...r, radMiqdor: '0' })).toMatch(/Rad miqdori/);
  });
});