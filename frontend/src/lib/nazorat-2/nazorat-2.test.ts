import { describe, expect, it } from 'vitest';
import { kechikishHisobla } from './kechikish';
import { materialHisobla } from './material';
import { oyHisobla, oyOxiri, oyUlushlari } from './oy';
import { arzonNamuna, BUGUN, grafikNamuna, kechikishNamuna, materialNamuna, oyNamuna, qarzNamuna } from './namuna.fixture';

const toza = (s: string | null) => (s ?? '').replace(/[\u00a0\u202f]/g, ' ');

describe('Kim kechiktiryapti', () => {
  it('xulosa: nechta ish, nechta odam, eng uzog‘i kim', () => {
    const n = kechikishHisobla(kechikishNamuna());
    expect(n.bosh).toBe('5 ta ish kechikyapti, 5 ta odam yoki tomonda.'); expect(n.ikkinchi).toContain('Buyurtmachi, 15 kun'); expect(n.birinchi?.yol).toBe('/admin/qarzdorlik');
    expect(n.kimlar[1].ishlar.map((i) => i.nom)).toEqual(['Qolip o‘rnatish']); // vaqtidagi ish kechikkanlar ichida ko'rinmaydi
    expect(n.kimlar[2]).toMatchObject({ nom: 'PTO', tur: 'ism tizimda yozilmagan' }); expect(n.kimlar[2].ishlar[0].yol).toBe('/admin/f2-tayyorlash?obyekt=1');
  });
  it('javobgar yozilmagan bo‘lsa taxmin qilinmaydi; sanasiz ish alohida aytiladi', () => {
    const x = kechikishNamuna(); x.kimlar = [{ kim_tur: 'noaniq', kim: null, ochiq: 1, kechikkan: 0, sanasiz: 1, eng_kun: 0, ishlar: [{ ...x.kimlar[0].ishlar[0], kech: null }] }]; x.jami = { ochiq: 1, kechikkan: 0, sanasiz: 1, kim_soni: 0 };
    const n = kechikishHisobla(x); expect(n.kimlar[0].nom).toBe('Javobgar yozilmagan'); expect(n.bosh).toContain('sana yozilmagan'); expect(n.birinchi).toBeNull(); expect(n.izohlar[0]).toContain('1 ta ishda sana yo‘q');
  });
  it('hammasi vaqtida va umuman ish yo‘q — ikki xil gap', () => {
    const x = { ...kechikishNamuna(), kimlar: [] };
    expect(kechikishHisobla({ ...x, jami: { ochiq: 3, kechikkan: 0, sanasiz: 0, kim_soni: 0 } }).bosh).toContain('hammasi vaqtida');
    expect(kechikishHisobla({ ...x, jami: { ochiq: 0, kechikkan: 0, sanasiz: 0, kim_soni: 0 } }).bosh).toBe('Ochiq ish yo‘q.');
  });
});

describe('Material: smeta va haqiqat', () => {
  it('eng katta yo‘qotish birinchi: arzon yopilgan F-2', () => {
    const n = materialHisobla(materialNamuna(), { tur: 'tayyor', d: arzonNamuna() });
    expect(toza(n.bosh)).toBe('F-2 da material haqiqiy narxidan arzon yopilgan: 2 500 so‘m zarar.'); expect(n.birinchi).toMatchObject({ matn: 'Beton', yol: '/admin/taminot-nazorat' });
    expect(toza(n.ikkinchi)).toContain('smetadan ko‘p olingan: 1 800');
  });
  it('haqiqiy narx yo‘q — «arzon yopilmagan» deyilmaydi, noma’lumligi aytiladi', () => {
    const n = materialHisobla(materialNamuna(), { tur: 'narx_yoq' }); expect(n.bosh).not.toContain('F-2'); expect(n.izohlar[0]).toContain('bilib bo‘lmaydi');
  });
  it('farq bor, narx yo‘q; umuman solishtirilmagan; hammasi joyida', () => {
    const x = materialNamuna(); for (const r of Object.values(x.royxat)) { r.summa = r.soni ? null : 0; }
    expect(materialHisobla(x, { tur: 'narx_yoq' }).bosh).toContain('summasi noma’lum');
    for (const r of Object.values(x.royxat)) { r.soni = 0; r.summa = 0; r.top = []; }
    expect(materialHisobla(x, { tur: 'narx_yoq' }).bosh).toContain('katta farq topilmadi');
    x.qamrov.solishtirildi = 0; expect(materialHisobla(x, { tur: 'narx_yoq' }).bosh).toContain('Solishtirib bo‘lmadi');
  });
});

describe('Bu oy nima kerak', () => {
  it('oy oxiri', () => { expect(oyOxiri('2026-12-23')).toBe('2026-12-31'); expect(oyOxiri('2027-02-01')).toBe('2027-02-28'); });
  it('ulush: o‘tgan razdel to‘liq, oydan oshgani ish kuniga qarab, keyingi oy kirmaydi, grafiksizi sanaladi', () => {
    const u = oyUlushlari(grafikNamuna(), BUGUN);
    // 101: 21-dekabrdan 16 ish kuni -> 7-yanvar; bugundan 14 ish kuni, shundan 8 tasi dekabrda (yakshanba 27.12 va 03.01 dam)
    expect(u.ulush).toEqual({ 100: 1, 101: 0.5714 }); expect(u.kech).toEqual([100]);
    expect(u.grafiksizRazdel).toBe(2); expect(u.grafiksizObyekt.map((o) => o.nom)).toEqual(['A', 'B']);
  });
  it('hujjatdagi misol: 1 362,50 kerak, qarz 100, 1 262,50 yetmaydi', () => {
    const n = oyHisobla(oyNamuna(), oyUlushlari(grafikNamuna(), BUGUN), qarzNamuna());
    expect([n.kerak, n.kutilgan, n.yetmaydi]).toEqual([1362.5, 100, 1262.5]); expect(n.birinchi?.yol).toBe('/admin/qarzdorlik'); expect(n.ikkinchi).toContain('yetmaydi');
  });
  it('qarz noma’lum — «yetadi» ham «yetmaydi» ham deyilmaydi', () => {
    const u = oyUlushlari(grafikNamuna(), BUGUN);
    for (const q of [null, qarzNamuna([{ shartnoma_id: 1, raqam: null as unknown as string, kontragent: 'X', qarz_qqs_bilan: 5, nds_foiz: null, dan: '2026-01-01' }])]) {
      const n = oyHisobla(oyNamuna(), u, q); expect(n.kutilgan).toBeNull(); expect(n.yetmaydi).toBeNull(); expect(n.ikkinchi).toContain('noma’lum');
    }
  });
  it('hisob to‘liq bo‘lmasa «kamida» deyiladi va «yetadi» deb va’da qilinmaydi', () => {
    const u = oyUlushlari(grafikNamuna(), BUGUN); const katta = qarzNamuna(); katta.tolanmagan.shartnomalar[0].qarz_qqs_bilan = 1_000_000;
    const n = oyHisobla(oyNamuna(), u, katta); expect(n.bosh).toContain('kamida'); expect(n.ikkinchi).toContain('hisob to‘liq emas');
    const t = oyHisobla(oyNamuna(), { ...u, grafiksizRazdel: 0, grafiksizObyekt: [] }, katta); expect(t.bosh).not.toContain('kamida'); expect(t.ikkinchi).toContain('to‘lasa yetadi');
  });
  it('grafik yo‘q — nol emas, «aytib bo‘lmaydi»', () => {
    const g = grafikNamuna(); g.obyektlar = [g.obyektlar[1]]; const n = oyHisobla(oyNamuna(), oyUlushlari(g, BUGUN), qarzNamuna());
    expect(n.kerak).toBeNull(); expect(n.bosh).toContain('aytib bo‘lmaydi'); expect(n.birinchi?.yol).toBe('/admin/grafik?obyekt=2');
  });
});
