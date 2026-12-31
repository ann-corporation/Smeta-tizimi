import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { qaytarishRadMatni } from './qaytarish';
import { qaytarishVaragi } from './maydon-bugun/qaytarish-hujjat';
import { hujjatKorinishi } from './hujjat-yozuvchi/korinish';
import type { Qaytarish } from '../api/t2-qaytarish';
import { bildirishnomaHavolasi, bildirishnomaMatnKaliti } from './bildirishnoma-matn';

const SQL = readFileSync(join(process.cwd(), '../supabase/migrations/20270303132000_t2_yetkazuvchi_qaytarish_v1.sql'), 'utf8');
const rad = (code: string, javob: Record<string, unknown> = {}) => ({ ok: false as const, code, javob });

describe('qaytarish: rad kodi -> oddiy gap', () => {
  it('SQL dagi har kodning o‘z gapi bor', () => {
    const tana = SQL.slice(SQL.indexOf('function public.t2_yetkazuvchiga_qaytar_v1(')).split('$function$')[1];
    const kodlar = [...new Set([...tana.matchAll(/'code',\s*'([A-Z_]+)'/g)].map((m) => m[1]))].filter((x) => !['OPERATION_ID_REQUIRED', 'FORMAT', 'TALAB', 'RAD_MIQDOR'].includes(x)); // bularni forma yubormaydi
    expect(kodlar).toEqual(expect.arrayContaining(['QOLDIQ_YETMAYDI', 'QARZ_ASOSI_BOR', 'DAVR_YOPIQ', 'MJSH_TASDIQLAGAN', 'OMBORDAN_BERILGAN', 'DALOLATNOMA_BOR']));
    for (const c of kodlar) { const m = qaytarishRadMatni(rad(c)); expect(m, c).not.toBe(qaytarishRadMatni(rad('NOMALUM'))); expect(m, c).not.toMatch(/undefined|NaN|[A-Z]{3,}_/); }
  });
  it('yopiq oy: kirim oyini ochish emas, ochiq oydagi sana so‘raladi', () => {
    const m = qaytarishRadMatni(rad('DAVR_YOPIQ', { oy: '2026-12' })); expect(m).toContain('2026-12'); expect(m).toContain('Ochiq oydagi sanani tanlang');
  });
  it('qoldiq yetmasa sonlar aytiladi; markaziy ombor javobida son yo‘q — 0 deb ko‘rsatilmaydi', () => {
    expect(qaytarishRadMatni(rad('QOLDIQ_YETMAYDI', { qoldiq: 2, kirim: 3, birligi: 't' }))).toMatch(/2 t .*3 t/); expect(qaytarishRadMatni(rad('QOLDIQ_YETMAYDI'))).not.toMatch(/0|—/);
  });
});

describe('Акт возврата', () => {
  const q: Qaytarish = { id: 1, raqam: 4, sana: '2026-12-31', nazoratId: 12, nomi: 'Синтетик цемент', birligi: 'т', kirimMiqdor: 10, miqdor: 3, qolgan: 7, kirimSana: '2026-12-30', yetkazuvchi: 'Sinov MChJ', yukXati: 'ТТН 15', yukXatiSana: null,
    sabab: 'Намок', talab: 'pul', topshirdi: 'Sinov O.', qabul: null, zayavkaId: 20, tolangan: null };
  const matn = (x: Qaytarish, tashkilot: string | null = 'Sinov Qurilish') => JSON.stringify(hujjatKorinishi(qaytarishVaragi(x, { tashkilot, obyekt: 'Maktab' })));
  it('raqam, sana, miqdorlar, sabab, talab va tomonlar; narx ustuni yo‘q', () => {
    const m = matn(q); for (const s of ['ВП-4', '31.12.2026', '30.12.2026', 'Sinov Qurilish', 'Maktab', 'Sinov MChJ', 'ТТН 15', 'Синтетик цемент', 'Намок', 'вернуть уплаченные деньги', 'Заявка №20', 'Sinov O.', 'представитель поставщика']) expect(m).toContain(s);
    expect(m).not.toMatch(/undefined|null ?г|NaN/); expect(m).not.toContain('оплачен.'); // to'lov noma'lum — hech narsa deyilmaydi
    expect(m).not.toContain('не изменена'); expect(matn({ ...q, joriyYozuv: true })).toContain('возврат учитывается датой настоящего акта');
  });
  it('to‘langanlik faqat ma‘lum bo‘lsa aytiladi; kompaniya nomi yo‘q — bo‘sh chiziq', () => {
    expect(matn({ ...q, tolangan: true })).toContain('товар оплачен'); expect(matn({ ...q, tolangan: false })).toContain('товар не оплачен'); expect(matn(q, null)).toContain('____');
  });
});

it('kechikish xabarlari: SQL dagi har mavzuning matni va sahifasi bor', () => {
  const mavzular = [...new Set([...SQL.matchAll(/t2_outbox_yoz\([^']*'([a-z_.]+)'/g)].map((m) => m[1]))]; expect(mavzular).toEqual(['taminot.kechikdi', 'buyurtma.kechikdi', 'buyurtma.topshirish_kechikdi', 'yuk.kechikdi']);
  for (const x of mavzular) { expect(bildirishnomaMatnKaliti(x), x).toBeTruthy(); expect(bildirishnomaHavolasi({ mavzu: x, parametrlar: {} }), x).toMatch(/^\/admin\//); }
  expect(bildirishnomaHavolasi({ mavzu: 'yuk.kechikdi', parametrlar: { yuk_id: 8 } })).toBe('/admin/yuk-birjasi?id=8');
});
