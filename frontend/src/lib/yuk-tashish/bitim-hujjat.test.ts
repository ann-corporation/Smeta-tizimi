// Reys bitimi va hujjat zanjiri — qo'lda hisoblangan sintetik fiksturalar (haqiqiy kompaniya/summa yo'q).
import { describe, expect, it } from 'vitest';
import {
  aniqSxema, hujjatOlTekshir, hujjatZanjiri, keyingiImzo, menTaraflarim, mumkinSxemalar, reysHujjatQisqa, shartnomaTaraflari, tomonlar, toshkentSana,
} from './bitim-hujjat';
import { HUJJAT_NOMI, YUK_TOKEN_KODI, hujjatModel, hujjatYoz, narxBloki, sverkaJami, sverkaModel, sverkaTekshir } from './hujjat-eksport';
import { HUJJAT_TURLARI } from '../hujjat-dvigatel/reestr';
import { REK, fikstura } from './__fixtures__/reys-hujjat';

describe('chegara tekshiruvi', () => {
  it('{ ok: true } yolg\'iz javob — oddiy xato (sahifa yiqilmaydi)', () => {
    expect(() => hujjatOlTekshir({ ok: true })).toThrow('JAVOB_NOTOGRI');
    expect(() => sverkaTekshir({ ok: true })).toThrow('JAVOB_NOTOGRI');
    expect(() => hujjatOlTekshir([])).toThrow();
  });
  it('pul_korinadi=false bo\'lsa narx serverdan kelsa ham tashlanadi', () => {
    const m = hujjatOlTekshir({ ...fikstura(), mening_rolim: 'haydovchi', pul_korinadi: false });
    expect(m.bron.narx_qqs_siz).toBeNull();
    expect(narxBloki(m)).toEqual({ asos: null, foiz: null, qqs: null, jami: null });
  });
  it('matn son satri songa aylanadi', () => {
    const m = hujjatOlTekshir({ ...fikstura(), bron: { ...fikstura().bron, narx_qqs_siz: '250000.50' } });
    expect(m.bron.narx_qqs_siz).toBe(250000.5);
  });
});

describe('sxema va tomonlar', () => {
  it('sukut: firma → ikki_firma; yakka → ikki_haydovchi; yetkazuvchi bor → uch_yetkazuvchi; tanlangan ustun', () => {
    expect(aniqSxema(fikstura()).sxema).toBe('ikki_firma');
    expect(aniqSxema(fikstura({ tashuvchi: { id: 9, tur: 'yakka', ism: 'Ali', telefon: null, kompaniya: null } })).sxema).toBe('ikki_haydovchi');
    expect(aniqSxema(fikstura({ yetkazuvchi: REK(3, 'Zavod') })).sxema).toBe('uch_yetkazuvchi');
    expect(aniqSxema(fikstura({ yetkazuvchi: REK(3, 'Zavod'), reys_hujjat: { sxema: 'uch_firma_haydovchi', yuk_jonatuvchi_nom: null, yuk_oluvchi_nom: null, ishonchnoma_kerak: null } })))
      .toEqual({ sxema: 'uch_firma_haydovchi', manba: 'tanlangan' });
    expect(mumkinSxemalar(fikstura({ tashuvchi: { id: 9, tur: 'yakka', ism: 'Ali', telefon: null, kompaniya: null } }))).toEqual(['ikki_haydovchi', 'uch_yetkazuvchi']);
    expect(shartnomaTaraflari('uch_yetkazuvchi')).toEqual(['buyurtmachi', 'yuk_jonatuvchi', 'tashuvchi']);
  });
  it('jo\'natuvchi: reysda kiritilgan > buyurtmadagi yetkazuvchi > yuk egasi', () => {
    expect(tomonlar(fikstura()).yuk_jonatuvchi.manba).toBe('yuk egasi');
    expect(tomonlar(fikstura({ yetkazuvchi: REK(3, 'Zavod') })).yuk_jonatuvchi.nom).toBe('ООО «Zavod»');
    expect(tomonlar(fikstura({ yetkazuvchi: REK(3, 'Zavod'), reys_hujjat: { sxema: null, yuk_jonatuvchi_nom: 'Ombor №2', yuk_oluvchi_nom: null, ishonchnoma_kerak: null } })).yuk_jonatuvchi)
      .toMatchObject({ nom: 'Ombor №2', manba: 'reysda kiritilgan' });
  });
  it('yakka tashuvchi o\'zi haydovchi ham', () => {
    expect(menTaraflarim(fikstura({ mening_rolim: 'tashuvchi', tashuvchi: { id: 9, tur: 'yakka', ism: 'Ali', telefon: null, kompaniya: null } }))).toEqual(['tashuvchi', 'haydovchi']);
    expect(menTaraflarim(fikstura())).toEqual(['buyurtmachi', 'yuk_oluvchi', 'yuk_jonatuvchi']);
  });
});

describe('hujjat zanjiri', () => {
  it('yangi firma reysi: zayavka imzolangan, shartnoma bitimsiz kutilmoqda, ishonchnoma kerak emas, akt keyinroq', () => {
    const z = hujjatZanjiri(fikstura());
    const h = Object.fromEntries(z.map((q) => [q.kalit, q.holat]));
    expect(h).toEqual({ yuk_zayavka: 'imzolangan', yuk_shartnoma: 'tayyor', yuk_ishonchnoma: 'kerak_emas', yuk_ttn: 'tayyor', yuk_putevoy: 'tayyor', yuk_akt: 'kutilmoqda', yuk_sverka: 'davr' });
    expect(keyingiImzo(z)).toEqual({ kalit: 'yuk_shartnoma', taraf: 'buyurtmachi' });
  });
  it('bitim kartasidagi hisob-imzolar shartnomani imzolaydi; keyingi — haydovchi (Keldim)', () => {
    const z = hujjatZanjiri(fikstura({ bitim: { id: 1, holat: 'faol', imzolar: [{ rol: 'buyurtmachi', vaqt: '2026-12-01T07:00:00Z' }, { rol: 'ijrochi', vaqt: '2026-12-01T08:00:00Z' }] } }));
    expect(z.find((q) => q.kalit === 'yuk_shartnoma')!.holat).toBe('imzolangan');
    expect(keyingiImzo(z)).toEqual({ kalit: 'yuk_ttn', taraf: 'yuk_jonatuvchi' });
  });
  it('yetkazilgan va yopilgan: TTN qabul qiluvchi ismi bilan, akt ikki tomon', () => {
    const z = hujjatZanjiri(fikstura({
      bron: { holat: 'yopildi', qadam: 'yetkazdi', keldi_vaqt: '2026-12-01T07:00:00Z', yuklandi_vaqt: '2026-12-01T08:00:00Z', yetkazildi_vaqt: '2026-12-01T10:00:00Z', qabul_nom: 'Omborchi', yuklash_dalil: true },
      yuk: { yopildi_vaqt: '2026-12-02T10:00:00Z', holat: 'yopildi' },
    }));
    expect(z.find((q) => q.kalit === 'yuk_ttn')!.holat).toBe('imzolangan');
    expect(z.find((q) => q.kalit === 'yuk_akt')!.imzolar.map((i) => i.holat)).toEqual(['bajarildi', 'bajarildi']);
  });
  it('yetishmaydigan: rekvizit → kompaniya sahifasi; guvohnoma → haydovchi (o\'zi to\'ldira oladi)', () => {
    const m = fikstura({ mening_rolim: 'haydovchi', pul_korinadi: false, buyurtmachi: { id: 1, nom: 'Qurilish' }, haydovchi: { foydalanuvchi_id: 33, ism: 'A', guvohnoma_raqam: null, guvohnoma_toifa: null, guvohnoma_sana: null } });
    const z = hujjatZanjiri(m);
    const sh = z.find((q) => q.kalit === 'yuk_shartnoma')!;
    expect(sh.holat).toBe('yetishmaydi');
    expect(sh.yetishmaydi.map((y) => y.kalit)).toEqual(['buyurtmachi.inn', 'buyurtmachi.manzil', 'buyurtmachi.rahbar']); // bank — pul ko'rinmaydigan rolda so'ralmaydi
    expect(z.find((q) => q.kalit === 'yuk_ttn')!.yetishmaydi).toEqual([{ kalit: 'haydovchi.guvohnoma', nom: 'Haydovchilik guvohnomasi raqami', joy: 'haydovchi', ozim: true }]);
  });
  it('uch_yetkazuvchi: ishonchnoma kerak; jo\'natuvchi yo\'q bo\'lsa reysda so\'raladi', () => {
    const m = fikstura({ reys_hujjat: { sxema: 'uch_yetkazuvchi', yuk_jonatuvchi_nom: null, yuk_oluvchi_nom: null, ishonchnoma_kerak: null } });
    const z = hujjatZanjiri(m);
    expect(z.find((q) => q.kalit === 'yuk_ishonchnoma')!.kerak).toBe(true);
    expect(z.find((q) => q.kalit === 'yuk_shartnoma')!.yetishmaydi.map((y) => y.kalit)).toContain('reys.yuk_jonatuvchi');
    expect(z.find((q) => q.kalit === 'yuk_shartnoma')!.imzolar.map((i) => i.taraf)).toEqual(['buyurtmachi', 'yuk_jonatuvchi', 'tashuvchi']);
  });
  it('dispetcher qisqa holati', () => {
    expect(reysHujjatQisqa({ holat: 'bron', qadam: 'bron', haydovchi_id: null })).toEqual({ tayyor: 1, jami: 4, keyingi: 'haydovchi_tayinlash' });
    expect(reysHujjatQisqa({ holat: 'yetkazildi', qadam: 'yetkazdi', haydovchi_id: 3 })).toEqual({ tayyor: 3, jami: 4, keyingi: 'yuk_egasi_tasdigi' });
    expect(reysHujjatQisqa({ holat: 'yopildi', qadam: 'yetkazdi', haydovchi_id: 3 })).toEqual({ tayyor: 4, jami: 4, keyingi: 'tugadi' });
  });
  it('Toshkent sanasi: 2026-12-01T20:00Z → 2026-12-02', () => {
    expect(toshkentSana('2026-12-01T20:00:00Z')).toBe('2026-12-02');
    expect(toshkentSana(null)).toBeNull();
  });
});

describe('hujjat modeli va pul (hisob-yadro)', () => {
  it('1 000 000 × 12% = 120 000; jami 1 120 000', () => {
    expect(narxBloki(fikstura())).toEqual({ asos: 1_000_000, foiz: 12, qqs: 120_000, jami: 1_120_000 });
  });
  it('akt jadvali narxni o\'zgartirmaydi; haydovchida pul kataklari bo\'sh', () => {
    expect(hujjatModel('yuk_akt', fikstura()).jadval!.qatorlar[0].slice(4)).toEqual([1_000_000, 12, 120_000, 1_120_000]);
    const h = hujjatOlTekshir({ ...fikstura(), mening_rolim: 'haydovchi', pul_korinadi: false });
    expect(hujjatModel('yuk_akt', h).jadval!.qatorlar[0].slice(4)).toEqual([null, null, null, null]);
  });
  it('uch tomonlama shartnoma imzo bloki va matni', () => {
    const md = hujjatModel('yuk_shartnoma', fikstura({ yetkazuvchi: REK(3, 'Zavod') }));
    expect(md.imzolar).toEqual(['ЗАКАЗЧИК', 'ГРУЗООТПРАВИТЕЛЬ', 'ПЕРЕВОЗЧИК']);
    expect(md.ost).toEqual(['(трёхсторонний)']);
    expect(md.bandlar.some((b) => b.startsWith('5.1.'))).toBe(true);
    expect(hujjatModel('yuk_shartnoma', fikstura()).imzolar).toEqual(['ЗАКАЗЧИК', 'ПЕРЕВОЗЧИК']);
  });
  it('har hujjat xlsx ga yoziladi (ZIP imzosi PK)', () => {
    for (const k of ['yuk_zayavka', 'yuk_shartnoma', 'yuk_ishonchnoma', 'yuk_ttn', 'yuk_putevoy', 'yuk_akt'] as const) {
      const { bytes, faylNomi } = hujjatYoz(hujjatModel(k, fikstura()));
      expect([bytes[0], bytes[1]]).toEqual([0x50, 0x4b]);
      expect(faylNomi).toMatch(/\.xlsx$/);
    }
  });
  it('sverka: 400 000 (0%) + 250 000 (12% → 30 000) = 650 000 / 30 000 / 680 000; narxsiz reys → jami null', () => {
    const r = (id: number, narx: number | null, foiz: number | null) => ({ bron_id: id, sana: '2026-12-10', yuk: 'Qum', a_nom: 'A', b_nom: 'B', tonna: 4, narx_qqs_siz: narx, qqs_foiz: foiz, holat: 'yopildi', davlat_raqami: null });
    expect(sverkaJami([r(1, 400_000, 0), r(2, 250_000, 12)])).toMatchObject({ soni: 2, asos: 650_000, qqs: 30_000, jami: 680_000 });
    expect(sverkaJami([r(1, 400_000, 0), r(2, null, 12)])).toMatchObject({ asos: null, jami: null });
    const md = sverkaModel(sverkaTekshir({ rol: 'buyurtmachi', dan: '2026-12-01', gacha: '2026-12-31', buyurtmachi: REK(1, 'Q'), tashuvchi: { id: 9, tur: 'yakka', ism: 'Ali', kompaniya: null }, reyslar: [r(1, 400_000, 0)] }));
    expect(md.jadval!.jami).toEqual([null, 'Итого', null, null, null, null, null, 400_000, 0, 400_000]);
    expect(hujjatYoz(md).bytes[0]).toBe(0x50);
  });
  it('reestrda 7 tur, token kaliti yo\'q (egasi qarori) va sababi yozilgan', () => {
    for (const k of Object.keys(HUJJAT_NOMI) as Array<keyof typeof HUJJAT_NOMI>) {
      expect(HUJJAT_TURLARI[k].tokenKalit).toBeNull();
      expect(YUK_TOKEN_KODI[k]).toBeNull();
      expect(HUJJAT_TURLARI[k].nomRu.length).toBeGreaterThan(0);
    }
  });
});
