import { describe, expect, it } from 'vitest';
import { naryadImzolari, prostoyXulosa, sukutJavobgar, tabelQoralama, tabelXulosa, tabelYuk, talabTaklif, type MDavomat, type MImzo, type MProstoy } from './maydon';
import { kunlikBolimlar, hisobotXulosa, kunlikHisobotHujjat, type KunlikHisobot } from './kunlik-hisobot';
import { haftalikHisobla } from './haftalik';
import { jurnalYigish, type ManbaToplam } from '../ish-jurnali/yigish';

/* Sintetik ma'lumot (real nom/summa yo'q). Hamma kutilgan qiymat qo'lda hisoblangan. */
const D = (sana: string, kadr_id: number, soat: number, sabab: MDavomat['sabab'] = null, brigada_id: number | null = 1): MDavomat =>
  ({ sana, kadr_id, ism: `Ishchi ${kadr_id}`, brigada_id, soat, sabab, izoh: null, versiya: 1 });

describe('tabelQoralama — bir marta kiritish', () => {
  const azolar = [{ kadr_id: 2, ism: 'B' }, { kadr_id: 1, ism: 'A' }, { kadr_id: 3, ism: 'C' }];
  const davomat = [D('2026-12-20', 1, 8), D('2026-12-19', 1, 10), D('2026-12-18', 2, 9), D('2026-12-19', 2, 0, 'kasal'), D('2026-12-21', 1, 7)];
  it('shu kun yozuvi > oxirgi KELGAN kun taklifi > noma\'lum; ism bo\'yicha', () => {
    const q = tabelQoralama({ sana: '2026-12-21', azolar, davomat });
    expect(q.map((x) => [x.kadr_id, x.soat, x.manba, x.manbaSana])).toEqual([
      [1, 7, 'yozuv', '2026-12-21'],     // A: bugun yozilgan
      [2, 9, 'oldingi', '2026-12-18'],   // B: 19-da kasal (0) — taklif bo'lmaydi; oxirgi kelgan kun 18 (9 soat)
      [3, null, null, null],             // C: hech yozuv yo'q
    ]);
  });
  it('tabelYuk: faqat o\'zgargan; 0 soat sababsiz — xato; null yuborilmaydi', () => {
    const q = tabelQoralama({ sana: '2026-12-21', azolar, davomat });
    // A o'zgarmagan (7), B taklif (9) — yangi yozuv, C bo'sh
    expect(tabelYuk(q, davomat, '2026-12-21')).toEqual({ yuk: [{ kadr_id: 2, soat: 9, sabab: null }], sababKerak: [] });
    const q2 = q.map((x) => (x.kadr_id === 3 ? { ...x, soat: 0 } : x.kadr_id === 1 ? { ...x, soat: 7, sabab: 'kasal' as const } : x));
    // A: soat>0 bo'lsa sabab tashlanadi -> o'zgarmagan; C: 0 sababsiz -> xato
    expect(tabelYuk(q2, davomat, '2026-12-21')).toEqual({ yuk: [{ kadr_id: 2, soat: 9, sabab: null }], sababKerak: [3] });
  });
  it('tabelXulosa: brigadalar bo\'yicha keldi, odam-soat, kelmadi sababi', () => {
    const d = [D('2026-12-21', 1, 8, null, 1), D('2026-12-21', 2, 10.5, null, 1), D('2026-12-21', 3, 0, 'kasal', 1), D('2026-12-21', 4, 6, null, null), D('2026-12-20', 5, 8, null, 1)];
    const x = tabelXulosa(d, [{ id: 1, nom: '1-brigada' }], '2026-12-21');
    expect(x.keldi).toBe(3);
    expect(x.soat).toBe(24.5);               // 8 + 10.5 + 6
    expect(x.brigadalar[0]).toEqual({ brigadaId: 1, nom: '1-brigada', keldi: 2, soat: 18.5, kelmadi: { kasal: 1 }, odamlar: ['Ishchi 1', 'Ishchi 2'] });
    expect(x.brigadalar[1].nom).toBeNull(); // brigadasiz oxirida
  });
});

describe('to\'xtalish', () => {
  const P = (id: number, soat: number, sabab: MProstoy['sabab'], javobgar: MProstoy['javobgar'], odam_soni: number | null, holat: MProstoy['holat'] = 'faol', sana = '2026-12-21'): MProstoy =>
    ({ id, sana, soat, sabab, javobgar, qator_id: null, ish: null, brigada_id: null, brigada: null, odam_soni, izoh: null, holat, bekor_sabab: null });
  it('sukut javobgar serverdagi bilan bir xil', () => {
    expect([sukutJavobgar('ob_havo'), sukutJavobgar('material_yoq'), sukutJavobgar('front_yoq'), sukutJavobgar('texnika'), sukutJavobgar('buyurtmachi'), sukutJavobgar('boshqa')])
      .toEqual(['tabiat', 'pudratchi', 'buyurtmachi', 'pudratchi', 'buyurtmachi', 'nomalum']);
  });
  it('xulosa: bekor kirmaydi; odam-soat faqat ma\'lumlar bo\'yicha, to\'liq emas belgisi', () => {
    const x = prostoyXulosa([P(1, 3.5, 'ob_havo', 'tabiat', 6), P(2, 2, 'material_yoq', 'yetkazuvchi', null), P(3, 1, 'ob_havo', 'tabiat', 4), P(4, 5, 'texnika', 'pudratchi', 2, 'bekor')]);
    expect(x.soni).toBe(3);
    expect(x.soat).toBe(6.5);                                   // 3.5 + 2 + 1
    expect(x.odamSoat).toEqual({ qiymat: 25, toliqEmas: true }); // 3.5×6 + 1×4 = 25; 2-qatorda odam soni yo'q
    expect(x.sabab).toEqual([{ sabab: 'ob_havo', soat: 4.5, soni: 2 }, { sabab: 'material_yoq', soat: 2, soni: 1 }]);
    expect(x.javobgar).toEqual([{ javobgar: 'yetkazuvchi', soat: 2 }, { javobgar: 'tabiat', soat: 4.5 }]);
  });
  it('bo\'sh — odam-soat noma\'lum (null), 0 emas', () => {
    expect(prostoyXulosa([]).odamSoat).toEqual({ qiymat: null, toliqEmas: false });
  });
});

describe('talabnoma va imzo', () => {
  it('miqdor taklifi faqat smeta hajmi musbat bo\'lsa', () => {
    expect(talabTaklif({ hajm: 10.15 })).toBe(10.15);
    expect(talabTaklif({ hajm: null })).toBeNull();
    expect(talabTaklif({ hajm: 0 })).toBeNull();
  });
  it('naryad imzolari: ikkala rol bo\'lsa to\'liq', () => {
    const I = (naryad_id: number, rol: MImzo['rol']): MImzo => ({ naryad_id, rol, imzoladi_actor_id: 1, imzolandi: '2026-12-21T10:00:00Z', naryad_holat: 'bajarildi', naryad_versiya: 2, izoh: null });
    expect(naryadImzolari([I(5, 'master')], 5).toliq).toBe(false);
    expect(naryadImzolari([I(5, 'master'), I(5, 'brigadir'), I(6, 'master')], 5).toliq).toBe(true);
    expect(naryadImzolari([I(6, 'master')], 5).master).toBeNull();
  });
});

describe('kunlik hisobot', () => {
  it('bo\'limlar: faqat shu kun, qator bo\'yicha yig\'iladi, 0 tashlanadi', () => {
    const b = kunlikBolimlar({
      sana: '2026-12-21',
      fakt: [
        { sana: '2026-12-21', qatorId: 7, kod: 'E06-001', nom: 'Beton', birlik: 'm3', hajm: 2.5 },
        { sana: '2026-12-21', qatorId: 7, kod: 'E06-001', nom: 'Beton', birlik: 'm3', hajm: 1.25 },
        { sana: '2026-12-21', qatorId: 8, kod: 'E01-001', nom: 'Qazish', birlik: 'm3', hajm: 0 },
        { sana: '2026-12-20', qatorId: 9, kod: 'E01-002', nom: 'Kecha', birlik: 'm3', hajm: 5 },
      ],
      texnika: [{ sana: '2026-12-21', mashinaId: 1, mashina: 'Kran', raqam: '01A', haydovchilar: [], reysSoni: 2, km: null, soat: 6, normaL: null, faktL: null, quyildiL: null, olchovsiz: 0 }],
      fotoSoni: 3, izoh: '  ',
    });
    expect(b).toEqual({ fakt: [{ kod: 'E06-001', nom: 'Beton', birlik: 'm3', hajm: 3.75 }], texnika: [{ nom: 'Kran', raqam: '01A', reys: 2, soat: 6, km: null }], foto: { soni: 3 }, izoh: null });
  });
  const h: KunlikHisobot = {
    id: 1, obyekt_id: 100, sana: '2026-12-21', raqam: 'ЕО-1/2026', versiya: 2, yaratildi: '2026-12-21T12:00:00Z',
    tarkib: {
      sana: '2026-12-21', obyekt: 'Sintetik obyekt',
      odamlar: [{ kadr_id: 1, ism: 'A', brigada: '1-brigada', soat: 8, sabab: null }, { kadr_id: 2, ism: 'B', brigada: null, soat: 0, sabab: 'kasal' }, { kadr_id: 3, ism: 'C', brigada: '1-brigada', soat: 10.5, sabab: null }],
      prostoy: [{ id: 1, soat: 2, sabab: 'material_yoq', javobgar: 'yetkazuvchi', ish: 'Beton', brigada: null, odam_soni: 4, izoh: null }],
      material_sorov: [{ nomi: 'Beton B25', birlik: 'm3', miqdor: 4.5, kerak_sana: '2026-12-23' }],
      fakt: [{ kod: 'E06-001', nom: 'Beton', birlik: 'm3', hajm: 3.75 }], texnika: [], foto_soni: null, izoh: null,
    },
  };
  it('xulosa qo\'lda hisoblangan', () => {
    expect(hisobotXulosa(h.tarkib)).toEqual({ keldi: 2, kelmadi: 1, odamSoat: 18.5, prostoySoat: 2, ishSoni: 1, texnikaSoni: 0, talabSoni: 1 });
  });
  it('eksport: xlsx baytlari va fayl nomida raqam', () => {
    const r = kunlikHisobotHujjat(h);
    expect(r.bytes.length).toBeGreaterThan(1000);
    expect(r.bytes[0]).toBe(0x50); expect(r.bytes[1]).toBe(0x4b); // zip (xlsx)
    expect(r.faylNomi).toContain('ЕО-1');
    expect(r.faylNomi.endsWith('.xlsx')).toBe(true);
  });
});

describe('ish jurnali va haftalik: to\'xtalish ixtiyoriy manba', () => {
  const bosh: ManbaToplam = {
    fakt: { ok: true, qatorlar: [] }, odam: { ok: true, qatorlar: [] }, naryad: { ok: true, qatorlar: [] }, texnika: { ok: true, qatorlar: [] },
    material: { ok: true, qatorlar: [] }, aosr: { ok: true, qatorlar: [] }, lab: { ok: true, qatorlar: [] }, murojaat: { ok: true, qatorlar: [] }, foto: { ok: true, qatorlar: [] },
  };
  const pr = (sana: string, soat: number, sabab: string) => ({ sana, soat, sabab, javobgar: 'tabiat', ish: null, brigada: null, odamSoni: null, izoh: null });
  it('manba berilmasa — jurnal va haftalik avvalgidek (prostoy kaliti yo\'q)', () => {
    const j = jurnalYigish(bosh, '2026-12-15', '2026-12-21');
    expect(j.yoq).toEqual([]);
    expect('prostoy' in haftalikHisobla(bosh, '2026-12-15', '2026-12-21', { ok: true, kechikmoqda: 0 })).toBe(false);
  });
  it('manba berilsa — kunga tushadi, hafta yig\'indisi qo\'lda', () => {
    const m: ManbaToplam = { ...bosh, prostoy: { ok: true, qatorlar: [pr('2026-12-16', 3, 'ob_havo'), pr('2026-12-16', 1.5, 'material_yoq'), pr('2026-12-20', 2, 'ob_havo'), pr('2026-12-22', 9, 'texnika')] } };
    const j = jurnalYigish(m, '2026-12-15', '2026-12-21');
    expect(j.kunlar.find((k) => k.sana === '2026-12-16')?.prostoylar?.length).toBe(2);
    expect(haftalikHisobla(m, '2026-12-15', '2026-12-21', { ok: true, kechikmoqda: 0 }).prostoy).toEqual({ soni: 3, soat: 6.5, sabablar: [{ sabab: 'ob_havo', soat: 5 }, { sabab: 'material_yoq', soat: 1.5 }] });
  });
  it('server yangilanmagan — sabab bilan «ma\'lumot yo\'q», haftalikda null', () => {
    const m: ManbaToplam = { ...bosh, prostoy: { ok: false, sabab: 'Server hali yangilanmagan' } };
    expect(jurnalYigish(m, '2026-12-15', '2026-12-21').yoq).toEqual([{ bolim: 'prostoy', sabab: 'Server hali yangilanmagan' }]);
    expect(haftalikHisobla(m, '2026-12-15', '2026-12-21', { ok: true, kechikmoqda: 0 }).prostoy).toBeNull();
  });
});
