/** Guruh B sof mantiqi: AOSR ommaviy taklif, oy topshirish tekshiruvlari, ekran blanklari. Sintetik ma'lumot. */
import { describe, expect, it } from 'vitest';
import { oyBoyicha, ommaviyTakliflar, pasportMatni } from './aosr-ommaviy';
import { yetishmayotganlar, type QatorMeta } from './ijro-tayyorla';
import { ilovaHujjatlar, reestrVaraq, tayyorlik, tekshiruvlar, type TopshirishManba } from './oy-topshirish';
import { predpisaniyaVaraq } from './ekran-blank';
import type { AosrCoverage } from '../api/t2-aosr';
import type { NazoratYozuv } from './quruvchi/sifat';

const c = (qator_id: number, nom: string, p: Partial<AosrCoverage> = {}): AosrCoverage => ({ qator_id, obyekt_id: 1, nom, kod: null, birlik: 'м3', kat: null, fakt_hajm: 5, yashirin: true, akt_bor: false, ...p });
const meta: QatorMeta[] = [
  { id: 1, ota_id: null, tartib: 1, tur: 'razdel', nom: 'Фундамент' },
  { id: 2, ota_id: 1, tartib: 2, tur: 'ish', nom: 'Подготовка' },
  { id: 3, ota_id: 1, tartib: 3, tur: 'ish', nom: 'Армирование' },
  { id: 4, ota_id: 3, tartib: 4, tur: 'resurs', nom: 'Арматура' },
];
const cov = [c(2, 'Подготовка'), c(3, 'Армирование'), c(4, 'Арматура', { kat: 'МАТ', birlik: 'т', yashirin: false })];
const yozuv = (p: Partial<NazoratYozuv>): NazoratYozuv => ({
  id: 1, tartib: 1, harakatId: 1, kirimSana: '2026-11-02', nomi: 'Арматура', birligi: 'т', miqdor: 1, yetkazuvchi: null, qatorId: 4, yetkazuvchiHujjat: null, yetkazuvchiHujjatSana: null,
  sertifikatTuri: 'pasport', sertifikatRaqam: 'P-1', sertifikatSana: '2026-11-01', sertifikatBergan: null, sertifikatAmalGacha: null, documentId: null, fayl: null, natija: 'qabul', izoh: null, radMiqdor: null,
  tekshirdi: null, tekshiruvSana: '2026-11-03', labNamuna: false, labProtokolId: null, labRaqam: null, labNatija: null, holat: 'faol', yopishSabab: null, ...p,
});

describe('AOSR ommaviy taklif', () => {
  const asos = { guruhlar: yetishmayotganlar(cov, meta), coverage: cov, meta, imzochilar: new Map(), nazorat: [yozuv({})] };

  it('har ishga bitta qoralama; fakt sanasi va imzochi yo‘q bo‘lsa bo‘sh va belgilangan', () => {
    const h = ommaviyTakliflar({ ...asos, fakt: { links: [], aktlar: [] } });
    expect(h.map((x) => x.qatorId)).toEqual([2, 3]);
    for (const x of h) {
      expect(x.malumot.sana).toBeUndefined();
      expect(x.malumot.tugash_sana).toBeUndefined();
      expect(x.malumot.holat).toBe('yangi');
      expect((x.malumot.komissiya ?? []).every((k) => !k.fio)).toBe(true);
      expect(x.yetishmaydi).toContain('sanalar');
    }
  });

  it('pasport materialga qo‘shiladi, oy filtri va oldingi/keyingi ish', () => {
    const h = ommaviyTakliflar({ ...asos, fakt: { links: [{ akt_id: 9, qator_id: 3 }], aktlar: [{ id: 9, sana: '2026-11-15' }] } });
    const arm = h.find((x) => x.qatorId === 3)!;
    expect(arm.malumot.materiallar).toContain('Паспорт № P-1 от 01.11.2026');
    expect(arm.pasportli).toBe(1);
    expect(arm.oylar).toEqual(['2026-11']);
    expect(arm.oldingiIsh).toBe('Подготовка');
    expect(h.find((x) => x.qatorId === 2)!.malumot.keyingi_ishlar).toBe('Армирование');
    expect(oyBoyicha(h, '2026-10').map((x) => x.qatorId)).toEqual([2]);
  });

  it('rad etilgan kirim pasporti olinmaydi; faktsiz ish taklif qilinmaydi', () => {
    expect(pasportMatni(cov[2], [yozuv({ natija: 'rad' })])).toBe('');
    const nol = [c(2, 'Подготовка', { fakt_hajm: 0 })];
    expect(ommaviyTakliflar({ ...asos, guruhlar: yetishmayotganlar(nol, meta), coverage: nol, fakt: { links: [], aktlar: [] } })).toEqual([]);
  });
});

describe('oy topshirish', () => {
  const bosh: TopshirishManba = { tasdiqlangan: false, oy: '2026-11', qamrov: null, aosrlar: null, sinov: null, protokollar: null, nazorat: null, ijro: null };

  it('o‘qilmagan manba «noma’lum», bajarilgan emas', () => {
    const t = tekshiruvlar(bosh);
    expect(t.filter((x) => x.holat === 'nomalum').map((x) => x.kod)).toEqual(['fakt', 'ortiqcha', 'aosr', 'lab', 'pasport']);
    expect(tayyorlik(t).bajarildi).toBe(0);
  });

  it('faktsiz, ortiqcha va AOSR yo‘q qatorlar sanaladi', () => {
    const q = (p: object) => ({ akt_qator_id: 1, qator_id: 1, kod: null, nom: 'Ish', birlik: 'м3', f2_hajm: 5, fakt_hajm: 5, yashirin: true, holat: 'qoplangan', tasdiq_hajm: null, aosrlar: [{ aosr_id: 7, asos: 'x', hajm: null }], ...p });
    const qamrov = { akt_id: 1, qisqartirilgan: false, xulosa: { fakt_korinadi: true }, qatorlar: [q({}), q({ nom: 'A', fakt_hajm: null }), q({ nom: 'B', f2_hajm: 9 }), q({ nom: 'C', holat: 'yoq', aosrlar: [] })] } as never;
    const t = Object.fromEntries(tekshiruvlar({ ...bosh, qamrov, tasdiqlangan: true }).map((x) => [x.kod, x]));
    expect(t.fakt.namuna).toEqual(['A']);
    expect(t.ortiqcha.namuna).toEqual(['B']);
    expect(t.aosr.namuna).toEqual(['C']);
    expect(t.tasdiq.holat).toBe('ok');
    const h = ilovaHujjatlar({ ...bosh, qamrov, aosrlar: [{ id: 7, raqam: '3', sana: null, ish_nomi: 'Армирование', holat: 'yangi' }] as never });
    expect(h).toEqual([{ tur: 'АОСР', raqam: '3', sana: null, nom: 'Армирование', holat: 'проект' }]);
    const matn = reestrVaraq(h, { obyekt: 'Объект', oy: '2026-11', raqam: '1' }).qatorlar.flatMap((r) => r.kataklar.map((k) => k.matn)).join('|');
    expect(matn).toContain('Период: 11.2026');
    expect(matn).toContain('—');
  });

  it('predpisaniya blanki: noma’lum maydon chiziq, qoralama belgisi', () => {
    const matn = predpisaniyaVaraq({ raqam: null, sana: null, obyekt: null, joy: null, beruvchi: null, ijrochi: null, mazmun: 'Дефект', muddat: null, muddatKun: 3, qoralama: true })
      .qatorlar.flatMap((r) => r.kataklar.map((k) => k.matn)).join('|');
    expect(matn).toContain('ПРОЕКТ');
    expect(matn).toContain('3 календ. дн.');
    expect(matn).toContain('______');
  });
});
