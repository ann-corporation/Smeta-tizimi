/** Odam-sinovchi topgan PTO zanjiri nuqsonlari (sintetik ma'lumot): o'qilmagan ≠ 0, qoralama ≠ qoplama, jurnal halolligi. */
import { describe, expect, it } from 'vitest';
import type { AosrCoverage } from '../api/t2-aosr';
import { aosrQoplama } from './aosr-korinish';
import { yetishmayotganlar, type QatorMeta } from './ijro-tayyorla';
import { zanjirHisobla, zanjirKirishYasa } from './zanjir/qadamlar';
import { jurnalYigish, type ManbaToplam, type FaktYozuv } from './ish-jurnali/yigish';
import { takliflar } from './jurnallar/taklif';
import { bosqichNomi } from '../admin/sahifalar/F2JadvalFiltr';

const bo = <T,>(qatorlar: T[]) => ({ ok: true as const, qatorlar });

describe('АОСР', () => {
  it('material qatori aktsiz yashirin ish sanalmaydi (ikki joyda bir xil son)', () => {
    const meta: QatorMeta[] = [{ id: 1, ota_id: null, tartib: 1, tur: 'bl', nom: 'Ish' }, { id: 2, ota_id: 1, tartib: 1, tur: 'rs', nom: 'Material' }];
    const cov = (qator_id: number, kat: string): AosrCoverage => ({ qator_id, obyekt_id: 1, nom: 'x', kod: null, birlik: 'm', kat, fakt_hajm: 1, yashirin: true, akt_bor: false });
    const g = yetishmayotganlar([cov(1, 'bl'), cov(2, 'mat')], meta);
    expect(g.reduce((s, x) => s + x.ishlar.length, 0)).toBe(1);
  });

  it('imzosiz qoralama imzo ulushiga kirmaydi', () => {
    const r = aosrQoplama([{ yashirin: true, akt_bor: true, akt_holat: 'yangi' }, { yashirin: true, akt_bor: false }]);
    expect(r).toMatchObject({ yashirinImzoli: 0, yashirinQoralama: 1, imzoAniq: true, imzoliUlush: 0 });
  });

  it('akt holati o‘qilmagan bo‘lsa imzo aniq emas', () => {
    expect(aosrQoplama([{ yashirin: true, akt_bor: true }]).imzoAniq).toBe(false);
  });

  it('faqat qoralamasi bor ishlar turganda bosqich «bajarildi» bo‘lmaydi', () => {
    const kirish = zanjirKirishYasa({ obyekt: { jami: 1 }, aktlar: [], oy: '2026-12', aosr: { yashirin: 3, aktsiz: 0, qoralama: 2 } });
    const n = zanjirHisobla(kirish);
    const q = n.qadamlar.find((x) => x.id === 'aosr')!;
    expect(q.holat).not.toBe('done');
    const toza = zanjirHisobla(zanjirKirishYasa({ obyekt: { jami: 1 }, aktlar: [], oy: '2026-12', aosr: { yashirin: 3, aktsiz: 0, qoralama: 0 } }));
    expect(toza.qadamlar.find((x) => x.id === 'aosr')!.holat).toBe('done');
  });
});

describe('ish jurnali', () => {
  const m = (): ManbaToplam => ({
    fakt: bo([{ sana: '2026-12-10', qatorId: 1, kod: null, nom: 'Ish', birlik: 'm3', hajm: 1 }]), odam: bo([]),
    naryad: bo([{ raqam: 'N', usta: 'Usta', brigada: null, dan: '2026-12-01', gacha: '2026-12-12', yaratildi: null }]),
    texnika: bo([]), material: bo([]), aosr: bo([]), lab: bo([]), foto: bo([]),
    murojaat: bo(['remark', 'hujjat_sorovi', 'ekspertiza_izoh', 'savol'].map((turi, i) => (
      { id: i + 1, turi, sarlavha: turi, holat: 'ochiq', berildi: '2026-12-10T00:00:00Z', yopildi: null, muddat: null }))),
  });
  it('naryad davri bo‘sh kun yaratmaydi', () => {
    const j = jurnalYigish(m(), '2026-12-01', '2026-12-12');
    expect(j.kunlar.map((k) => k.sana)).toEqual(['2026-12-10']);
    expect(j.kunlar[0].brigadalar).toHaveLength(1);
  });
  it('faqat nazorat remarklari kiradi', () => {
    expect(jurnalYigish(m(), '2026-12-01', '2026-12-12').murojaatlar.map((x) => x.turi)).toEqual(['remark']);
  });

  const f = (nom: string, qatorId: number): FaktYozuv => ({ sana: '2026-12-10', qatorId, kod: null, nom, birlik: 'м3', hajm: 1 });
  const bosh = { lab: [], material: [], yozuvlar: [] };
  it('pardoz montaj jurnaliga, anker va g‘isht terish beton jurnaliga taklif qilinmaydi', () => {
    expect(takliflar('montaj', { ...bosh, fakt: [f('Установка плитки на стенах из панелей', 1), f('Монтаж плит перекрытия', 2)] }).map((x) => x.boglam.qator_id)).toEqual([2]);
    expect(takliflar('beton', { ...bosh, fakt: [f('Постановка анкерных болтов в бетон', 1), f('Кладка из газобетонных блоков', 2), f('Бетонирование фундамента', 3)] }).map((x) => x.boglam.qator_id)).toEqual([3]);
  });
});

describe('F-2 holat nomi', () => {
  it('shaxsiy rejimda «tasdiqlangan» deyilmaydi', () => {
    expect(bosqichNomi('tasdiqlangan', 'shaxsiy')).not.toBe(bosqichNomi('tasdiqlangan', 'korporativ'));
    expect(bosqichNomi('rad', 'shaxsiy')).toBe(bosqichNomi('rad', 'korporativ'));
  });
});
