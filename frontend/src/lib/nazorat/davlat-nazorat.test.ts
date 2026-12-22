import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  davlatKarta, hujjatToplami, predQator, pulKalitlari, pulsizLabNatijalar, pulsizObyektlar, royxatKerak, yopishQadamlari, type PredEslatma,
} from './davlat-nazorat';

const pred = (p: Partial<PredEslatma> & { id: number }): PredEslatma => ({ sarlavha: 'x', muhimlik: 'oddiy', muddat: null, holat: 'ochiq', raund: 1, yaratildi: '2026-12-01T08:00:00Z', ...p });

describe('inspektor pulsiz proyeksiya', () => {
  const server = [{
    aloqa_id: 1, qarshi_kompaniya_id: 9, qarshi_nom: 'Pudratchi', qarshi_rol: 'pudratchi', obyekt_id: 5, obyekt_nom: 'Maktab', kutayotgan_taqdim: 2,
    shartnoma: { raqam: '1', summa_bez_nds: 1_000_000, jami_nds_bilan: 1_120_000 },
    f2: { soni: 3, jami: 500_000, royxat: [{ akt_id: 1, jami: 100, ustama: { pryamye: 1, ustamali: 2, podval: { vsego: 3 } } }], ustama_jami: { pryamye: 1 } },
  }];
  it('shartnoma va F2 puli o‘tmaydi, hech bir pul kaliti qolmaydi', () => {
    expect(pulKalitlari(server).length).toBeGreaterThan(5); // test o‘zi pulni topa oladi
    const r = pulsizObyektlar(server);
    expect(r).toEqual([{ aloqa_id: 1, qarshi_kompaniya_id: 9, qarshi_nom: 'Pudratchi', qarshi_rol: 'pudratchi', obyekt_id: 5, obyekt_nom: 'Maktab', kutayotgan_taqdim: 2 }]);
    expect(pulKalitlari(r)).toEqual([]);
    expect(JSON.stringify(r)).not.toMatch(/1000000|1120000|500000/);
  });
  it('{ ok: true } yoki obyekt ro‘yxat o‘rniga kelsa - oddiy xato', () => {
    expect(() => pulsizObyektlar({ ok: true })).toThrow(/ro‘yxat/);
    expect(() => pulsizObyektlar(null)).toThrow();
    expect(() => royxatKerak({ ok: true }, 'x')).toThrow();
  });
  it('laboratoriya natijasidan summa/invoys/qarz tushib qoladi; noma‘lum mos emas', () => {
    const r = pulsizLabNatijalar([{ id: 1, sinov_turi: 'beton', sinov_nom: 'Beton', natija: 'kutilmoqda', protokol_raqam: '7', summa: 900, invoys_raqam: 'I-1', qarz_yozildi: true, obyekt_id: 5, obyekt_nom: 'Maktab' }]);
    expect(r[0].natija).toBe('nomalum');
    expect(pulKalitlari(r)).toEqual([]);
    expect(Object.keys(r[0])).not.toContain('summa');
  });
});

describe('server shablonlari: inspeksiya roliga pul resursi berilmaydi', () => {
  it('t2_tomon_grant_shablon da qabul_rol=inspeksiya qatorlari faqat pulsiz resurslar', () => {
    const dir = join(__dirname, '../../../../supabase/migrations');
    const PUL_RESURS = ['shartnoma_xulosa', 'f2', 'tolov_holati', 'hujjat', 'fakt'];
    let topildi = 0;
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql') && !x.endsWith('.rollback.sql') && !x.endsWith('.acceptance.sql'))) {
      const s = readFileSync(join(dir, f), 'utf8');
      for (const m of s.matchAll(/\(\s*'[a-z_]+'\s*,\s*'inspeksiya'\s*,\s*'([a-z_]+)'/g)) {
        topildi++;
        expect(PUL_RESURS, `${f}: inspeksiya uchun pul resursi ${m[1]}`).not.toContain(m[1]);
      }
      for (const m of s.matchAll(/\(\s*'nazorat'\s*,\s*'inspeksiya'\s*\)/g)) void m;
    }
    expect(topildi).toBeGreaterThan(0);
  });
});

describe('ijro hujjatlari to‘plami', () => {
  it('yetishmaydigan hujjatlar sanaladi; lab_soni yo‘q bo‘lsa «yo‘q» deyilmaydi', () => {
    const r = hujjatToplami([
      { holat: 'qabul', ochiq_remark: 0, lab_soni: 1 },
      { holat: 'yuborilgan', ochiq_remark: 2, lab_soni: 0, lab_nomos: 1, lab_kutilmoqda: 1 },
      { holat: 'tuzatish', ochiq_remark: 0 },
    ], [{ natija: 'mos' }, { natija: 'mos_emas' }, { natija: 'kutilmoqda' }]);
    expect(r.aosr).toEqual({ soni: 3, qabul: 1, kutmoqda: 2 });
    expect(r.lab).toEqual({ soni: 3, mos: 1, mos_emas: 1, nomalum: 1 });
    expect(Object.fromEntries(r.yetishmaydi.map((y) => [y.kalit, y.soni]))).toEqual({ aosr_kutmoqda: 2, aosr_remark: 1, lab_yoq: 1, lab_nomos: 1, lab_kutilmoqda: 1 });
    expect(r.jurnallar).toBe('ochilmagan');
  });
  it('bo‘sh ro‘yxat: hech narsa yetishmaydi deb o‘ylab topilmaydi', () => {
    expect(hujjatToplami([], []).yetishmaydi).toEqual([]);
  });
});

describe('predpisaniya kartasi', () => {
  it('yopish qadamlari holatga mos', () => {
    expect(yopishQadamlari('ochiq').map((x) => x.bajarildi)).toEqual([false, false, false]);
    expect(yopishQadamlari('bajarildi').map((x) => x.bajarildi)).toEqual([true, false, false]);
    expect(yopishQadamlari('yopildi').map((x) => x.bajarildi)).toEqual([true, true, true]);
    expect(predQator(pred({ id: 1, holat: 'bajarildi' }), '2026-12-22').keyingi).toBe('qayta_tekshiruv');
  });
  it('kechikkani birinchi, muddatsiz oxirida, yopilgan alohida', () => {
    const k = davlatKarta([
      pred({ id: 1, muddat: '2026-12-30' }), pred({ id: 2, muddat: '2026-12-10' }), pred({ id: 3 }), pred({ id: 4, holat: 'yopildi', muddat: '2026-01-01' }),
      pred({ id: 5, holat: 'bajarildi', muddat: '2026-12-01' }),
    ], '2026-12-22');
    expect(k.ochiq.map((q) => q.id)).toEqual([5, 2, 1, 3]);
    expect(k.jami).toEqual({ ochiq: 4, kechikkan: 2, tekshiruvda: 1 });
    expect(k.yopilgan.map((q) => q.id)).toEqual([4]);
    expect(k.ochiq[0].kechikkanKun).toBe(21);
    expect(k.yozilganKunlar).toEqual(['2026-12-01']);
  });
});
