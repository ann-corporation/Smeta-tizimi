// @vitest-environment node
// Q2-b shartnomasi: ijro paketi reyestrga faqat ZIP + bitta obyekt bilan saqlanadi; token yechilmaydi (pul modeli v3: o'z hujjatini topshirish BEPUL);
// saqlanmasa xato qaytadi (jim yutilmaydi).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = readFileSync(join(__dirname, 'hujjat-paket.ts'), 'utf8');
const blok = src.slice(src.indexOf("const ijro = b.reestr === 'ijro_paket'"), src.indexOf('if (b.yetkazish !== \'havola\''));

describe('hujjat-paket: reestr ijro_paket', () => {
  it('kirish tekshiruvlari: noma\'lum reestr turi, ZIP/obyekt kerak, boshqa obyekt hujjati rad', () => {
    for (const k of ['REESTR_TURI_NOMALUM', 'IJRO_PAKET_OBYEKT_ZIP_KERAK', 'IJRO_PAKET_BOSHQA_OBYEKT', 'REESTR_SAQLANMADI']) expect(blok).toContain(k);
  });
  it('diskArxivla orqali document_type ijro_paket, application/zip; javobda X-Reestr-Id va reestr_id', () => {
    expect(blok).toMatch(/diskArxivla\(ctx\.env, \{[^}]*turi: 'ijro_paket'[^}]*mime: 'application\/zip'/);
    expect(src).toContain("'X-Reestr-Id'");
    expect(src).toContain('reestr_id: reestrId');
  });
  it('reestr yo\'lida token RPC yo\'q', () => {
    expect(blok).not.toMatch(/t2_token_sarfla|t2_token_qaytar|TOKEN_YETMAYDI/);
  });
});
