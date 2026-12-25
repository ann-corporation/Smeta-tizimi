import { describe, expect, it } from 'vitest';
import { ishQamrovi } from './aosr-resurs';
import { faqatIshlar } from './aosr-tekshiruv';
import { coverageTurBilan } from './aosr-resurs';
import { keyingiAosrRaqam } from './aosr-zanjir';
import { raqamTekshiruv } from './ijro-tayyorla';
import { qabulTekshir } from './naryad/qabul-tekshir';
import { takliflar, type TaklifManba } from './jurnallar/taklif';
import { ASBOB_KATALOG, asbobKalitYoli, asbobMos } from '../qobiq/asbobKatalog';

describe('AOSR ish soni: material qatori ish emas (bitta qoida)', () => {
  const cov = [
    { qator_id: 1, kat: null }, { qator_id: 2, kat: null }, { qator_id: 3, kat: 'МАТ' },
  ];
  const meta = [{ id: 1, tur: 'bl' }, { id: 2, tur: 'mat' }, { id: 3, tur: 'mat' }];
  it('kategoriyasiz material ham chiqariladi va AOSR sahifasi qoidasi bilan teng', () => {
    expect(ishQamrovi(cov, meta).map((x) => x.qator_id)).toEqual([1]);
    expect(ishQamrovi(cov, meta)).toEqual(faqatIshlar(coverageTurBilan(cov, meta)));
  });
});

describe('AOSR raqami: bekor qilingan raqam qayta berilmaydi', () => {
  it('bekor №1 -> keyingisi 2; bo‘shliq deb ham sanalmaydi', () => {
    expect(keyingiAosrRaqam([{ raqam: '1', holat: 'bekor' }])).toBe(2);
    expect(keyingiAosrRaqam([{ raqam: '1', holat: 'yangi' }, { raqam: '2', holat: 'bekor' }, { raqam: '3', holat: 'bekor' }])).toBe(4);
    expect(raqamTekshiruv([{ raqam: '2' }], [{ raqam: '1' }]).yoq).toEqual([]);
  });
});

describe('Naryad qabuli hajm talab qiladi', () => {
  it('bo‘sh/manfiy — «bosh», hammasi nol — «nol», qisman nol — o‘tadi', () => {
    expect(qabulTekshir([10, null])).toBe('bosh');
    expect(qabulTekshir([-1])).toBe('bosh');
    expect(qabulTekshir([])).toBe('bosh');
    expect(qabulTekshir([0, 0])).toBe('nol');
    expect(qabulTekshir([0, 4])).toBeNull();
  });
});

describe('Beton jurnali taklifi: beton yuzasidagi ish betonlash emas', () => {
  const fakt = (qatorId: number, nom: string) => ({ qatorId, nom, hajm: 1, birlik: 'м3', sana: '2026-12-01', aktId: 1 });
  const manba = (noms: string[]) => ({ fakt: noms.map((n, i) => fakt(i + 1, n)), lab: [], material: [], yozuvlar: [] }) as unknown as TaklifManba;
  it('suvoq, izolyatsiya va dyubel otish taklif qilinmaydi; haqiqiy betonlash qoladi', () => {
    const r = takliflar('beton', manba([
      'Оштукатуривание поверхностей по бетону', 'Изоляция покрытий плитами WOOLAN', 'Пристрелка дюбелями к бетону', 'Окраска по бетону',
      'Устройство бетонной подготовки', 'Бетонирование колонн',
    ]));
    expect(r.map((x) => x.qiymatlar.konstruksiya)).toEqual(['Устройство бетонной подготовки', 'Бетонирование колонн']);
  });
});

describe('Asboblar qidiruvi', () => {
  const tr = (s: string) => s;
  const top = (q: string) => ASBOB_KATALOG.asboblar.filter((a) => asbobMos(a, q, tr)).map((a) => a.kod);
  it('«jurnal» Qurilish maydonini topadi va jurnal tabini ochadi', () => {
    expect(top('jurnal')).toContain('maydon');
    expect(top('журнал')).toContain('maydon');
    const m = ASBOB_KATALOG.asboblar.find((a) => a.kod === 'maydon')!;
    expect(asbobKalitYoli(m, 'jurnal', tr)).toBe('/q/a/maydon?tab=jurnal');
    expect(asbobKalitYoli(m, 'maydon', tr)).toBeNull();
  });
  it('tez-tez qidiriladigan nomlar o‘z asbobini topadi', () => {
    expect(top('akt')).toContain('f2');
    expect(top('aosr')).toContain('aosr');
    expect(top('tabel')).toContain('tabel');
    expect(top('naryad')).toContain('naryad');
    expect(top('m-29')).toContain('m29');
    expect(top('sverka')).toContain('sverka');
  });
});
