import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { faylOqishXatosi, faylXatosi, httpXatoKodi, ImportXato, importXato, importXatoMatni, oldindanKorinish, paketTanlovMatni, ushlanganXato } from './korinish';
import { IshVarogiTopilmadi, JamiKorinish, NatijaEkrani } from './Bosqichlar';
import { muammolarRoyxati } from './xulosa';

const daraxt = [{ type: 'rz', children: [
  { type: 'bl', kod: '', nom: 'ISH', children: [{ type: 'rs', summa: 1000 }, { type: 'mat', summa: 500.5 }, { type: 'ob' }] },
  { type: 'bl', kod: 'A-1', nom: 'ISH 2', children: [{ type: 'rs', summa: 0 }] },
] }];

describe('ko‘rib chiqish: oldindan jami', () => {
  it('summa bor resurslar yig‘iladi; summasizi 0 emas, noma’lum', () => {
    const k = oldindanKorinish(daraxt, null);
    expect(k.resursSumma).toBe(1500.5);
    expect(k.kodsizIsh).toBe(1);
    expect(k.podval).toBe('topilmadi');
    expect(k.qqsFoiz).toBe(12);
    expect(oldindanKorinish([{ type: 'rz', children: [{ type: 'rs' }] }], null).resursSumma).toBeNull();
    expect(oldindanKorinish([{ type: 'rz', children: [{ type: 'rs' }] }], null).resursQqsBilan).toBeNull();
  });

  it('fayl podvali: QQS foizi, fayl jami va to‘g‘ridan-to‘g‘ri xarajat bilan farq', () => {
    const k = oldindanKorinish(daraxt, {
      holat: 'topildi', koeffitsientlar: { 'НДС': 12, 'СТРАХОВАНИЕ': 0.32 },
      qatorlar: [{ kod: 'pryamye', summa: 1500, masshtab: 1 }, { kod: 'vsego', summa: 2, masshtab: 1000 }],
    });
    expect(k.qqsFaylda).toBe(true);
    expect(k.faylVsego).toBe(2000);
    expect(k.faylPryamye).toBe(1500);
    expect(k.farqPryamye).toBe(0.5);
    expect(k.podvalFoizSoni).toBe(2);
    expect(k.resursQqsBilan).toBeGreaterThan(k.resursSumma as number);
  });

  it('muammolar: narxsiz qatorlar tafsiloti, shifrsiz ish va podval yo‘qligi chiqadi', () => {
    const m = muammolarRoyxati({ lrvTanlanmagan: false, narxsiz: 2, resursJami: 5, vedomostChiqarildi: 0, tekisVaraqlar: [], tushunilmadiVaraq: 0,
      narxsizQatorlar: ['K1 · BETON — RES da yo‘q'], kodsizIsh: 3, podvalYoq: true });
    expect(m.map((x) => x.kalit)).toEqual(['narxsiz', 'kodsiz', 'podval-yoq']);
    expect(m[0].tafsilot?.join(' ')).toContain('BETON');
  });

  it('JamiKorinish: noma’lum summa «—» ko‘rsatadi, 0 emas', () => {
    render(<JamiKorinish k={oldindanKorinish([{ type: 'rz', children: [{ type: 'rs' }] }], null)} />);
    const blok = screen.getByTestId('yuklash-jami');
    expect(blok.textContent).toContain('—');
    expect(blok.textContent).not.toMatch(/\b0,00\b/);
    expect(blok.textContent).toContain('topilmadi');
  });
});

describe('xato matnlari texnik so‘zsiz', () => {
  it('server kodlari oddiy o‘zbekchaga o‘giriladi', () => {
    for (const kod of ['NETWORK', 'BAD_RESPONSE', 'AUTH_REQUIRED', 'TOO_MANY_ROWS', 'MISSING_ROWS', 'BAD_CHUNK_SIZE', 'MISSING_CONTEXT']) {
      const s = importXatoMatni(kod, undefined, '3-qism yuborilmadi');
      expect(s).not.toMatch(/[A-Z]{3,}_[A-Z]{2,}/);
      expect(s.startsWith('3-qism yuborilmadi: ')).toBe(true);
    }
    expect(importXatoMatni('NETWORK')).toContain('Internet');
    expect(importXatoMatni('BOSHQA_KOD', 'RPC xatosi: DB_FAIL')).not.toContain('DB_FAIL');
    expect(importXatoMatni('X', 'Obyekt topilmadi')).toBe('Obyekt topilmadi');
    // Brauzerning inglizcha xatolari xom ko'rinmaydi; token yetmasa — aniq sabab.
    expect(importXatoMatni(undefined, 'Failed to fetch')).toContain('Internet');
    expect(importXatoMatni(undefined, "Unexpected token '<', \"<!DOCTYPE \"... is not valid JSON")).toContain('Server javob bermadi');
    expect(importXatoMatni('TOKEN_YETMAYDI')).toContain('Token yetmaydi');
  });

  it('fayl o‘qilmasa sabab aytiladi: katta fayl, buzuq zip, parol', () => {
    expect(faylOqishXatosi(new Error('Fayl 50 MB dan katta.'), 50)).toContain('50 MB');
    expect(faylOqishXatosi(new Error('XLSX_NOT_A_ZIP'), 50)).toContain('Excel');
    expect(faylOqishXatosi(new Error('File is password protected'), 50)).toContain('parol');
    expect(faylOqishXatosi(new Error('boshqa'), 50)).toContain('Excelda ochib');
  });
});

describe('noto‘g‘ri fayl turi: nima bo‘ldi va nima qilish kerak', () => {
  const zip = new Error('XLSX_NOT_A_ZIP: End-of-central-directory record not found');
  it('PDF, Word, arxiv, CSV, HTML-xls, bo‘sh va vaqtinchalik fayl — har biri o‘z matni bilan', () => {
    const m = (nom: string, x: { hajm?: number; boshi?: string } = {}) => faylOqishXatosi(zip, 50, { nom, hajm: 100, ...x });
    expect(m('smeta.PDF')).toContain('PDF');
    expect(m('smeta.docx')).toContain('Word');
    expect(m('smeta.zip')).toContain('arxiv');
    expect(m('smeta.csv')).toContain('.csv');
    expect(m('rasm.png')).toContain('Excel fayl emas');
    expect(m('eksport.xls', { boshi: '<html><table>' })).toContain('HTML');
    expect(m('smeta.xlsx', { hajm: 0 })).toContain('0 bayt');
    expect(m('~$smeta.xlsx')).toContain('vaqtinchalik');
    expect(m('smeta.xlsx', { boshi: 'PK\u0003\u0004' })).toContain('Excelda ochib');
    for (const n of ['a.pdf', 'a.doc', 'a.rar', 'a.csv', 'a.xlsx']) expect(m(n)).not.toMatch(/XLSX_|End-of|directory/);
  });
  it('parol, katta fayl va band fayl — kengaytmadan ustun; .xls o‘quvchisi yuklanmasa fayl ayblanmaydi', () => {
    expect(faylOqishXatosi(new Error('File is password-protected'), 50, { nom: 'a.xlsx' })).toContain('parol');
    expect(faylOqishXatosi(new Error('Fayl 50 MB dan katta.'), 50, { nom: 'a.pdf' })).toContain('50 MB');
    expect(faylOqishXatosi(new Error('XLS_LEGACY_READER_UNAVAILABLE: …'), 50, { nom: 'a.xls' })).toContain('Internet');
    expect(faylOqishXatosi(Object.assign(new Error('x'), { name: 'NotReadableError' }), 50, { nom: 'a.xlsx' })).toContain('Excelni yopib');
  });
  it('faylXatosi: fayl boshi o‘qib bo‘lmasa ham matn chiqadi', async () => {
    const f = { name: 'a.xlsx', size: 9, slice: () => ({ arrayBuffer: () => Promise.reject(new Error('x')) }) } as unknown as File;
    expect(await faylXatosi(zip, 50, f)).toContain('haqiqiy Excel fayli emas');
  });
});

describe('server rad etsa: aniq matn va bitta amal', () => {
  it('HTTP holati va kodlar: kirish, ruxsat, band server, yopiq sessiya', () => {
    expect(httpXatoKodi(401)).toBe('AUTH_REQUIRED');
    expect(httpXatoKodi(502)).toBe('BAD_RESPONSE');
    expect(importXatoMatni(httpXatoKodi(403))).toContain('ruxsati yo‘q');
    expect(importXatoMatni('IMPORT_RPC_FAILED', 'Kanonik smeta importi bajarilmadi. (42501)')).toContain('ruxsati yo‘q');
    expect(importXatoMatni('AUTHORITY_UNAVAILABLE', 'Server vaqtincha javob bermadi.')).toContain('band');
    expect(importXatoMatni('IMPORT_SESSION_CLOSED')).toContain('smeta yozilganini tekshiring');
  });
  it('mavjud smeta → versiya amali; noma’lum sabab → «Kamchilik ayting»; boshqasida ortiqcha amal yo‘q', () => {
    expect(importXato('SMETA_ALREADY_EXISTS').amal).toBe('versiya');
    for (const x of [importXato('IMPORT_RPC_FAILED', '(23505)'), importXato('YANGI_KOD')]) {
      expect(x.amal).toBe('kamchilik');
      expect(x.message).toContain('«Kamchilik ayting»');
      expect(x.message).not.toMatch(/23505|YANGI_KOD/);
    }
    expect(importXato('NETWORK').amal).toBeUndefined();
  });
  it('ushlangan xato: tayyor matn o‘zgarmaydi (fayl nomi katta harfda bo‘lsa ham), JS xatosi xom chiqmaydi', () => {
    const tayyor = new ImportXato('«SMETA_2026.xlsx»: Fayl o‘qilmadi.');
    expect(ushlanganXato(tayyor, 'Qadam')).toBe(tayyor);
    const js = ushlanganXato(new TypeError("Cannot read properties of undefined (reading 'length')"), 'Import bajarilmadi').message;
    expect(js).toContain('Kutilmagan xato');
    expect(js).not.toContain('Cannot');
  });
  it('paket tanlovi kodlari ekranga chiqmaydi', () => {
    for (const k of ['PACKAGE_CONFIRMATION_REQUIRED', 'PACKAGE_SHEET_ROLE_REQUIRED', 'PACKAGE_LRV_REQUIRED', 'PACKAGE_RES_TARGET_REQUIRED', 'PACKAGE_SOURCE_KEY_DUPLICATE']) {
      expect(paketTanlovMatni(k, 'Лист1')).not.toContain('PACKAGE');
    }
  });
});

describe('ish varag‘i topilmasa — foydalanuvchi qotib qolmaydi', () => {
  it('sabab, varaqlar ro‘yxati va «Boshqa fayl tanlash» tugmasi chiqadi', () => {
    const yana = vi.fn();
    render(<IshVarogiTopilmadi varaqlar={['TITUL', 'SVOD']} onYana={yana} />);
    expect(screen.getByRole('alert').textContent).toContain('TITUL, SVOD');
    fireEvent.click(screen.getByText('Boshqa fayl tanlash'));
    expect(yana).toHaveBeenCalled();
  });
  it('bo‘sh kitob: «svod/titul» taxmini emas, fayl bo‘shligi aytiladi', () => {
    render(<IshVarogiTopilmadi varaqlar={['Лист1']} bosh onYana={() => {}} />);
    const m = screen.getByTestId('fayl-bosh').textContent;
    expect(m).toContain('yozuv yo‘q');
    expect(m).not.toContain('svod');
    expect(screen.getByText('Boshqa fayl tanlash')).toBeTruthy();
  });
});

describe('natija ekrani: keyingi qadam', () => {
  it('ruxsat bor — «F-2 tayyorlash» yagona asosiy tugma, fakt shart deyilmaydi', () => {
    const f2 = vi.fn();
    render(<NatijaEkrani qatorSoni={5} sanoq={null} muammolar={[]} onF2={f2} onSmeta={() => {}} onFakt={() => {}} />);
    const matn = screen.getByTestId('keyingi-qadam').textContent;
    expect(matn).toContain('smeta qoldig‘idan');
    expect(matn).not.toContain('narx yo‘q');
    fireEvent.click(screen.getByText('F-2 tayyorlash'));
    expect(f2).toHaveBeenCalled();
    expect([...document.querySelectorAll('.fz-btn--primary')].map((b) => b.textContent)).toEqual(['F-2 tayyorlash']);
  });
  it('F-2 bor, narxsiz resurs ham bor — tasdiqdan oldin narx kerakligi halol aytiladi', () => {
    render(<NatijaEkrani qatorSoni={5} sanoq={null} muammolar={[]} narxsizSoni={7} onF2={() => {}} />);
    const matn = screen.getByTestId('keyingi-qadam').textContent;
    expect(matn).toContain('7 ta resursda narx yo‘q');
    expect(matn).toContain('tasdiqlashdan oldin');
  });
  it('ruxsat yo‘q (onF2 berilmagan) — F-2 aytilmaydi, asosiy tugma smetani ochish', () => {
    render(<NatijaEkrani qatorSoni={5} sanoq={null} muammolar={[]} onSmeta={() => {}} />);
    expect(screen.queryByTestId('natija-f2')).toBeNull();
    expect(screen.getByTestId('keyingi-qadam').textContent).not.toContain('F-2');
    expect(screen.getByText('Smetani ochish').className).toContain('fz-btn--primary');
  });
  it('narxsiz qolsa — narxlash qadam sifatida aytiladi va tugma chaqiriladi', () => {
    const narx = vi.fn();
    render(<NatijaEkrani qatorSoni={1318} sanoq={{ bolim: 2, ish: 10, resurs: 40 }} muammolar={[]} narxsizSoni={7} onNarxlash={narx} />);
    expect(screen.getByTestId('keyingi-qadam').textContent).toContain('narx');
    fireEvent.click(screen.getByText('Narxlashga o‘tish'));
    expect(narx).toHaveBeenCalled();
  });
  it('narxsiz yo‘q bo‘lsa — narxlash tugmasi chiqmaydi', () => {
    render(<NatijaEkrani qatorSoni={5} sanoq={null} muammolar={[]} narxsizSoni={0} onNarxlash={() => {}} />);
    expect(screen.queryByText('Narxlashga o‘tish')).toBeNull();
  });
});