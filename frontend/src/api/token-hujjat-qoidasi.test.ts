import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * QOIDA (egasi, 2026-10-16: "tizim maksimal pul ishlasin — har xizmat token hisoblasin"): foydalanuvchiga fayl
 * beradigan har joy (`downloadBlob(`, `a.download =`) token orqali beradi — `hujjatTokenBilan` (lib/token-hujjat.ts)
 * yoki `tokenBilan`. Yangi eksport tugmasi buni chetlab o'tolmaydi: bepul bo'lishi kerak bo'lsa — quyidagi
 * BEPUL ro'yxatiga SABABI bilan yoziladi (egasi ko'radi). AI uchun xuddi shu qoida: ai-hisob-qoidasi.test.ts.
 */
const ILDIZ = join(process.cwd(), 'src');   // vitest frontend/ papkasidan ishga tushadi

/** Ataylab bepul — sababi bilan. */
const BEPUL: Record<string, string> = {
  'lib/construction-document-control/export/download-helper.ts': 'yuklab berish yordamchisining o‘zi',
  'umumiy/hujjat/HujjatKorinish.tsx': 'ko‘rish oynasi — bu baytlar ochilishdan oldin token bilan to‘langan',
  'hujjat-maydoni/HujjatMaydoni.tsx': 'Diskdagi foydalanuvchi va tizim fayllarini ZIP qilish (allaqachon to‘langan/uning mulki); saqlangan baytlar, qayta hisob yo‘q',
  'admin/sahifalar/NormSmetaWorkbench.tsx': 'ichki review JSON (katalog tekshiruvi), hujjat emas',
  'components/imzo/ImzoUi.tsx': 'imzolangan nusxa (IMZO varag‘i qo‘shilgan) — avval to‘langan hujjatning qayta yuklanishi; takror yechilmaydi (egasi 2026-11-13), imzolashning o‘zi token yechadi (t2-imzo.ts, hujjat: IMZO)',
  'components/ombor/OmborIshJoyi.tsx': 'ostatka Excel: token SERVERDA yechiladi (/api/ombor-buyruq eksport -> serverSarfla, mazmun xeshi bo‘yicha; qayta yuklash bepul) — klientda ikkinchi marta yechilmaydi',
  'components/ombor/OmborHisobot.tsx': 'kirim-chiqim Excel: token SERVERDA yechiladi (/api/ombor-buyruq eksport tur=hisobot -> serverSarfla, mazmun xeshi bo‘yicha; qayta yuklash bepul) — klientda ikkinchi marta yechilmaydi',
  'admin/sahifalar/HujjatPaket.tsx': 'Hujjatlar paketi: yasaladigan hujjatlar /api/hujjat-yarat orqali (token SERVERDA yechiladi, serverSarfla; qayta yuklash bepul); Diskdagi versiyalar allaqachon tolangan (qayta yechilmaydi)',
  'lib/schet/schet-hujjat.ts': 'schet va akt PDF: token sotib olish hujjati (token yechish mantiqsiz), kompaniya o‘z schetini yuklaydi; egasi 2026-12-15 tasdiqladi',
  'admin/quruvchi/TopshirishKorinish.tsx': 'ijro reestri va topshirish to‘plami (ZIP, jurnallari bilan): o‘z hujjatini topshirish bepul — egasi 2026-12-31; to‘plamdagi pullik fayl to‘lov dalilini /api/hujjat-ol da baribir so‘raydi',
  'lib/lrv-plus-export.ts': '`lrvPlusYuklab` — chaqiruvchisi yo‘q (LRV HolatNative orqali token bilan beriladi)',
};

/** Boshqa agent lane'ida — ulanishi kutilmoqda (KOORDINATSIYA 2026-10-16). Ulangach shu ro'yxatdan o'chiring. */
const KUTILMOQDA: Record<string, string> = {
};

// Fayl berish = yuklab berish YOKI saytda to'liq ko'rsatish (ko'rish oynasida yuklab olish tugmasi bor).
const FAYL_BERISH = /downloadBlob\(|\.download\s*=|setAttribute\(\s*['"]download['"]|\bkorinish\.ochish\(|window\.open\(\s*URL\.createObjectURL/;
const TOKEN = /\b(hujjatTokenBilan|tokenBilan|hujjatYaratYuklab)\(/;
const izohsiz = (s: string) => s.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
function fayllar(d: string): string[] {
  return readdirSync(d).flatMap((n: string) => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? fayllar(p) : /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n) ? [p] : [];
  });
}

describe('Token hujjat qoidasi — fayl faqat token bilan beriladi', () => {
  const barcha = fayllar(ILDIZ).map((p) => relative(ILDIZ, p).replace(/\\/g, '/'));
  const beruvchi = barcha.filter((r) => FAYL_BERISH.test(izohsiz(readFileSync(join(ILDIZ, r), 'utf8'))));

  it('fayl beradigan har fayl token oladi, yoki BEPUL/KUTILMOQDA ro‘yxatida sababi bilan', () => {
    const buzilgan = beruvchi
      .filter((r) => !(r in BEPUL) && !(r in KUTILMOQDA))
      .filter((r) => !TOKEN.test(izohsiz(readFileSync(join(ILDIZ, r), 'utf8'))));
    expect(buzilgan).toEqual([]);
  });

  it('ro‘yxatlar eskirmaydi: KUTILMOQDA dagi fayl token olsa — ro‘yxatdan o‘chirilsin; yo‘q fayl qolmasin', () => {
    for (const r of [...Object.keys(BEPUL), ...Object.keys(KUTILMOQDA)]) expect(barcha, r).toContain(r);
    const ulangan = Object.keys(KUTILMOQDA).filter((r) => TOKEN.test(izohsiz(readFileSync(join(ILDIZ, r), 'utf8'))));
    expect(ulangan).toEqual([]);
  });

  it('rasmiy hujjat sahifalari token bilan beradi', () => {
    for (const f of ['admin/sahifalar/HolatNative.tsx', 'admin/sahifalar/M29Native.tsx', 'admin/sahifalar/NakopitelniyVedomost.tsx',
      'admin/sahifalar/LrvResSverkaPanel.tsx', 'admin/sahifalar/OfertaNative.tsx', 'admin/sahifalar/ResursVedomostNative.tsx',
      'admin/sahifalar/F2TarixNative.tsx', 'admin/sahifalar/ObosnovaniePanel.tsx', 'admin/sahifalar/F2TayyorlashNative.tsx', 'test02/TestAosr.tsx']) {
      expect(izohsiz(readFileSync(join(ILDIZ, f), 'utf8')), f).toMatch(TOKEN);
    }
  });
});
