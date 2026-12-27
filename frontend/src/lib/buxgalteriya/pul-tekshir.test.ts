import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { bankQatorOgoh, davrYopiqMi, kassaTaraflari, summagaMos } from './pul-tekshir';
import { oyPaketiHujjat, tolovRoyxatiHujjat, tolovRoyxatiTarkibi } from './oy-paketi';
import type { BuxShartnoma, BuxTolov } from '../../api/t2-bux-hisob';
import type { IshHaqiXodim } from '../../api/t2-bux-ish-haqi';

const s = (id: number, k: number, inn: string | null = null): BuxShartnoma => ({ id, raqam: `${id}`, nom: null, asosiy: true, kontragent_id: k, kontragent: `K${k}`, inn });
const q = (kontragent_id: number, kod: string, yopilish: number) => ({ kontragent_id, kontragent: `K${kontragent_id}`, kod, yopilish }) as never;

describe('kassa taklifi', () => {
  const sh = [s(1, 10), s(2, 20)];
  const qoldiq = [q(10, '4010', 500), q(20, '4010', 500), q(10, '6010', -300), q(20, '6010', 70)];
  it('kirim — 4010 debet qoldig‘i; chiqim — 6010 kredit qoldig‘i; teskari qoldiq qarz emas', () => {
    expect(kassaTaraflari(sh, qoldiq, 'kirim', '').map((x) => x.qarz)).toEqual([500, 500]);
    expect(kassaTaraflari(sh, qoldiq, 'chiqim', '').map((x) => [x.id, x.qarz])).toEqual([[10, 300], [20, null]]);
  });
  it('summaga teng bir nechta qarz — hammasi ko‘rsatiladi, tanlov odamda; summa yo‘q — taklif yo‘q', () => {
    const t = kassaTaraflari(sh, qoldiq, 'kirim', '4010');
    expect(summagaMos(t, 500)).toHaveLength(2);
    expect(summagaMos(t, null)).toEqual([]);
    expect(summagaMos(t, 499)).toEqual([]);
  });
  it('yopiq oy va ko‘chirma qatori ogohlantirishlari', () => {
    const davrlar = [{ oy: '2026-11-01', holat: 'yopiq' as const }];
    expect(davrYopiqMi(davrlar, '2026-11-30')).toBe(true);
    expect(davrYopiqMi(davrlar, '2026-12-01')).toBe(false);
    const tolov = [{ shartnoma_id: 1, sana: '2026-12-02', summa: 100 } as BuxTolov];
    expect(bankQatorOgoh({ sana: '2026-12-02', summa: 100, inn: '222222222' }, s(1, 10, '111111111'), tolov, davrlar)).toEqual(['stir_mos_emas', 'takror_mumkin']);
    expect(bankQatorOgoh({ sana: '2026-11-02', summa: 100, inn: null }, null, tolov, davrlar)).toEqual(['davr_yopiq']);
  });
  it('kassa RPC argumentlari SQL imzosida bor (proxy bilan bir xil nomlar)', () => {
    const ildiz = resolve(__dirname, '../../..');
    const sql = readFileSync(resolve(ildiz, '../supabase/migrations/20270228140000_t2_bux_dubl_kassa_v1.sql'), 'utf8');
    const imzo = /function public\.t2_bux_kassa_yoz_v1\(([\s\S]*?)\)\s*returns/i.exec(sql)?.[1] ?? '';
    const proxy = readFileSync(resolve(ildiz, 'functions/api/sb-yoz.ts'), 'utf8');
    const yuk = /amal === 'bux_kassa_yoz_v1'[\s\S]*?yuk = \{([^\n]*)/.exec(proxy)?.[1] ?? '';
    for (const p of ['p_kontragent_id', 'p_shartnoma_id', 'p_tur', 'p_sana', 'p_summa', 'p_qarshi', 'p_asos', 'p_tasdiq']) {
      expect(imzo, p).toContain(p);
      expect(yuk, p).toContain(p);
    }
  });
});

const x = (p: Partial<IshHaqiXodim>) => ({ kadr_id: 1, ism: 'A', holat: 'tasdiqlangan', qoldiq: 100, ...p }) as IshHaqiXodim;
const matn = (b: Uint8Array) => { const k = XLSX.read(b, { type: 'array' }); return JSON.stringify(XLSX.utils.sheet_to_json(k.Sheets[k.SheetNames[0]], { header: 1 })); };

describe('to‘lov ro‘yxati va oy paketi', () => {
  it('faqat tasdiqlangan va ma’lum qoldiq; noma’lum 0 deb olinmaydi', () => {
    const l = [x({}), x({ kadr_id: 2, ism: 'B', qoldiq: null }), x({ kadr_id: 3, ism: 'C', holat: 'qoralama' })];
    const r = tolovRoyxatiTarkibi(l);
    expect(r.jami).toBe(100);
    expect(r.tolanadi).toHaveLength(1);
    const m = matn(tolovRoyxatiHujjat({ kompaniya: 'Sinov', oy: '2026-12', xodimlar: l }));
    expect(m).toContain('НАМУНА');
    expect(m).toContain('ставки не заданы');
  });
  it('reestr: to‘siq bo‘lsa oy tayyor emas deb yoziladi', () => {
    const m = matn(oyPaketiHujjat({ kompaniya: 'Sinov', oy: '2026-11', hujjatlar: [{ nom: 'OSV', ekranda: true }], qadamlar: [{ id: 'bank', nom: 'Bank', holat: 'qoldi', izoh: null, bandlar: [{ id: 'b', nom: 'Farq bor', soni: 2, summa: null, yol: null, ost: null }] }] }));
    expect(m).toContain('НЕ ГОТОВ');
    expect(m).toContain('Farq bor');
    expect(m).toContain('предварительный');
  });
});
