import { describe, expect, it } from 'vitest';
import kiritmaMatn from './__golden__/esf-f3-ikki-obyekt.kiritma.json?raw';
import soliqMatn from './__golden__/esf-f3-ikki-obyekt.soliq.json?raw';
import { esfHujjatQur, esfSana, soliqEsfJson, soliqEsfObyekt, soliqEsfOqi, somTiyin, type EsfHujjat } from './esf-hujjat';
import { esfValidatsiya } from './esf-validator';
import { esfQatorlarF3dan, type EsfKiritma } from './esf-tayyorlash';

const GOLDEN: Record<string, string> = { 'esf-f3-ikki-obyekt.kiritma.json': kiritmaMatn, 'esf-f3-ikki-obyekt.soliq.json': soliqMatn };
const golden = (n: string) => GOLDEN[n];
const kiritma = (): EsfKiritma => JSON.parse(golden('esf-f3-ikki-obyekt.kiritma.json'));

describe('somTiyin — aniq tiyin, yaxlitlab yashirilmaydi', () => {
  it('ikki xonali summalar aynan', () => {
    expect(somTiyin(12345678.9)).toBe(1234567890);
    expect(somTiyin(0.07)).toBe(7);
    expect(somTiyin(1.005 * 1)).toBeNull(); // 1.005 — tiyindan mayda qism bor
    expect(somTiyin(100)).toBe(10000);
  });
  it('noma’lum — null (0 emas)', () => {
    expect(somTiyin(null)).toBeNull();
    expect(somTiyin(Number.NaN)).toBeNull();
    expect(somTiyin(100.005)).toBeNull();
  });
});

describe('esfHujjatQur — golden (qo‘lda tekshirilgan jami)', () => {
  // Qo'lda: A = 12 345 678,90 + 12% (1 481 481,468 → 1 481 481,47) = 13 827 160,37
  //         B =    250 000,05 + 12% (   30 000,006 →    30 000,01) =    280 000,06
  //         Jami: 12 595 678,95 / 1 511 481,48 / 14 107 160,43
  const { hujjat, yetishmaydi } = esfHujjatQur(kiritma());
  it('jami tiyinigacha', () => {
    expect(hujjat.jami).toEqual({ summaNdsizTiyin: 1259567895, qqsTiyin: 151148148, summaNdsBilanTiyin: 1410716043 });
    expect(hujjat.qatorlar.map((q) => [q.summaNdsizTiyin, q.qqsTiyin, q.summaNdsBilanTiyin])).toEqual([[1234567890, 148148147, 1382716037], [25000005, 3000001, 28000006]]);
  });
  it('QQS alohida ko‘rsatiladi; summa F3 dan ko‘chiriladi', () => {
    expect(hujjat.qatorlar.every((q) => q.qqsFoiz === 12)).toBe(true);
  });
  it('Soliq JSON golden fayl bilan aynan bir xil', () => {
    expect(soliqEsfJson(hujjat)).toBe(golden('esf-f3-ikki-obyekt.soliq.json').trimEnd().replace(/\r\n/g, '\n'));
  });
  it('IKPU/birlik kodi o‘ylab topilmaydi: yetishmaydigan ro‘yxatda', () => {
    expect(hujjat.qatorlar[1].ikpu).toBeNull();
    expect(hujjat.qatorlar[1].birlikKodi).toBeNull();
    expect(yetishmaydi.map((x) => x.joy)).toEqual(['qatorlar[1].ikpu', 'qatorlar[1].birlikKodi']);
  });
  it('deterministik', () => {
    expect(JSON.stringify(esfHujjatQur(kiritma()))).toBe(JSON.stringify(esfHujjatQur(kiritma())));
  });
  it('kodlar to‘liq bo‘lsa validatordan o‘tadi; ikkinchi qatorsiz IKPU — o‘tmaydi', () => {
    expect(esfValidatsiya(hujjat).xatolar.map((x) => x.kod)).toEqual(['IKPU_YOQ', 'BIRLIK_YOQ']);
    const k = kiritma();
    k.qatorlar = k.qatorlar.map((q) => ({ ...q, ikpu: '10305001001000000', birlikKodi: '1' }));
    expect(esfValidatsiya(esfHujjatQur(k).hujjat)).toEqual({ ok: true, xatolar: [] });
  });
});

describe('esfHujjatQur — noma’lum qiymatlar', () => {
  it('summa null → jami null, ro‘yxatda', () => {
    const k = kiritma();
    k.qatorlar = [{ ...k.qatorlar[0], summaNdsiz: null }];
    const r = esfHujjatQur(k);
    expect(r.hujjat.jami.summaNdsizTiyin).toBeNull();
    expect(r.yetishmaydi.some((x) => x.joy === 'qatorlar[0].summaNdsiz')).toBe(true);
  });
  it('narx miqdorga aniq bo‘linmasa — null, taxmin yo‘q', () => {
    const k = kiritma();
    k.qatorlar = [{ nom: 'Beton', miqdor: 3, summaNdsiz: 100, qqsSumma: 12, summaNdsBilan: 112, ikpu: '10305001001000000', birlikKodi: '113' }];
    const r = esfHujjatQur(k);
    expect(r.hujjat.qatorlar[0].narxTiyin).toBeNull();
    expect(r.yetishmaydi.map((x) => x.joy)).toContain('qatorlar[0].narx');
    k.qatorlar = [{ ...k.qatorlar[0], miqdor: 4 }];
    expect(esfHujjatQur(k).hujjat.qatorlar[0].narxTiyin).toBe(2500);
  });
  it('rekvizit yo‘q → yetishmaydi', () => {
    const k = kiritma();
    k.xaridor = { nom: 'X' };
    const joy = esfHujjatQur(k).yetishmaydi.map((x) => x.joy);
    expect(joy).toEqual(expect.arrayContaining(['xaridor.stir', 'xaridor.hisobRaqam', 'xaridor.mfo']));
  });
  it('F3 yig‘indisidan (mavjud esfQatorlarF3dan) — summa ko‘chiriladi', () => {
    const q = esfQatorlarF3dan({ obyektlar: [{ nom: 'A', ustun: { J: { itogo4: 10, qqs: 1.2, vsego: 11.2 } } }] } as never);
    const k = { ...kiritma(), qatorlar: q };
    expect(esfHujjatQur(k).hujjat.jami).toEqual({ summaNdsizTiyin: 1000, qqsTiyin: 120, summaNdsBilanTiyin: 1120 });
  });
});

describe('soliqEsfOqi — kiruvchi ESF JSON', () => {
  it('o‘z chiqargan golden faylimizni qayta o‘qiydi (aylanma)', () => {
    const r = soliqEsfOqi(golden('esf-f3-ikki-obyekt.soliq.json'));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.hujjat.jami).toEqual({ summaNdsizTiyin: 1259567895, qqsTiyin: 151148148, summaNdsBilanTiyin: 1410716043 });
    expect(r.hujjat.sotuvchi.stir).toBe('301234567');
    expect(soliqEsfObyekt(r.hujjat)).toEqual(JSON.parse(golden('esf-f3-ikki-obyekt.soliq.json')));
    expect(esfValidatsiya(r.hujjat, 'kiruvchi').ok).toBe(true);
  });
  it('matnli summa va DD.MM.YYYY sana', () => {
    const r = soliqEsfOqi(JSON.stringify({ FacturaDoc: { FacturaNo: '5', FacturaDate: '01.12.2026' }, ContractDoc: { ContractNo: '1', ContractDate: '02.01.2026' }, SellerTin: '301234567', BuyerTin: '207654321',
      ProductList: { Products: [{ OrdNo: 1, Name: 'Sement', Count: '2', Summa: '500,00', DeliverySum: '1 000,00', VatRate: 12, VatSum: '120', DeliverySumWithVat: '1120.00' }] } }));
    expect(r.ok && r.hujjat.hujjat.sana).toBe('2026-12-01');
    expect(r.ok && r.hujjat.qatorlar[0]).toMatchObject({ summaNdsizTiyin: 100000, qqsTiyin: 12000, summaNdsBilanTiyin: 112000, narxTiyin: 50000 });
    expect(r.ok && esfValidatsiya(r.hujjat, 'kiruvchi').ok).toBe(true);
  });
  it('JSON emas / tuzilma emas — rad', () => {
    expect(soliqEsfOqi('salom')).toMatchObject({ ok: false, code: 'JSON_XATO' });
    expect(soliqEsfOqi('{"ok":true}')).toMatchObject({ ok: false, code: 'TUZILMA_XATO' });
    expect(soliqEsfOqi('[]')).toMatchObject({ ok: false, code: 'TUZILMA_XATO' });
  });
  it('esfSana: haqiqiy bo‘lmagan sana — null', () => {
    expect(esfSana('2026-02-30')).toBeNull();
    expect(esfSana('31.12.2026')).toBe('2026-12-31');
  });
});

describe('esfValidatsiya — negativlar', () => {
  const asos = (): EsfHujjat => {
    const k = kiritma();
    k.qatorlar = k.qatorlar.map((q) => ({ ...q, ikpu: '10305001001000000', birlikKodi: '1' }));
    return esfHujjatQur(k).hujjat;
  };
  const kod = (h: EsfHujjat, rejim: 'chiquvchi' | 'kiruvchi' = 'chiquvchi') => esfValidatsiya(h, rejim).xatolar.map((x) => x.kod);
  it('STIR noto‘g‘ri / bir xil', () => {
    const h = asos(); h.sotuvchi.stir = '12345';
    expect(kod(h)).toEqual(['STIR_XATO']);
    const h2 = asos(); h2.xaridor.stir = h2.sotuvchi.stir;
    expect(kod(h2)).toEqual(['BIR_XIL_STIR']);
  });
  it('1 tiyin farq: NDS siz + QQS ≠ NDS bilan', () => {
    const h = asos(); h.qatorlar[0].summaNdsBilanTiyin! += 1; h.jami.summaNdsBilanTiyin! += 1;
    expect(kod(h)).toEqual(['SUMMA_MOS_EMAS']);
  });
  it('jami qatorlar yig‘indisiga teng emas', () => {
    const h = asos(); h.jami.qqsTiyin! -= 1;
    expect(kod(h)).toEqual(['JAMI_MOS_EMAS']);
  });
  it('QQS stavkaga mos emas (2 tiyin) va ruxsat etilmagan stavka', () => {
    const h = asos(); h.qatorlar[1].qqsTiyin! += 2; h.qatorlar[1].summaNdsBilanTiyin! += 2; h.jami.qqsTiyin! += 2; h.jami.summaNdsBilanTiyin! += 2;
    expect(kod(h)).toEqual(['QQS_STAVKA_MOS_EMAS']);
    const h2 = asos(); h2.qatorlar[0].qqsFoiz = 20;
    expect(kod(h2)).toEqual(['QQS_STAVKA_NOMALUM']);
  });
  it('IKPU 17 raqam emas; kiruvchida IKPU yo‘qligi xato emas', () => {
    const h = asos(); h.qatorlar[0].ikpu = '12AB';
    expect(kod(h)).toEqual(['IKPU_XATO']);
    const h2 = asos(); h2.qatorlar[0].ikpu = null; h2.qatorlar[0].birlikKodi = null;
    expect(kod(h2, 'kiruvchi')).toEqual([]);
    expect(kod(h2)).toEqual(['IKPU_YOQ', 'BIRLIK_YOQ']);
  });
  it('manfiy, noma’lum summa, miqdor 0, sana xato, qator yo‘q, versiya', () => {
    const h = asos(); h.qatorlar[0].summaNdsizTiyin = null;
    expect(kod(h)).toContain('SUMMA_YOQ');
    const h2 = asos(); h2.qatorlar[0].miqdor = 0;
    expect(kod(h2)).toContain('MIQDOR_XATO');
    const h3 = asos(); h3.hujjat.sana = '2026-13-01';
    expect(kod(h3)).toEqual(['SANA_XATO']);
    const h4 = asos(); h4.qatorlar = [];
    expect(kod(h4)).toContain('QATOR_YOQ');
    expect(kod({ ...asos(), versiya: 'x' } as unknown as EsfHujjat)).toEqual(['VERSIYA']);
    const h5 = asos(); h5.qatorlar[0].summaNdsizTiyin = -1;
    expect(kod(h5)).toContain('SUMMA_MANFIY');
  });
  it('narx × miqdor ≠ summa', () => {
    const h = asos(); h.qatorlar[0].narxTiyin! += 1;
    expect(kod(h)).toEqual(['NARX_MOS_EMAS']);
  });
});
