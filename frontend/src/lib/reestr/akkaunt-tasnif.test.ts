import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { egasi } from './domen';
import { migratsiyalarniOqi, sqlIzohsiz } from './domen.sql-tahlil';
import { KOCHADI, ODAM_EMAS, QOLADI, RAD, yoy } from './akkaunt-tasnif';

/**
 * TO'LIQLIK QO'RIQCHISI: akkauntlar birlashtirilganda hech bir jadval unutilmasin (docs/BITTA_AKKAUNT.md).
 * Manba — baza inventari (supabase/baseline/inventory) va hamma migratsiya: t2_foydalanuvchi(id) ga FK bo'lgan HAR ustun, hamda FK siz, lekin nomi odamni bildiradigan bigint ustunlar
 * (pul jadvallarida FK yo'q). FK siz va nomi odatdan tashqari ustunni bu test KO'RMAYDI — yangi jadvalda FK qo'ying.
 */
const ILDIZ = join(process.cwd(), '..');
const NOM = /^(foydalanuvchi_id|.*_foydalanuvchi_id|user_id|.*_user_id|kim|kim_.*|.*_kim|.*_by|actor|.*_actor|a_id|b_id|asosiy_id|ikkinchi_id|blok_id|kontakt_id|subyekt_id|masul|masul_id|odam|odam_id|aktor_id|.*actor_id|.*(dan|ga|chi|gan|di|sar|asi)_id|oldi|berdi|tuzdi|yozdi|yaratdi|tasdiqladi|imzoladi|qabul_qildi|bekor_qildi|bajardi|chiqardi|tayinladi|yangiladi|yangilovchi|muallif|[a-z_]*(gan|vchi))$/;
const SON = /^(bigint|int8|integer)$/i;
const FK = /references\s+(?:public\.)?t2_foydalanuvchi\b/i;

function ustunlar(): Set<string> {
  const topildi = new Set<string>();
  const inv = (f: string) => JSON.parse(readFileSync(join(ILDIZ, 'supabase', 'baseline', 'inventory', f), 'utf8').replace(/^\uFEFF/, '')) as Record<string, string>[];
  for (const x of inv('constraints.json')) { const m = /FOREIGN KEY \((\w+)\) REFERENCES (?:public\.)?t2_foydalanuvchi\(/i.exec(x.def); if (m) topildi.add(`${x.tbl}.${m[1]}`); }
  for (const x of inv('columns.json')) if (NOM.test(x.column_name) && SON.test(x.data_type)) topildi.add(`${x.table_name}.${x.column_name}`);
  const dir = join(ILDIZ, 'supabase', 'migrations');
  for (const f of readdirSync(dir).filter((n) => /^\d+_[^.]*\.sql$/.test(n))) {
    const s = sqlIzohsiz(readFileSync(join(dir, f), 'utf8'));
    const re = /create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?"?(\w+)"?\s*\(/gi;
    for (let m = re.exec(s); m; m = re.exec(s)) {
      const qism = ['']; let d = 1;
      for (let i = re.lastIndex; i < s.length && d; i++) { const c = s[i]; if (c === '(') d++; if (c === ')') d--; if (!d) break; if (c === ',' && d === 1) qism.push(''); else qism[qism.length - 1] += c; }
      for (const q of qism) {
        const u = /^\s*"?(\w+)"?\s+(\w+)/.exec(q); const k = /foreign\s+key\s*\((\w+)\)/i.exec(q);
        if (FK.test(q)) topildi.add(`${m[1]}.${k ? k[1] : u?.[1]}`); else if (u && NOM.test(u[1]) && SON.test(u[2])) topildi.add(`${m[1]}.${u[1]}`);
      }
    }
    for (const st of s.split(';')) {
      const a = /alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?(?:public\.)?(\w+)/i.exec(st); if (!a) continue;
      for (const x of st.matchAll(/add\s+column\s+(?:if\s+not\s+exists\s+)?(\w+)\s+(\w+)([^,;]*)/gi)) if (FK.test(x[3]) || (NOM.test(x[1]) && SON.test(x[2]))) topildi.add(`${a[1]}.${x[1]}`);
      for (const x of st.matchAll(/foreign\s+key\s*\((\w+)\)\s+references\s+(?:public\.)?t2_foydalanuvchi\b/gi)) topildi.add(`${a[1]}.${x[1]}`);
    }
  }
  return topildi;
}

const bazada = ustunlar();
const fn = migratsiyalarniOqi(ILDIZ).funksiyalar;
const tana = (n: string) => fn.get(n)?.tana ?? '';
const qaytarNomi = (n: string) => n.replace('_kochir_', '_qaytar_');
const tasnif = [...Object.values(KOCHADI), ...Object.values(RAD), ...Object.values(QOLADI)].flatMap(yoy);
/** «update public.J ... set A = ..., B = ...» → J.A, J.B (where gacha). */
const yozadi = (t: string) => [...t.matchAll(/update public\.(\w+)(?: \w+)? set ([\s\S]*?)(?= where | from |;)/g)].flatMap(([, j, set]) => [...set.matchAll(/(?:^|,)\s*(\w+) = /g)].map((x) => `${j}.${x[1]}`));

describe('akkaunt birlashtirish tasnifi', () => {
  it('t2_foydalanuvchi ga bog\'langan har ustun guruhda; eskirgani yo\'q', () => {
    expect(bazada.size).toBeGreaterThan(400);
    const bor = new Set([...tasnif, ...Object.keys(ODAM_EMAS)]);
    const yoq = [...bazada].filter((x) => !bor.has(x)).sort();
    expect(yoq, `Akkauntlar birlashtirilganda bu ustunlar nima bo'lishi YOZILMAGAN:\n  ${yoq.join('\n  ')}\n\nfrontend/src/lib/reestr/akkaunt-tasnif.ts da guruhini tanlang. Ko'chishi kerak bo'lsa shu domenning _kochir_ va _qaytar_ funksiyalariga ham qo'shing.`).toEqual([]);
    expect([...bor].filter((x) => !bazada.has(x)), 'tasnifda bor, bazada yo\'q').toEqual([]);
  });

  it('bitta ustun faqat bitta guruhda', () => {
    const hammasi = [...tasnif, ...Object.keys(ODAM_EMAS)];
    expect(hammasi.filter((x, i) => hammasi.indexOf(x) !== i)).toEqual([]);
  });

  it('ko\'chadigan har ustun O\'Z domenining funksiyasida ko\'chadi va qaytadi', () => {
    for (const [f, l] of Object.entries(KOCHADI)) for (const x of yoy(l)) {
      const [j, u] = x.split('.');
      expect(egasi(j)?.domen, `${f} → ${x}: boshqa domen jadvali`).toBe(egasi(f)?.domen);
      // Vitrina profili kalit bo'lgani uchun nusxa ochiladi (e'lonlar FK bilan bog'langan)
      if (x === 't2_bz_profil.foydalanuvchi_id') { expect(tana(f)).toContain('insert into public.t2_bz_profil (foydalanuvchi_id'); expect(tana(qaytarNomi(f))).toContain('delete from public.t2_bz_profil'); continue; }
      expect(yozadi(tana(f)), `${f} ko'chirmaydi`).toContain(x);
      expect(yozadi(tana(qaytarNomi(f))), `${qaytarNomi(f)} qaytarmaydi`).toContain(x);
      if (x !== 't2_foydalanuvchi.birlashgan_id') expect(tana(f), `${x}: jurnal izi yo'q`).toContain(`'${j}.${u}'`);
    }
  });

  it('muallif, texnik, maxfiy va rad ustunlariga birlashtirish YOZMAYDI; rad ustunlari tekshiriladi', () => {
    const yozilgan = [...Object.keys(KOCHADI).flatMap((f) => [f, qaytarNomi(f)]), ...Object.keys(RAD)].flatMap((f) => yozadi(tana(f)));
    const kochadi = new Set(Object.values(KOCHADI).flatMap(yoy));
    expect(yozilgan.length).toBeGreaterThan(80);
    expect([...new Set(yozilgan)].filter((x) => bazada.has(x) && !(x in ODAM_EMAS) && !kochadi.has(x))).toEqual([]);
    for (const [f, l] of Object.entries(RAD)) {
      expect(tana(f), `${f} faqat o'qiydi`).not.toMatch(/\b(update|insert into|delete from)\b/);
      for (const x of yoy(l)) { const [j, u] = x.split('.'); expect(tana(f)).toMatch(new RegExp(`from public\\.${j} where (\\w+ = p_eski or )?${u} = p_eski`)); }
    }
  });

  it('yadro aniq ro\'yxatni chaqiradi, dinamik SQL yo\'q', () => {
    const b = tana('_t2_akkaunt_birlashtir_yadro_v1'), q = tana('t2_akkaunt_birlashtir_qaytar_v1');
    for (const f of [...Object.keys(KOCHADI), ...Object.keys(RAD)]) expect(b.split(`public.${f}(`).length, f).toBe(2);
    for (const f of Object.keys(KOCHADI)) expect(q.split(`public.${qaytarNomi(f)}(`).length, f).toBe(2);
    const hammasi = [...fn.keys()].filter((n) => /_akkaunt_(kochir|qaytar)_v1$/.test(n));
    expect(hammasi.sort()).toEqual([...Object.keys(KOCHADI), ...Object.keys(RAD), ...Object.keys(KOCHADI).map(qaytarNomi)].sort());
    for (const f of [...hammasi, '_t2_akkaunt_birlashtir_yadro_v1', 't2_akkaunt_birlashtir_v1', 't2_akkaunt_birlashtir_qaytar_v1']) expect(tana(f), f).not.toMatch(/\bexecute\b/);
  });

  it('chetlab o\'tish yo\'li yo\'q: superadmin ham, odamning o\'zi (parol; email, Google, Telegram) ham bitta yadrodan o\'tadi', () => {
    const kirishlar = ['t2_akkaunt_birlashtir_v1', 't2_hisob_birlashtir_v1', 't2_hisob_birlashtir_v2'];
    for (const f of kirishlar) { expect(tana(f).split('public._t2_akkaunt_birlashtir_yadro_v1(').length, f).toBe(2); expect(yozadi(tana(f)), `${f} o'zi yozmaydi`).toEqual([]); expect(tana(f), f).not.toMatch(/\bexecute\b/); }
    const yopadi = [...fn.keys()].filter((n) => /set\s+holat = 'birlashtirildi'/.test(tana(n)));
    expect(yopadi, 'akkauntni faqat platforma domeni funksiyasi yopadi').toEqual(['_t2_platforma_akkaunt_kochir_v1']);
  });
});
