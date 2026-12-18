/* OBUNA-LIMIT-20261218 — shartnoma: QURAI da OBUNA + Claude kabi 5 soatlik / haftalik limit (egasi, 2026-12-18).
 * Egasi so'zi (18.12.2026): «xuddi claude da ko'rsatib turadiku kichik aylanacha va ichida limiti to'lib boraveradi, shunaqa qilinishi
 *   kerak. oylik yillik obunalar va turlariga ko'ra tokenlarni xuddi claude daka 5 soatlik haftalik qilinishi kerak, ortiqchasi uchun token
 *   sotib olishni yo'lga qo'yish kerak, foydalanuvchi va kompaniya darajasida ishlashi kerak.»
 * Shu bilan 05.12 dagi «QURAI da OBUNA YO'Q, faqat token» qarori (Q1-TARIF-OBUNA-YOQ-20261205) BEKOR. Bu fayl o'sha qaror asosidagi
 * obuna-yoq.contract.test.ts o'rnini egallaydi. O'zgargan shartlar FAQAT shular: obuna endi YANGI jadvallar (t2_obuna_reja / _faol / _oyna /
 * _sorov) va yangi RPC lar orqali; eski t2_tarif / t2_obuna jadvallari va eski sotuvchi funksiyalar (OBUNA_YOQ) avvalgidek tegilmaydi.
 * SAQLANGAN: disk bepul kvotasi (100 MB / 300 MB), ma'lumot o'chirilmasligi, eski tarif narxi UI ga qaytmasligi, tannarx/limit raqami
 * mijozga chiqmasligi (tizim-maxfiy.ts). */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { obunaHolatTozala, obunaRejalarTozala } from '../../../functions/_shared/tizim-maxfiy';

const FRONT = resolve(__dirname, '..', '..', '..');
const SRC = join(FRONT, 'src');
const FN = join(FRONT, 'functions');
const MIGR = resolve(FRONT, '..', 'supabase', 'migrations');
const V = '20270210000100_t2_tarif_obuna_yoq_v1';
const OB = '20270212009500_t2_obuna_limit_v1';
const oqi = (p: string) => readFileSync(p, 'utf8');

function* fayllar(dir: string): Generator<string> {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') yield* fayllar(p); } else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) yield p;
  }
}
const izohsiz = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const sqlIzohsiz = (s: string) => s.split(/\r?\n/).map((q) => q.replace(/--.*$/, '')).join('\n');

describe('obuna: UI va shlyuz faqat YANGI RPC lar orqali (eski tarif/obuna jadvallari o\'qilmaydi)', () => {
  const manbalar = [...fayllar(SRC), ...fayllar(FN)].map((p) => ({ p, s: izohsiz(oqi(p)) }));
  // Reestr (domen.ts) jadval PREFIKS ro'yxati va generatsiya qilingan sayt xaritasi — nom sifatida qoladi (jadval hali bor), bu o'qish emas.
  const ruxsat = (p: string) => /lib[\\/]reestr[\\/]domen\.ts$|sayt-xaritasi[\\/]generated\.ts$/.test(p);

  it('hech bir UI/shlyuz fayli eski t2_tarif yoki t2_obuna jadvaliga murojaat qilmaydi', () => {
    const topilgan = manbalar.filter(({ p, s }) => !ruxsat(p) && /\bt2_(tarif|obuna)(?![a-z_])/.test(s)).map(({ p }) => p);
    expect(topilgan).toEqual([]);
  });

  it('eski tarif narxi va disk rejasi sotuvi UI da qaytmagan', () => {
    const naqsh = /oylik_tushum_som|disk_tariflar|hmRejaOl|obunaBelgila\b|t2_boshqaruv_tarif_saqla_v1|\bobunalar\s*:/;
    const topilgan = manbalar.filter(({ p, s }) => !/pageCatalog\.ts$|generated\.ts$/.test(p) && naqsh.test(s)).map(({ p }) => p);
    // hmRejaOl API o'rami (t2-hujjat-maydoni.ts) serverdan OBUNA_YOQ oladi — UI chaqirmaydi.
    expect(topilgan.filter((p) => !/t2-hujjat-maydoni\.ts$/.test(p))).toEqual([]);
  });

  it('DiskRejalari faqat hajm/limitni ko‘rsatadi: narx va «Sotib olish» yo‘q', () => {
    const s = izohsiz(oqi(join(SRC, 'hujjat-maydoni', 'DiskRejalari.tsx')));
    expect(s).not.toMatch(/narx_som|Sotib olish|hmRejaOl|tasdiqSora/);
  });

  it('Tokenlar sahifasi eski TokenHolat.obuna/tariflar ni o‘qimaydi; obuna — alohida API (t2-obuna.ts)', () => {
    const s = izohsiz(oqi(join(SRC, 'admin', 'sahifalar', 'Tokenlar.tsx')));
    expect(s).not.toMatch(/h\.obuna|h\.tariflar|\.disk_tariflar/);
    const t = izohsiz(oqi(join(SRC, 'api', 't2-token.ts')));
    expect(t).not.toMatch(/\bobuna:|tariflar:|TokenTarif/);
    const o = izohsiz(oqi(join(SRC, 'api', 't2-obuna.ts')));
    expect(o).toMatch(/obuna_holat_v1/);
    expect(o).toMatch(/obuna_rejalar_v1/);
  });

  it('shlyuz: o‘qish 2 (sb), yozish 2 (sb-yoz), pult 1+4 (boshqaruv) — sanab o‘tilgan, actor sessiyadan', () => {
    const sb = izohsiz(oqi(join(FN, 'api', 'sb.ts')));
    expect(sb).toMatch(/obuna_holat_v1: 'kompaniya_actor'/);
    expect(sb).toMatch(/obuna_rejalar_v1: 'kompaniya_actor'/);
    expect(sb).toMatch(/so\.soro === 'obuna_holat_v1'\) natija = obunaHolatTozala\(natija\)/);
    expect(sb).toMatch(/so\.soro === 'obuna_rejalar_v1'\) natija = obunaRejalarTozala\(natija\)/);
    const yoz = izohsiz(oqi(join(FN, 'api', 'sb-yoz.ts')));
    expect(yoz).toMatch(/obuna_sorov_v1: \{ rpc: 't2_obuna_sorov_v1' \}/);
    expect(yoz).toMatch(/obuna_ortiqcha_v1: \{ rpc: 't2_obuna_ortiqcha_v1' \}/);
    const b = izohsiz(oqi(join(FN, 'api', 'boshqaruv.ts')));
    for (const x of ['t2_boshqaruv_obuna_v1', 't2_boshqaruv_obuna_reja_saqla_v1', 't2_boshqaruv_obuna_sorov_hal_v1', 't2_boshqaruv_obuna_ber_v1', 't2_boshqaruv_obuna_bekor_v1']) expect(b, x).toContain(`'${x}'`);
  });

  it('mijoz javobida limit token soni, oyna sarfi va tannarx yo‘q (oq ro‘yxat)', () => {
    const h = obunaHolatTozala({ ok: true, balans: 5, obuna: { reja_kod: 'pro', nom: 'Pro', daraja: 'shaxsiy', davr: 'oylik', tugaydi: 'T', ortiqcha_ruxsat: false, ortiqcha_kim: 'shaxsiy', boshqara_oladi: true, limit_5soat: 1000, obuna_id: 3 },
      oyna_5soat: { foiz: 42, tiklanadi: 'T', sarf: 420, limit: 1000 }, hafta: { foiz: 18, tiklanadi: 'T', limit_hafta: 9 }, sorov: null, tannarx_som: 1 });
    expect(JSON.stringify(h)).not.toMatch(/limit|sarf|tannarx|obuna_id/);
    expect(h).toMatchObject({ balans: 5, oyna_5soat: { foiz: 42, tiklanadi: 'T' }, hafta: { foiz: 18 }, obuna: { reja_kod: 'pro', boshqara_oladi: true } });
    const r = obunaRejalarTozala({ ok: true, qqs_foiz: 12, rejalar: [{ kod: 'pro', nom: 'Pro', daraja: 'shaxsiy', tavsif: null, oylik_som: 1, yillik_som: 2, narx_belgilandi: true, imkoniyatlar: [], limit_5soat: 5, limit_hafta: 9, tartib: 1 }] });
    expect(JSON.stringify(r)).not.toMatch(/limit|tartib/);
  });
});

describe('eski «obuna yo‘q» migratsiyasi: ma‘lumot saqlanadi, eski sotuvchi funksiyalar tegilmagan', () => {
  const sql = sqlIzohsiz(oqi(join(MIGR, `${V}.sql`)));
  const i0 = sql.indexOf('update public.t2_obuna');
  const funksiyalar = sql.slice(0, i0);
  const malumot = sql.slice(i0);
  const body = (n: string) => {
    const m = new RegExp(`function public[.]${n}\\b[\\s\\S]*?(?=create or replace function|$)`, 'i').exec(funksiyalar);
    return m ? m[0] : '';
  };

  it('fayllar to‘liq: .sql + .rollback.sql + .acceptance.sql (eski va yangi)', () => {
    for (const f of [V, OB]) for (const x of ['.sql', '.rollback.sql', '.acceptance.sql']) expect(existsSync(join(MIGR, `${f}${x}`)), f + x).toBe(true);
  });

  it('eski sotuvchi funksiyalar OBUNA_YOQ qaytaradi va eski jadvalga tegmaydi; keyingi migratsiyalar ularni qayta yozmaydi', () => {
    for (const n of ['t2_obuna_belgila_v1', 't2_boshqaruv_tarif_saqla_v1', 't2_hm_reja_ol_v1']) {
      const b = body(n);
      expect(b, n).toMatch(/'OBUNA_YOQ'/);
      expect(b, n).toMatch(/'sabab', 'obuna_yoq'/);
      expect(b, n).not.toMatch(/t2_tarif|t2_obuna(?![a-z_])|insert|update/i);
      const keyin = readdirSync(MIGR).filter((f) => f > `${V}.sql` && f.endsWith('.sql') && !/\.(rollback|acceptance)\.sql$/.test(f));
      expect(keyin.filter((f) => new RegExp(`function public\\.${n}\\b`, 'i').test(oqi(join(MIGR, f)))), n).toEqual([]);
    }
  });

  it('o‘qish funksiyalari eski obuna narxi/rejasini chiqarmaydi, onboarding obuna yozmaydi, token bonusi qoladi', () => {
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

  it('keyingi migratsiyalar ESKI t2_obuna / t2_tarif jadvaliga yozmaydi (yangi t2_obuna_* jadvallari alohida)', () => {
    const keyin = readdirSync(MIGR).filter((f) => f > `${V}.sql` && f.endsWith('.sql') && !/\.(rollback|acceptance)\.sql$/.test(f));
    const buzgan = keyin.filter((f) => /(insert\s+into|update|delete\s+from)\s+public\.t2_(obuna|tarif)(?![a-z_])/i.test(oqi(join(MIGR, f))));
    expect(buzgan).toEqual([]);
  });
});

describe('yangi obuna migratsiyasi (egasi 18.12)', () => {
  const up = sqlIzohsiz(oqi(join(MIGR, `${OB}.sql`)));
  const fn = (n: string) => {
    const m = new RegExp(`create or replace function public[.]${n}\\b[\\s\\S]*?(?=create or replace function|$)`, 'i').exec(up);
    return m ? m[0] : '';
  };

  it('ma‘lumot o‘chirmaydi; seed narx/limit PLACEHOLDER (sotilmaydi)', () => {
    expect(up).not.toMatch(/\bdrop\s+table|\btruncate\b|\bdelete\s+from/i);
    const seed = /insert into public\.t2_obuna_reja\(kod, nom, daraja, tavsif, tartib\) values[\s\S]*?on conflict \(kod\) do nothing;/.exec(up)?.[0] ?? '';
    for (const k of ['bepul', 'pro', 'max', 'jamoa_pro', 'jamoa_max']) expect(seed, k).toContain(`'${k}'`);
    expect(seed).not.toMatch(/narx_belgilandi|limit_|_som/);
  });

  it('BARCHA sarf yo‘llari yagona helper orqali; narx formulasi (hisobla/ustama) o‘zgarmagan', () => {
    for (const n of ['t2_token_sarfla_v1', 't2_agent_sarf_yoz_v1', 't2_agent_sarf_tekshir_v1', 't2_disk_ortiqcha_yech_v1', '_t2_disk_qarz_yech_v1']) {
      expect(fn(n), n).toMatch(/_t2_obuna_yech_v1\(/);
    }
    expect(fn('t2_token_sarfla_v1')).toMatch(/t2_token_hisobla_v2\(p_amal, p_birlik_soni\)/);
    expect(fn('t2_agent_sarf_yoz_v1')).toMatch(/v_token := greatest\(ceil\(v_som \/ s\.token_som\), 1\)/);
  });

  it('mijoz RPC javobida limit raqami yo‘q', () => {
    expect(fn('t2_obuna_holat_v1')).not.toMatch(/'limit_5soat'|'limit_hafta'|'oyna5_sarf'|'hafta_sarf'/);
    expect(fn('t2_obuna_rejalar_v1')).not.toMatch(/'limit_5soat'|'limit_hafta'/);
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
