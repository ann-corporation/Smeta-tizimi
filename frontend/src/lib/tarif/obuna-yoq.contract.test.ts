/* Q1-TARIF-OBUNA-YOQ-20261205 — shartnoma: QURAI da OBUNA YO'Q, faqat token (egasi, 2026-12-05).
 * 1) UI/shlyuz manbalarida t2_tarif/t2_obuna o'qilmaydi, obuna/tarif narxi chiqmaydi va sotilmaydi.
 * 2) Migratsiya (so'nggi ta'rif) sotuvchi funksiyalarni OBUNA_YOQ ga aylantirgan, onboarding obuna yozmaydi.
 * Jadvallar 1-qadamda qoladi (DROP — keyingi PR); disk KVOTA o'qishi (_t2_hm_limit_v1, t2_hm_admin_v1) ruxsat etilgan. */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const FRONT = resolve(__dirname, '..', '..', '..');
const SRC = join(FRONT, 'src');
const MIGR = resolve(FRONT, '..', 'supabase', 'migrations');
const V = '20270210000100_t2_tarif_obuna_yoq_v1';
const oqi = (p: string) => readFileSync(p, 'utf8');

function* fayllar(dir: string): Generator<string> {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') yield* fayllar(p); } else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) yield p;
  }
}
const izohsiz = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const sqlIzohsiz = (s: string) => s.split(/\r?\n/).map((q) => q.replace(/--.*$/, '')).join('\n');

describe('obuna yo‘q: UI va shlyuz', () => {
  const manbalar = [...fayllar(SRC), ...fayllar(join(FRONT, 'functions'))].map((p) => ({ p, s: izohsiz(oqi(p)) }));
  // Reestr (domen.ts) jadval PREFIKS ro'yxati va generatsiya qilingan sayt xaritasi — nom sifatida qoladi (jadval hali bor), bu o'qish emas.
  const ruxsat = (p: string) => /lib[\\/]reestr[\\/]domen\.ts$|sayt-xaritasi[\\/]generated\.ts$/.test(p);

  it('hech bir UI/shlyuz fayli t2_tarif yoki t2_obuna jadvaliga murojaat qilmaydi', () => {
    const topilgan = manbalar.filter(({ p, s }) => !ruxsat(p) && /\bt2_(tarif|obuna)(?![a-z_])/.test(s)).map(({ p }) => p);
    expect(topilgan).toEqual([]);
  });

  it('obuna/tarif narxi va disk rejasi sotuvi UI da qaytmagan', () => {
    const naqsh = /oylik_tushum_som|disk_tariflar|hmRejaOl|obunaBelgila\b|t2_boshqaruv_tarif_saqla_v1|\bobunalar\s*:/;
    const topilgan = manbalar.filter(({ p, s }) => !/pageCatalog\.ts$|generated\.ts$/.test(p) && naqsh.test(s)).map(({ p }) => p);
    // hmRejaOl API o'rami (t2-hujjat-maydoni.ts) serverdan OBUNA_YOQ oladi — UI chaqirmaydi.
    expect(topilgan.filter((p) => !/t2-hujjat-maydoni\.ts$/.test(p))).toEqual([]);
  });

  it('DiskRejalari faqat hajm/limitni ko‘rsatadi: narx va «Sotib olish» yo‘q', () => {
    const s = izohsiz(oqi(join(SRC, 'hujjat-maydoni', 'DiskRejalari.tsx')));
    expect(s).not.toMatch(/narx_som|Sotib olish|hmRejaOl|tasdiqSora/);
  });

  it('Tokenlar sahifasi TokenHolat.obuna/tariflar ni o‘qimaydi', () => {
    const s = izohsiz(oqi(join(SRC, 'admin', 'sahifalar', 'Tokenlar.tsx')));
    expect(s).not.toMatch(/h\.obuna|h\.tariflar|\.disk_tariflar/);
    const t = izohsiz(oqi(join(SRC, 'api', 't2-token.ts')));
    expect(t).not.toMatch(/\bobuna:|tariflar:|TokenTarif/);
  });
});

describe('obuna yo‘q: migratsiya', () => {
  const sql = sqlIzohsiz(oqi(join(MIGR, `${V}.sql`)));
  const i0 = sql.indexOf('update public.t2_obuna');
  const funksiyalar = sql.slice(0, i0);
  const malumot = sql.slice(i0);
  const body = (n: string) => {
    const m = new RegExp(`function public[.]${n}\\b[\\s\\S]*?(?=create or replace function|$)`, 'i').exec(funksiyalar);
    return m ? m[0] : '';
  };

  it('fayllar to‘liq: .sql + .rollback.sql + .acceptance.sql', () => {
    for (const x of ['.sql', '.rollback.sql', '.acceptance.sql']) expect(existsSync(join(MIGR, `${V}${x}`)), x).toBe(true);
  });

  it('sotuvchi funksiyalar OBUNA_YOQ qaytaradi va jadvalga tegmaydi', () => {
    for (const n of ['t2_obuna_belgila_v1', 't2_boshqaruv_tarif_saqla_v1', 't2_hm_reja_ol_v1']) {
      const b = body(n);
      expect(b, n).toMatch(/'OBUNA_YOQ'/);
      expect(b, n).toMatch(/'sabab', 'obuna_yoq'/);
      expect(b, n).not.toMatch(/t2_tarif|t2_obuna(?![a-z_])|insert|update/i);
    }
  });

  it('o‘qish funksiyalari obuna narxi/rejasini chiqarmaydi, onboarding obuna yozmaydi, token bonusi qoladi', () => {
    for (const n of ['t2_token_holat_v1', 't2_boshqaruv_umumiy_v1', 't2_boshqaruv_kompaniyalar_v1']) {
      expect(body(n), n).not.toMatch(/'(obuna|tariflar|disk_tariflar|obunalar|oylik_tushum_som|tarif)'|t2_tarif|t2_obuna/);
    }
    for (const n of ['t2_sinov_boshlash_v1', 't2_kompaniya_ozi_och_v1']) expect(body(n), n).not.toMatch(/t2_obuna/);
    expect(body('t2_sinov_boshlash_v1')).toMatch(/sinov_boshlangich/);
    expect(body('t2_token_holat_v1')).toMatch(/'paketlar'/);
    expect(body('t2_token_holat_v1')).toMatch(/'narxlar'/);
  });

  it('ma‘lumot o‘chirilmaydi (DROP/DELETE/TRUNCATE yo‘q), faqat nofaol qilinadi', () => {
    expect(malumot).toBeTruthy();
    expect(sql).not.toMatch(/\bdrop\s+table|\btruncate\b/i);
    expect(malumot).not.toMatch(/\bdelete\s+from/i);
    expect(malumot).toMatch(/update public\.t2_obuna set holat = 'tugagan'/);
  });

  it('keyingi migratsiyalar t2_obuna ga qayta yozmaydi', () => {
    const keyin = readdirSync(MIGR).filter((f) => f > `${V}.sql` && f.endsWith('.sql') && !/\.(rollback|acceptance)\.sql$/.test(f));
    const buzgan = keyin.filter((f) => /insert\s+into\s+public\.t2_obuna|update\s+public\.t2_obuna/i.test(oqi(join(MIGR, f))));
    expect(buzgan).toEqual([]);
  });
});

describe('disk bepul kvotasi: 100 MB shaxsiy / 300 MB kompaniya (egasi, 2026-12-05)', () => {
  const D = '20270210000200_t2_disk_bepul_kvota_v1';
  const up = sqlIzohsiz(oqi(join(MIGR, `${D}.sql`)));
  const down = sqlIzohsiz(oqi(join(MIGR, `${D}.rollback.sql`)));

  it('bepul limitlar va fallback 100 MB / 300 MB, kvota javobida narx kodi', () => {
    expect(up).toMatch(/set disk_bepul_shaxsiy_bayt = 104857600, disk_bepul_kompaniya_bayt = 314572800 where id = 1/);
    expect(up).toMatch(/disk_bepul_shaxsiy_bayt from public\.t2_token_sozlama where id = 1\), 104857600\)/);
    expect(up).toMatch(/disk_bepul_kompaniya_bayt from public\.t2_token_sozlama where id = 1\), 314572800\)/);
    expect(up).toMatch(/'ortiqcha_narx_kodi', 'disk_ortiqcha'/);
  });

  it('#886 ga bog‘liq emas, token yechmaydi, fayl/versiyaga tegmaydi', () => {
    expect(up).not.toMatch(/t2_token_narx_tolovchi|t2_token_harakat|t2_token_yech|insert\s+into|delete\s+from|t2_hm_versiya\s+set|truncate/i);
  });

  it('rollback 200 MB / 1 GB ni tiklaydi', () => {
    expect(down).toMatch(/set disk_bepul_shaxsiy_bayt = 209715200 where id = 1 and disk_bepul_shaxsiy_bayt = 104857600/);
    expect(down).toMatch(/set disk_bepul_kompaniya_bayt = 1073741824 where id = 1 and disk_bepul_kompaniya_bayt = 314572800/);
    expect(down).not.toMatch(/ortiqcha_narx_kodi/);
  });
});
