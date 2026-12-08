import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  HUJJAT_KALITLARI, HUJJAT_TURLARI, TAQDIM_MANBA_JADVAL, TAYYORGARLIK_QADAMLARI,
  keyingiBosqich, menQarorChiqaramanmi, otishMumkinmi, royxatdagiTokenKalitlari, taqdimHolatidanBosqich, taqdimResursiTurlari,
} from './index';
import { TAYYORGARLIK_USTUNLARI } from '../f2-oylik-paket/shartnoma';
import { SHABLON_TURLARI, type ShablonKirish } from '../hujjat-aylanish/toliqlik';
import type { HujjatTuri } from './turlar';

const SRC = resolve(__dirname, '../..');
const MIGRATIONS = resolve(__dirname, '../../../../supabase/migrations');

function fayllar(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n === 'fixtures') continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) fayllar(p, out);
    else if (/\.(ts|tsx)$/.test(n) && !/\.test\.(ts|tsx)$/.test(n)) out.push(p);
  }
  return out;
}
const turlar = Object.values(HUJJAT_TURLARI) as readonly HujjatTuri[];

describe('hujjat dvigateli reestri', () => {
  it('kalit yozuv kaliti bilan bir xil, takror yo\'q', () => {
    for (const k of HUJJAT_KALITLARI) expect(HUJJAT_TURLARI[k].kalit).toBe(k);
    expect(new Set(HUJJAT_KALITLARI).size).toBe(HUJJAT_KALITLARI.length);
  });

  it('har turda majburiy maydonlar bor, eksportyor fayli mavjud', () => {
    for (const t of turlar) {
      expect(t.majburiy.length, t.kalit).toBeGreaterThan(0);
      if (t.eksport) expect(existsSync(join(SRC, t.eksport.modul)), `${t.kalit}: ${t.eksport.modul}`).toBe(true);
      else expect(t.holat, t.kalit).toBe('rejada');
    }
  });

  it('shablon turlarining majburiy maydonlari ShablonKirish maydonlari (haqiqiy)', () => {
    const haqiqiy = new Set<keyof ShablonKirish>(['obyekt', 'raqam', 'sana', 'laboratoriya', 'sinovTuri', 'normativ', 'korsatkichlar', 'ishNomi', 'ishTavsifi', 'muddat', 'nuqsonlar', 'qabulQiluvchi', 'yuboruvchi', 'ilovalar', 'komissiya',
      'pudratchi', 'konstruksiya', 'marka', 'namunalar', 'mavzu', 'takliflar', 'golib']);
    for (const k of SHABLON_TURLARI) for (const m of HUJJAT_TURLARI[k].majburiy) expect(haqiqiy.has(m.kalit as keyof ShablonKirish), `${k}.${m.kalit}`).toBe(true);
  });

  it('har eksportyorli turda eksportdan oldingi tekshiruv bor va u haqiqiy qadamlarga ishora qiladi', () => {
    const qadamlar = new Set<string>(TAYYORGARLIK_QADAMLARI.map((q) => q.kalit));
    for (const t of turlar) {
      if (!t.eksport) continue;
      expect(t.tekshiruv.length, `${t.kalit}: tekshiruvsiz eksport`).toBeGreaterThan(0);
      for (const q of t.tekshiruv) expect(qadamlar.has(q), `${t.kalit}: noma'lum qadam ${q}`).toBe(true);
    }
    for (const q of TAYYORGARLIK_QADAMLARI) if (q.hujjat) expect(HUJJAT_TURLARI[q.hujjat], q.kalit).toBeDefined();
  });

  it('tayyorgarlik ustunlari tartibi o\'zgarmagan (xulq saqlanadi)', () => {
    expect([...TAYYORGARLIK_USTUNLARI]).toEqual(['fakt', 'f2', 'forma3', 'nakopitelniy', 'm29', 'ostatka', 'slichitelniy', 'summa']);
  });

  it('har qaror chiqaruvchi taqdim bor turda bor; taqdimsiz turda qaror bosqichi yo\'q', () => {
    for (const t of turlar) {
      if (!t.taqdim) { expect(t.bosqichlar, t.kalit).not.toContain('yuborildi'); expect(t.bosqichlar, t.kalit).not.toContain('qaror'); }
      if (t.bosqichlar.includes('qaror')) expect(t.imzo.tasdiqlaydi.length, t.kalit).toBeGreaterThan(0);
      expect(t.imzo.tasdiqlaydi, t.kalit).not.toContain(t.imzo.tayyorlaydi);
    }
  });

  it('token kaliti yo\'q turda sabab yozilgan', () => {
    for (const t of turlar) if (!t.tokenKalit) expect(t.tokenYoq, t.kalit).toBeTruthy();
  });
});

describe('guard: taqdim resurslari', () => {
  /** t2_tomon_resurs seed: `('kalit', ..., array[..], taqdim_mumkin, faol, ...)`; keyingi migratsiyalar faol/taqdim_mumkin ni o'zgartirishi mumkin. */
  function seed() {
    const m = new Map<string, { taqdim: boolean }>();
    /* Baza seed + keyingi migratsiyalarda qo'shilgan resurslar (subpudratchi: sub_ish, sub_akt). */
    for (const f of ['20261106200000_t2_tomon_aloqa_v1.sql', '20261216300000_t2_subpudratchi_v1.sql']) {
      const sql = readFileSync(join(MIGRATIONS, f), 'utf8');
      for (const r of sql.matchAll(/\(\s*'([a-z_0-9]+)',[^\n]*?array\[[^\]]*\],\s*(true|false),/g)) m.set(r[1], { taqdim: r[2] === 'true' });
    }
    return m;
  }

  it('DB da taqdim_mumkin har resursning reestrda turi bor', () => {
    const s = seed();
    const taqdimli = [...s].filter(([, v]) => v.taqdim).map(([k]) => k);
    expect(taqdimli.sort()).toEqual(['aosr', 'f2', 'hujjat', 'sub_akt']);
    for (const r of taqdimli) expect(taqdimResursiTurlari(r).length, `resurs ${r} uchun reestrda tur yo'q`).toBeGreaterThan(0);
  });

  it('reestrdagi har taqdim resursi DB da taqdim_mumkin', () => {
    const s = seed();
    for (const t of turlar) if (t.taqdim) expect(s.get(t.taqdim.resurs)?.taqdim, `${t.kalit} → ${t.taqdim.resurs}`).toBe(true);
  });

  it('manba jadvali bor resurslar reestr bilan mos (F2 → t2_akt, АОСР → t2_aosr)', () => {
    expect(TAQDIM_MANBA_JADVAL).toEqual({ f2: 't2_akt', aosr: 't2_aosr' });
    expect(HUJJAT_TURLARI.f2.taqdim.manbaJadval).toBe('t2_akt');
    expect(HUJJAT_TURLARI.aosr.taqdim.manbaJadval).toBe('t2_aosr');
  });

  it('kodda taqdimYubor(...) ga literal resurs berilsa, u reestrda bor', () => {
    const resurslar = new Set(turlar.flatMap((t) => (t.taqdim ? [t.taqdim.resurs] : [])));
    for (const f of fayllar(SRC)) {
      const matn = readFileSync(f, 'utf8');
      for (const m of matn.matchAll(/taqdimYubor\([^,]+,[^,]+,\s*'([a-z_0-9]+)'/g)) expect(resurslar.has(m[1]), `${f}: ${m[1]}`).toBe(true);
    }
  });
});

describe('guard: har eksport reestr orqali', () => {
  /** Kodda hujjat: 'XXX' sifatida ishlatilgan token kalitlari (hisobot/paket kalitlari ro'yxatsiz — avtomatik yig'iladi). */
  function kodTokenKalitlari() {
    const topilgan = new Map<string, string>();
    for (const f of fayllar(SRC)) {
      for (const m of readFileSync(f, 'utf8').matchAll(/\bhujjat:\s*'([A-Z0-9_-]+)'/g)) topilgan.set(m[1], f);
    }
    return topilgan;
  }

  it('kodda ishlatilgan token kalitlari yigiladi va nomi togri (A-Z, 0-9, _, -)', () => {
    const topilgan = kodTokenKalitlari();
    expect(topilgan.size).toBeGreaterThan(10);
    for (const [kalit, f] of topilgan) expect(/^[A-Z][A-Z0-9_-]+$/.test(kalit), `notogri token kaliti: ${kalit} (${f})`).toBe(true);

  });

  it('hujjat turlarining token kaliti kodda haqiqatan ishlatiladi (olik kalit yoq)', () => {
    const topilgan = kodTokenKalitlari();
    for (const k of royxatdagiTokenKalitlari()) {
      if (k === 'AOSR') continue; // dinamik o'tkaziladi
      expect(topilgan.has(k) || fayllar(SRC).some((f) => readFileSync(f, 'utf8').includes("'" + k + "'")), `reestrdagi token kaliti kodda yoq: ${k}`).toBe(true);

    }
  });
});
describe('hayot sikli', () => {
  it('taqdim holati → bosqich', () => {
    expect(taqdimHolatidanBosqich('yuborilgan')).toBe('yuborildi');
    expect(taqdimHolatidanBosqich('ko_rilmoqda')).toBe('yuborildi');
    expect(taqdimHolatidanBosqich('qabul')).toBe('qaror');
    expect(taqdimHolatidanBosqich('tuzatish')).toBe('qaror');
    expect(taqdimHolatidanBosqich('qaytarilgan')).toBe('qoralama');
  });
  it('o\'tishlar: oldinga bir bosqich; tuzatish/rad → qoralama; qabul → orqaga yo\'q', () => {
    expect(keyingiBosqich('f2', 'qoralama')).toBe('tekshiruv');
    expect(keyingiBosqich('f2', 'arxiv')).toBeNull();
    expect(keyingiBosqich('m29', 'tekshiruv')).toBe('arxiv');
    expect(otishMumkinmi('f2', 'qaror', 'qoralama', 'tuzatish')).toBe(true);
    expect(otishMumkinmi('f2', 'qaror', 'qoralama', 'qabul')).toBe(false);
    expect(otishMumkinmi('f2', 'qoralama', 'qaror')).toBe(false);
  });
  it('qarorni faqat qarshi tomon chiqaradi', () => {
    expect(menQarorChiqaramanmi('aosr', 'texnadzor')).toBe(true);
    expect(menQarorChiqaramanmi('aosr', 'pudratchi')).toBe(false);
    expect(menQarorChiqaramanmi('f2', 'pudratchi')).toBe(false);
  });
});

describe('Quruvchi hujjatlari: akt-sverka, naryad, ish haqi vedomosti (mavjud eksportyor + mavjud RPC)', () => {
  /** kalit → [eksportyor funksiyasi, UI chaqiruvchi fayl (token kaliti shu yerda ishlatiladi), RPC manbasi (src/api yoki functions ichida)] */
  const KUTILGAN = {
    akt_sverka: { funksiya: 'aktSverkaHujjat', ui: 'admin/buxgalteriya/HisobKitob.tsx', token: 'AKT_SVERKI', rpc: [['api/t2-bux-hisob.ts', 'bux_kontragent_v1'], ['api/t2-bux-hisob.ts', 'bux_sverka_v1']] },
    naryad: { funksiya: 'naryadHujjat', ui: 'admin/sahifalar/Naryad.tsx', token: 'NARYAD', rpc: [['api/t2-naryad.ts', 'naryad_ol_v1']] },
    ish_haqi_vedomost: { funksiya: 'ishHaqiVedomosti', ui: 'admin/hr/HrPul.tsx', token: 'ISH_HAQI_VEDOMOST', rpc: [['api/t2-hr.ts', 'hr_kpi_v1']] },
  } as const;

  it('reestrda bor, eksportyor funksiyasi modulda export qilingan va izohda nomi yozilgan', () => {
    for (const [k, v] of Object.entries(KUTILGAN)) {
      const t = HUJJAT_TURLARI[k as keyof typeof KUTILGAN] as HujjatTuri;
      expect(t.holat, k).toBe('ishlaydi');
      expect(t.eksport, k).not.toBeNull();
      const matn = readFileSync(join(SRC, t.eksport!.modul), 'utf8');
      expect(new RegExp(`export (async )?function ${v.funksiya}\\b`).test(matn), `${k}: ${v.funksiya}`).toBe(true);
      expect(t.eksport!.izoh, k).toContain(v.funksiya);
    }
  });

  it('token kaliti mavjud UI yo\'li bilan bir xil (yangi pul qoidasi qo\'shilmagan)', () => {
    for (const [k, v] of Object.entries(KUTILGAN)) {
      expect(HUJJAT_TURLARI[k as keyof typeof KUTILGAN].tokenKalit, k).toBe(v.token);
      expect(readFileSync(join(SRC, v.ui), 'utf8'), `${k}: ${v.ui}`).toContain(`hujjat: '${v.token}'`);
    }
  });

  it('ma\'lumot manbasi — mavjud RPC (yangi migratsiya yo\'q)', () => {
    for (const [k, v] of Object.entries(KUTILGAN)) {
      const t = HUJJAT_TURLARI[k as keyof typeof KUTILGAN] as HujjatTuri;
      for (const [fayl, rpc] of v.rpc) {
        expect(readFileSync(join(SRC, fayl), 'utf8'), `${k}: ${rpc}`).toContain(rpc);
        expect(t.eksport!.izoh, `${k}: izohda ${rpc}`).toContain(rpc);
      }
    }
  });

  it('hayot sikli: taqdimsiz, imzo tomonlari va bosqichlar mos', () => {
    for (const k of Object.keys(KUTILGAN) as Array<keyof typeof KUTILGAN>) {
      expect(HUJJAT_TURLARI[k].taqdim, k).toBeNull();
      expect(keyingiBosqich(k, 'qoralama'), k).toBe('tekshiruv');
      expect(keyingiBosqich(k, 'tekshiruv'), k).toBe('arxiv');
      expect(menQarorChiqaramanmi(k, 'pudratchi'), k).toBe(false);
    }
  });
});
