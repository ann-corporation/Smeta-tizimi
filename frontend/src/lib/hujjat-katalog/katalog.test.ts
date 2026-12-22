import { describe, expect, it } from 'vitest';
import { GURUHLAR, HUJJAT_TURLARI_KATALOG, hujjatKodi, hujjatNomi, hujjatShartnomaTuri } from './turlar';
import { hujjatTanlovi, materialTanlovi } from './tanlov';
import { ESKI_KATEGORIYA, MATERIAL_DARAXT, bozorKategoriyasi, materialKodi, materialKodlari, materialNomi } from '../material-katalog/daraxt';
import { KATEGORIYALAR } from '../bozor/katalog';
import { HUJJAT_TURLARI as REESTR } from '../hujjat-dvigatel/reestr';
import { HUJJAT_TURLARI as RASMIY } from '../hujjat-yozuvchi/rasmiy';
import { JOY_NOMI } from '../disk-hujjat';
import { SHABLON_TURLARI } from '../hujjat-aylanish/toliqlik';
import { HR_BUYRUQ_TURLARI } from '../hr/hujjat/kirish';
import { XAT_TURLARI } from '../../api/t2-hujjat-aylanish';

const nomTo = (n: { uz: string; ru: string; en: string }) => [n.uz, n.ru, n.en].every((s) => s.trim().length > 1);

describe('hujjat turlari katalogi', () => {
  it('kodlar va eski kodlar takrorlanmaydi', () => {
    const hammasi = HUJJAT_TURLARI_KATALOG.flatMap((t) => [t.kod, ...t.eski]);
    expect(hammasi.length).toBe(new Set(hammasi).size);
  });
  it('har yozuvda uz/ru/en nom va mavjud guruh bor', () => {
    const gk = new Set(GURUHLAR.map((g) => g.kod));
    for (const t of HUJJAT_TURLARI_KATALOG) { expect(nomTo(t.nom), t.kod).toBe(true); expect(gk.has(t.guruh), t.kod).toBe(true); }
    for (const g of GURUHLAR) expect(nomTo(g.nom), g.kod).toBe(true);
  });
  it('mavjud saqlangan kodlar hal qilinadi (reestr, rasmiy, Disk, shablon, HR, xat, shartnoma, registry)', () => {
    const eski = [...Object.keys(REESTR), ...Object.keys(RASMIY), ...Object.keys(JOY_NOMI), ...SHABLON_TURLARI, ...HR_BUYRUQ_TURLARI, ...XAT_TURLARI,
      'tabel', 'f2_hujjat', 'f2_akt', 'f3', 'ijro_paket', 'shartnoma', 'asosiy', 'ds', 'ilova', 'boshqa', 'sverka', 'sverka_lrv_res', 'smeta_lrv', 'smeta_res', 'smeta',
      'f2_portfel', 'shartnoma_oylik_paket', 'sverka_shartnoma', 'putevoy', 'raport', 'gsm', 'contract', 'cumulative_statement', 'invoice', 'handover', 'change_evidence', 'payment_certification'];
    for (const k of eski) expect(hujjatKodi(k), k).not.toBeNull();
  });
  it('dublikatlar asosiy kodga tushadi', () => {
    expect(hujjatKodi('f3')).toBe('forma3');
    expect(hujjatKodi('f2_hujjat')).toBe('f2');
    expect(hujjatKodi('akt_sverki')).toBe('akt_sverka');
    expect(hujjatKodi('kompaniya_bux_hisobot')).toBe('bux_hisobot');
    expect(hujjatKodi('yoq_kod')).toBeNull();
    expect(hujjatNomi('yoq_kod')).toBe('yoq_kod');
  });
  it('shartnoma server turi faqat eski 4 qiymat', () => {
    expect(hujjatShartnomaTuri('shartnoma_ds')).toBe('ds');
    expect(hujjatShartnomaTuri('ds')).toBe('ds');
    expect(hujjatShartnomaTuri('bank_kafolat')).toBe('boshqa');
  });
  it('talab qilingan guruhlar to‘liq (AOSR turlari, jurnallar, M-29, spisaniya, to‘lov topshiriqnomasi)', () => {
    for (const k of ['aosr_armatura', 'aosr_beton', 'jurnal_umumiy_ish', 'jurnal_beton', 'jurnal_payvand', 'jurnal_svay', 'jurnal_kirish_nazorat', 'jurnal_muallif_nazorat', 'ijro_sxema',
      'kirim_order', 'spisaniya_akti', 'inventarizatsiya_royxat', 'tolov_topshiriqnoma', 'akt_sverka', 'f2', 'forma3', 'm29', 'nakopitelniy', 'sertifikat_muvofiqlik', 'sifat_pasporti']) expect(hujjatKodi(k), k).toBe(k);
    expect(HUJJAT_TURLARI_KATALOG.length).toBeGreaterThanOrEqual(220);
  });
  it('tanlov: qidiruv va oxirgilar birinchi', () => {
    const t = hujjatTanlovi({ oxirgilar: ['f3', 'jurnal_beton'] });
    expect(t[0].kod).toBe('_oxirgi');
    expect(t[0].bandlar.map((b) => b.kod)).toEqual(['forma3', 'jurnal_beton']);
    const q = hujjatTanlovi({ qidiruv: 'payvand' }).flatMap((g) => g.bandlar.map((b) => b.kod));
    expect(q).toContain('jurnal_payvand');
    expect(hujjatTanlovi({ qidiruv: 'журнал сварочных' }).flatMap((g) => g.bandlar.map((b) => b.kod))).toContain('jurnal_payvand');
  });
});

describe('material kategoriyalari daraxti', () => {
  it('kodlar takrorlanmaydi, har tugunda uz/ru/en nom', () => {
    const kodlar = materialKodlari();
    expect(kodlar.length).toBe(new Set(kodlar).size);
    for (const g of MATERIAL_DARAXT) { expect(nomTo(g.nom), g.kod).toBe(true); for (const k of g.kichik) expect(nomTo(k.nom), `${g.kod}.${k.kod}`).toBe(true); }
  });
  it('material faqat bitta guruhda: kichik kodlar guruh ichida noyob va nomlar guruhlar bo‘ylab takrorlanmaydi', () => {
    const nomlar = MATERIAL_DARAXT.flatMap((g) => g.kichik.map((k) => k.nom.uz.toLowerCase()));
    expect(nomlar.length).toBe(new Set(nomlar).size);
  });
  it('eski 13 ta bozor tovar kaliti hal qilinadi va bozorga qaytadi', () => {
    const tovar = KATEGORIYALAR.filter((k) => k.tur === 'tovar').map((k) => k.kalit);
    expect(tovar.length).toBe(Object.keys(ESKI_KATEGORIYA).length);
    for (const k of tovar) { expect(materialKodi(k), k).not.toBeNull(); expect(bozorKategoriyasi(k), k).toBeTruthy(); }
    for (const g of MATERIAL_DARAXT) { expect(tovar).toContain(g.bozor); for (const k of g.kichik) expect(tovar).toContain(bozorKategoriyasi(`${g.kod}.${k.kod}`)); }
  });
  it('talab qilingan 25 guruh mavjud, «Boshqa» saqlangan', () => {
    for (const k of ['agregat', 'boglovchi', 'beton_qorishma', 'terish', 'metall_armatura', 'yigma_temirbeton', 'yogoch', 'tom', 'issiqlik_izolyatsiya', 'gidroizolyatsiya', 'pardoz', 'pol', 'deraza_eshik',
      'santexnika', 'isitish', 'ventilyatsiya', 'elektr', 'kuchsiz_tok', 'yol_materiallari', 'obodonlashtirish', 'mahkamlagich', 'boyoq_kimyo', 'yoqilgi_moy', 'asbob_sarf', 'shaxsiy_himoya', 'boshqa'])
      expect(materialKodi(k), k).toBe(k);
    expect(materialNomi('agregat.qum', 'ru')).toContain('Песок');
    expect(materialTanlovi({ qidiruv: 'арматур' }).flatMap((g) => g.bandlar).length).toBeGreaterThan(0);
    expect(materialTanlovi({ oxirgilar: ['boglovchi.sement'] })[0].kod).toBe('_oxirgi');
  });
});
