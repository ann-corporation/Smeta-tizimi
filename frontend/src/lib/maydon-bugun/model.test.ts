import { describe, expect, it } from 'vitest';
import { bugunIshlari, materialEhtiyoji, meyorChiqim, qabulFarqi, sanoqQatorlari, songa, ulushHajm } from './model';
import { ishJurnaliVaragi, m4Varagi, m7Varagi, sanoqVaragi, tushuntirishVaragi } from './hujjatlar';
import { hujjatKorinishi } from '../hujjat-yozuvchi/korinish';
import type { M29SkladQator, M29SmetaQator } from '../m29';

const ish = (id: number, kod: string, qoldiq: number | null, fakt: number | null = 0) => ({ qator_id: id, kod, nom: `Ish ${id}`, birlik: 'm3', smeta_hajm: 100, fakt_hajm: fakt, qoldiq_hajm: qoldiq });
const smeta: M29SmetaQator[] = [
  { id: 1, ota_id: null, tur: 'bl', kod: 'BL-1', nom: 'Beton quyish', birlik: 'm3', hajm: 100, narx: null, norma: null, kat: null },
  { id: 2, ota_id: 1, tur: 'mat', kod: 'M-1', nom: 'Beton B25', birlik: 'm3', hajm: 102, narx: null, norma: null, kat: 'МАТ' },
  { id: 3, ota_id: 1, tur: 'rs', kod: 'CH-1', nom: 'Ishchi', birlik: 'чел-ч', hajm: 300, narx: null, norma: null, kat: 'ЧЕЛ' },
];
const sklad: M29SkladQator[] = [
  { operatsiya: 'prixod', sana: '2026-12-01', nomi: 'Beton B25', birligi: 'm3', obyomi: 8 },
  { operatsiya: 'rasxod', sana: '2026-12-02', nomi: 'Beton B25', birligi: 'm3', obyomi: 3 },
];

describe('bugunIshlari', () => {
  it('avval kechikkan, keyin bugungi reja, keyin kecha ishlangan; kechagi va bugungi fakt yig‘iladi', () => {
    const r = bugunIshlari({
      ishlar: [ish(1, 'A-1', 5), ish(2, 'A-2', 5), ish(3, 'A-3', 5), ish(4, 'A-4', 5)],
      grafik: [{ id: 3, kechikmoqda: true }, { id: 4, kechikmoqda: false, bosh: '2026-12-20', tugash: '2026-12-30' }],
      fakt: [{ qatorId: 2, hajm: 1.5, sana: '2026-12-25' }, { qatorId: 2, hajm: 0.5, sana: '2026-12-25' }, { qatorId: 1, hajm: 2, sana: '2026-12-26' }],
      bugun: '2026-12-26', kecha: '2026-12-25',
    });
    expect(r.map((x) => x.qator_id)).toEqual([3, 4, 2, 1]);
    expect(r[2].kecha).toBe(2);
    expect(r[3].bugunKiritilgan).toBe(2);
  });
  it('ulush va son', () => {
    expect(ulushHajm(10, 25)).toBe(2.5);
    expect(ulushHajm(null, 50)).toBeNull();
    expect(ulushHajm(0, 50)).toBeNull();
    expect(songa('2,5')).toBe(2.5);
    expect(songa('abc')).toBeNull();
  });
});

describe('material, qabul, sanoq, me’yor', () => {
  it('kerak = norma × hajm; sklad qoldig‘i 5, yetmaydi 5.2; mehnat resursi kirmaydi', () => {
    const r = materialEhtiyoji(smeta, new Map([[1, 10]]), sklad);
    expect(r.materiallar).toHaveLength(1);
    expect(r.materiallar[0]).toMatchObject({ kerak: 10.2, skladda: 5, yetmaydi: 5.2 });
  });
  it('sklad yozuvi yo‘q material — noma’lum (0 emas)', () => {
    expect(materialEhtiyoji(smeta, new Map([[1, 10]]), []).materiallar[0]).toMatchObject({ skladda: null, yetmaydi: null });
  });
  it('qabul farqi', () => {
    expect(qabulFarqi(10, 9.5)).toEqual({ farq: -0.5, holat: 'kam' });
    expect(qabulFarqi(10, 10).holat).toBe('teng');
    expect(qabulFarqi(null, 4)).toEqual({ farq: null, holat: 'noma_lum' });
  });
  it('sanoq: kiritilmagan qator farqi null', () => {
    const r = sanoqQatorlari([{ kalit: 'a', nomi: 'A', birligi: 't', qoldiq: 5 }, { kalit: 'b', nomi: 'B', birligi: 't', qoldiq: 2 }], { 'a|t': '4,5' });
    expect(r[0]).toMatchObject({ sanaldi: 4.5, farq: -0.5 });
    expect(r[1]).toMatchObject({ sanaldi: null, farq: null });
  });
  it('me’yor: fakt 2 × (102/100) = 2.04; chiqim 3 → ortiqcha 0.96', () => {
    const r = meyorChiqim({ smeta, sklad, davr: '2026-12', ishlar: [ish(1, 'BL-1', 98, 2)] });
    expect(r[0]).toMatchObject({ norma: 2.04, chiqim: 3, farq: 0.96, ortiqcha: true });
  });
});

describe('inventarizatsiya ro‘yxati', () => {
  it('sanoq, farq, sanalmagan qatorlar soni va komissiya imzolari — ismlar o‘ylab topilmaydi', () => {
    const b = sanoqVaragi({ sklad: 'Sklad', sana: '2026-12-26', qatorlar: sanoqQatorlari([{ kalit: 'a', nomi: 'Sement', birligi: 't', qoldiq: 5 }, { kalit: 'b', nomi: 'Qum', birligi: 'm3', qoldiq: 2 }], { 'a|t': '4' }) });
    const matn = hujjatKorinishi(b)[0].qatorlar.flatMap((q) => q.kataklar.map((k) => k.matn)).join('\n');
    for (const x of ['ИНВЕНТАРИЗАЦИОННАЯ ОПИСЬ', 'на 26.12.2026', 'Sement', 'таких: 1', 'Председатель комиссии: ____', 'Члены комиссии: ____', 'Материально ответственное лицо', 'их заполняет бухгалтерия']) expect(matn).toContain(x);
  });
});

describe('hujjat varaqlari ochiladi', () => {
  it('jurnal, M-4, M-7, opis, tushuntirish ko‘rinish modeliga o‘qiladi', () => {
    const q = { obyekt: 'Sinov obyekt', sana: '2026-12-26', nakladnoy: '15', yetkazuvchi: 'Sinov', zayavka: null, nom: 'Beton', birlik: 'm3', kutilgan: 10, keldi: 9, yaroqsiz: null, izoh: '' };
    const hammasi = [
      ishJurnaliVaragi({ obyekt: 'Sinov obyekt', sana: '2026-12-26', obHavo: 'Ochiq', muammo: '', odamlar: null, texnika: [], ishlar: [{ kod: 'BL-1', nom: 'Beton', birlik: 'm3', hajm: 2 }], materiallar: [] }),
      m4Varagi(q), m7Varagi({ ...q, farq: -1 }),
      sanoqVaragi({ sklad: 'Sklad', sana: '2026-12-26', qatorlar: sanoqQatorlari([{ kalit: 'a', nomi: 'A', birligi: 't', qoldiq: 5 }], {}) }),
      tushuntirishVaragi({ obyekt: 'Sinov obyekt', sana: '2026-12-26', qatorlar: [{ kalit: 'k', nom: 'Beton', birlik: 'm3', norma: 2, chiqim: 3, farq: 1, ortiqcha: true, ishlar: [], izoh: 'sabab' }] }),
    ];
    for (const b of hammasi) expect(hujjatKorinishi(b)[0].qatorlar.length).toBeGreaterThan(3);
  });
});
