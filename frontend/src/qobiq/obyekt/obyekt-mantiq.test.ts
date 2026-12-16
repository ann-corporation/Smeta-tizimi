import { describe, expect, it } from 'vitest';
import { paketDekod, type PaketXom } from '../../ombor/paket';
import type { NavKontekst } from '../../lib/nav/navFiltr';
import type { BitimQator } from '../../lib/bitim/bitim';
import { QOBIQ_REESTR } from '../reestr';
import { aosrBelgi, bitimZanjiri, faolTab, hujjatTugmalari, ishHolati, ishlarFiltr, paketXulosa, sahifaTablari, type AosrQamrovQator } from './obyekt-mantiq';

const BOSS: NavKontekst = { superadmin: false, rol: 'boss' };
const KUZATUVCHI: NavKontekst = { superadmin: false, rol: 'kuzatuvchi' };

/* Sintetik obyekt: 2 bo'lim; ishlar: jarayonda, tugagan, smeta hajmi yo'q, boshlanmagan, 2-bo'limda 1 ta. */
const PAKET: PaketXom = {
  format: 't2-paket/1', obyekt_id: 4, obyekt_nom: 'SINOV', kompaniya_id: 17, soni: 8,
  lugat: { nom: ['A bo‘lim', 'B bo‘lim', 'Ish 1', 'Ish 2', 'Ish 3', 'Ish 4', 'Ish 5'], kod: ['K1', 'K2'], birlik: ['m3'], tur: ['rz', 'bl'], kat: [] },
  q: {
    id: [10, 11, 12, 13, 14, 20, 21, 22], ota_id: [null, 10, 10, 10, 10, null, 20, 20], daraja: [0, 1, 1, 1, 1, 0, 1, 1], tartib: [1, 2, 3, 4, 5, 6, 7, 8],
    tur: [0, 1, 1, 1, 1, 0, 1, 1], kat: [null, null, null, null, null, null, null, null], kod: [null, 0, 1, null, null, null, null, null],
    nom: [0, 2, 3, 4, 5, 1, 6, 6], birlik: [null, 0, 0, 0, 0, null, 0, 0],
    hajm: [null, 10, 5, null, 3, null, 4, 4], narx: [null, 1, 1, null, 1, null, 1, 1], summa: [null, 10, 5, null, 3, null, 4, 4], norma: [null, null, null, null, null, null, null, null],
    narx_usul: [null, null, null, null, null, null, null, null], versiya: [1, 1, 1, 1, 1, 1, 1, 1], qoshimcha: [0, 0, 0, 0, 0, 0, 0, 0], zamena: [0, 0, 0, 0, 0, 0, 0, 0], xom_qator: {},
  },
  h: {
    fakt_hajm: [0, 4, 5, 2, 0, 0, 4, 0], fakt_summa: [0, 4, 5, 2, 0, 0, 4, 0], f2_hajm: [0, 0, 0, 0, 0, 0, 0, 0], f2_summa: [0, 0, 0, 0, 0, 0, 0, 0],
    f2_summa_nomalum: [0, 0, 0, 0, 0, 0, 0, 0], direct_fakt_hajm: [0, 4, 5, 2, 0, 0, 4, 0], fakt_manbasi: [0, 0, 0, 0, 0, 0, 0, 0],
    almashtirilgan_hajm: {}, almashtirilgan_summa: {},
  },
  f2: [{ akt_id: 90, raqam: '1', oy: '2026-09-01', holat: 'tasdiqlangan', lifecycle_status: 'approved', versiya: 2, hujjat_jami: 600, muhr_xesh: 'x' }],
  meta: {},
};

describe('Obyekt sahifasi — tablar (munosabat + ruxsat)', () => {
  it('reestrda 5 tab: Smeta va fakt, Fakt, Hujjatlar, Boshqa (eski F-2/Pul/Ombor), Bitimlar (faqat Bitimlar tomonga ham ko‘rinadi)', () => {
    expect(QOBIQ_REESTR.obyektSahifa.tablar.map((x) => x.kod)).toEqual(['holat', 'fakt', 'hujjatlar', 'boshqa', 'bitimlar']);
    expect(QOBIQ_REESTR.obyektSahifa.boshqaTugmalari.map((x) => x.kod)).toEqual(['f2', 'pul', 'ombor']);
    expect(QOBIQ_REESTR.obyektSahifa.tablar.filter((x) => x.faqatTomon).map((x) => x.kod)).toEqual(['bitimlar']);
  });
  it('egasi: hammasi (ruxsat bo‘yicha); pasport hali yo‘q — ham hammasi', () => {
    expect(sahifaTablari(BOSS, { egasimi: true }).map((x) => x.kod)).toEqual(['holat', 'fakt', 'hujjatlar', 'boshqa', 'bitimlar']);
    expect(sahifaTablari(BOSS, null).map((x) => x.kod)).toContain('holat');
  });
  it('ekranni MUNOSABAT belgilaydi: egasi bo‘lmagan tomon faqat Bitimlarni ko‘radi (kasbi/roli bo‘yicha emas)', () => {
    expect(sahifaTablari(BOSS, { egasimi: false }).map((x) => x.kod)).toEqual(['bitimlar']);
    expect(sahifaTablari({ superadmin: true, rol: 'superadmin' }, { egasimi: false }).map((x) => x.kod)).toEqual(['bitimlar']);
  });
  it('ruxsat/modul filtri menyu bilan bir xil: sahifasi ko‘rinmasa tab yo‘q, Bitimlar qoladi', () => {
    const tablar = sahifaTablari(KUZATUVCHI, { egasimi: true }).map((x) => x.kod);
    expect(tablar).toContain('bitimlar');
    for (const k of tablar) expect(['holat', 'fakt', 'hujjatlar', 'boshqa', 'bitimlar']).toContain(k);
  });
  it('faolTab: noma‘lum ?tab= — birinchisi; bo‘sh ro‘yxat — null', () => {
    const t = sahifaTablari(BOSS, { egasimi: true });
    expect(faolTab('fakt', t)?.kod).toBe('fakt');
    expect(faolTab('yo‘q', t)?.kod).toBe('holat');
    expect(faolTab(null, [])).toBeNull();
  });
  it('og‘ir hujjat tugmalari: AOSR, F-2 reestri, Nakopitelniy, Disk — shu obyekt bilan', () => {
    const x = hujjatTugmalari(BOSS, 77);
    expect(x.map((y) => y.kod)).toEqual(['aosr', 'hujjat-nazorat', 'chizmalar', 'f2-reestr', 'nakopitelniy', 'disk']);
    for (const y of x) expect(y.manzil).toMatch(/^\/admin\/[a-z0-9-]+\?obyekt=77$/);
  });
});

const b = (id: number, ota: number | null, over: Partial<BitimQator> = {}): BitimQator => ({
  id, turi: 'pudrat', turi_nom: 'Pudrat', nom: `B${id}`, mening_rolim: 'ijrochi', holat: 'faol', ota_bitim_id: ota, qarshi_tomon: null, obyektlar: [],
  holat_chizigi: { joriy: 'ijro', qadamlar: [{ kalit: 'kelishuv', bajarildi: true }] }, ...over,
});

describe('Bitim zanjiri', () => {
  it('ota oldin, bola keyin (daraja bilan); joriy qadam', () => {
    const z = bitimZanjiri([b(3, 1, { turi: 'subpudrat' }), b(1, null), b(2, 1, { turi: 'yetkazib_berish' }), b(4, 3)]);
    expect(z.map((x) => [x.id, x.daraja])).toEqual([[1, 0], [2, 1], [3, 1], [4, 2]]);
    expect(z[0].joriy).toBe('ijro');
  });
  it('ota ro‘yxatda yo‘q — ildiz; o‘z-o‘ziga va aylanma havola cheksiz tsikl bermaydi', () => {
    expect(bitimZanjiri([b(5, 99)]).map((x) => x.daraja)).toEqual([0]);
    const z = bitimZanjiri([b(1, 2), b(2, 1), b(3, 3)]);
    expect(z.map((x) => x.id).sort()).toEqual([3]); // faqat o'z-o'ziga ota ildiz bo'ladi; 1<->2 aylanma — ko'rsatilmaydi (tsikl yo'q)
  });
  it('bo‘sh ro‘yxat — bo‘sh zanjir', () => { expect(bitimZanjiri([])).toEqual([]); });
});

const q = (o: Partial<AosrQamrovQator>): AosrQamrovQator => ({ qator_id: 1, obyekt_id: 4, nom: 'n', birlik: 'dona', jami_natural: 302, qamralgan_natural: 222, tasdiqlangan_natural: 100, qoldiq_natural: 80, akt_soni: 2, ochiq_akt_soni: 1, ...o });

describe('AOSR belgi (natural qamrov agregati)', () => {
  it('«222/302 dona»: qoldiq>0 — yetishmaydi; qoldiq<=0 — yopilgan; ochiq aktlar yig‘iladi; birliklar qo‘shilmaydi', () => {
    const r = aosrBelgi([q({}), q({ qator_id: 2, qoldiq_natural: '0', ochiq_akt_soni: 0, birlik: 'm' }), q({ qator_id: 3, qoldiq_natural: 0, ochiq_akt_soni: 2 })]);
    expect(r).toEqual({ pozitsiya: 3, yopilgan: 2, yetishmaydi: 1, ochiqAkt: 3, holat: 'qisman' });
  });
  it('hammasi yopilgan — to‘liq; ma‘lumot yo‘q — bo‘sh (0/0 emas); qoldiq noma‘lum yopilgan sanalmaydi', () => {
    expect(aosrBelgi([q({ qoldiq_natural: 0 })]).holat).toBe('toliq');
    expect(aosrBelgi([])).toMatchObject({ holat: 'bosh', pozitsiya: 0 });
    expect(aosrBelgi([q({ qoldiq_natural: null as unknown as number })]).yetishmaydi).toBe(1);
  });
});

describe('Paket xulosasi (hisob qayta yozilmaydi: mavjud paketdanHolatlar)', () => {
  const x = paketXulosa(paketDekod(JSON.parse(JSON.stringify(PAKET))));
  it('qator/ish sanog‘i, bo‘lim kesimi, F-2 aktlar', () => {
    expect(x.qatorSoni).toBe(8);
    expect(x.ishSoni).toBe(6);
    expect(x.bolimlar.map((s) => [s.nom, s.ish, s.boshlandi, s.tugadi])).toEqual([['A bo‘lim', 4, 2, 1], ['B bo‘lim', 2, 1, 1]]);
    expect(x.f2).toEqual([{ aktId: 90, raqam: '1', oy: '2026-09-01', holat: 'approved' }]);
  });
  it('smeta hajmi yo‘q ish — «nomalum» (foiz uydirilmaydi), 0 emas', () => {
    expect(x.nomalum).toBe(1);
    expect(x.ishlar.find((i) => i.id === 13)?.holat).toBe('nomalum');
    expect(x.ishlar.map((i) => i.holat)).toEqual(['jarayonda', 'tugagan', 'nomalum', 'boshlanmagan', 'tugagan', 'boshlanmagan']);
  });
  it('ishHolati qoidalari', () => {
    expect(ishHolati(10, null)).toBe('boshlanmagan');
    expect(ishHolati(10, 0)).toBe('boshlanmagan');
    expect(ishHolati(10, 10)).toBe('tugagan');
    expect(ishHolati(10, 12)).toBe('tugagan');
    expect(ishHolati(10, 3)).toBe('jarayonda');
    expect(ishHolati(null, 3)).toBe('nomalum');
    expect(ishHolati(0, 3)).toBe('nomalum');
  });
  it('filtr: holat + qidiruv', () => {
    expect(ishlarFiltr(x.ishlar, 'tugagan', () => true).map((i) => i.id)).toEqual([12, 21]);
    expect(ishlarFiltr(x.ishlar, 'hammasi', (m) => m.includes('Ish 1')).map((i) => i.id)).toEqual([11]);
  });
});
