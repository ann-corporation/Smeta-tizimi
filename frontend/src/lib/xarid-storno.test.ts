import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { boglashRadMatni, oqishRadMatni, SABAB_KAMIDA, stornoRadMatni, tolovBekorRadMatni } from './xarid-storno';

/** Rad kodlari migratsiyadan o'qiladi: SQL ga yangi kod qo'shilsa va gapi yozilmasa — shu test qizaradi. */
const SQL = readFileSync(join(process.cwd(), '../supabase/migrations/20270303131000_t2_zayavka_xarid_storno_v1.sql'), 'utf8');
const tana = (fn: string) => SQL.slice(SQL.indexOf(`function public.${fn}(`)).split('$function$')[1];
const kodlar = (fn: string) => [...new Set([...tana(fn).matchAll(/'code',\s*('[A-Z_]+'|case\b.*?\bend\b)/gs)].flatMap((m) => [...m[1].matchAll(/'([A-Z]{2,}(?:_[A-Z]+)*)'/g)].map((x) => x[1])))];
const rad = (code: string, javob: Record<string, unknown> = {}) => ({ ok: false as const, code, javob });
const UMUMIY = stornoRadMatni(rad('NOMALUM_KOD'));
/** Bu ikkisini interfeys o'zi yaratadi: foydalanuvchiga yetmaydi. */
const ICHKI = ['OPERATION_ID_REQUIRED'];

describe('rad kodi -> oddiy gap va keyingi qadam', () => {
  it('storno: SQL dagi har kodning o‘z gapi bor', () => {
    const k = kodlar('t2_zayavka_xarid_storno_v1').filter((x) => !ICHKI.includes(x));
    expect(k).toEqual(expect.arrayContaining(['QOLDIQ_YETMAYDI', 'DAVR_YOPIQ', 'QARZ_ASOSI_BOR', 'PROVODKA_BOR', 'AOSR_BOGLANGAN', 'LAB_BOGLANGAN', 'MJSH_TASDIQLAGAN', 'ZAYAVKA_YOPILGAN', 'KIRIM_ALLAQACHON_BEKOR', 'KIRIM_YOQ', 'SABAB_QISQA', 'TOLANGAN', 'KIRIM_KORZINKADA', 'SOROV_TOLGAN']));
    for (const c of k) { const m = stornoRadMatni(rad(c)); expect(m, c).not.toBe(UMUMIY); expect(m, c).not.toMatch(/undefined|NaN|[A-Z]{3,}_/); }
  });
  it('to‘lov belgisini qaytarish: SQL dagi har kodning o‘z gapi bor', () => {
    const k = kodlar('t2_zayavka_xarid_tolov_bekor_v1').filter((x) => !ICHKI.includes(x)); expect(k).toEqual(expect.arrayContaining(['TOLANMAGAN', 'SABAB_QISQA', 'IZOH_UZUN', 'XARID_TOPILMADI']));
    for (const c of ['TOLANMAGAN', ...k]) expect(tolovBekorRadMatni(rad(c)), c).not.toBe(UMUMIY);
  });
  it('bog‘lash: SQL dagi har kodning o‘z gapi bor', () => {
    const k = kodlar('t2_zayavka_qator_bogla_v1').filter((x) => !ICHKI.includes(x));
    expect(k).toEqual(expect.arrayContaining(['QATOR_TOPILMADI', 'QATOR_BOSHQA_OBYEKT', 'QATOR_ESKI_VERSIYA', 'QATOR_RESURS_EMAS']));
    for (const c of k) expect(boglashRadMatni(rad(c)), c).not.toBe(UMUMIY);
  });
  it('qoldiq yetmasa sonlar aytiladi; noma‘lum son 0 deb ko‘rsatilmaydi', () => {
    const a = stornoRadMatni(rad('QOLDIQ_YETMAYDI', { qoldiq: 2, karantin: 0, kirim: 5, birligi: 't' }));
    expect(a).toContain('2 t'); expect(a).toContain('5 t'); expect(a).toContain('M-29');
    expect(stornoRadMatni(rad('QOLDIQ_YETMAYDI', { qoldiq: 6, karantin: 4, kirim: 5, birligi: 't' }))).toContain('4 t');
    const n = stornoRadMatni(rad('QOLDIQ_YETMAYDI', { qoldiq: null, kirim: 5, birligi: 't' }));
    expect(n).not.toMatch(/\b0\b/); expect(n).toContain('topilmadi');
    expect(stornoRadMatni(rad('DAVR_YOPIQ', { oy: '2026-11' }))).toContain('2026-11');
  });
  it('server yangilanmagan — sababi aytiladi, uchala joyda', () => {
    for (const f of [stornoRadMatni, boglashRadMatni, oqishRadMatni]) expect(f(rad('FUNKSIYA_YOQ'))).toContain('server yangilanmagan');
  });
  it('sababning eng kam uzunligi SQL bilan bir xil', () => {
    expect(tana('t2_zayavka_xarid_storno_v1')).toMatch(new RegExp(`length\\(v_sabab\\)\\s*<\\s*${SABAB_KAMIDA}|length\\(coalesce\\(v_sabab, ''\\)\\)\\s*<\\s*${SABAB_KAMIDA}`));
  });
});
