// PTO invariant testi uchun sxema: STUB jadvallar (asosiy jadvallar migratsiyalarda yo'q — `supabase/baseline/README.md`) +
// HAQIQIY migratsiya ta'riflari. Stublar faqat: asosiy jadvallar (ustunlari — funksiyalar o'qiydigan), auth/audit yordamchilari.
import { songiTarif, jadvalDDL, faylIboralari, bolak, iboralar } from './migratsiya-yuklash.mjs';

export const STUB_SQL = `
  create role anon; create role authenticated; create role service_role;
  create table public.t2_kompaniya(id bigint primary key, nom text, faol boolean default true);
  create table public.t2_loyiha(id bigint primary key, kompaniya_id bigint, nom text);
  create table public.t2_obyekt(id bigint primary key, nom text, kompaniya_id bigint, loyiha_id bigint, holat text);
  create table public.t2_shartnoma(id bigint primary key, kompaniya_id bigint, raqam text, nom text, holat text default 'faol', loyiha_id bigint);
  create table public.t2_shartnoma_bog(id bigserial primary key, shartnoma_id bigint, obyekt_id bigint, holat text default 'faol');
  create table public.t2_smeta_versiya(id bigint primary key); create table public.t2_foydalanuvchi(id bigint primary key); create table public.t2_kontragent(id bigint primary key); create table public.t2_smeta_revision(id bigint primary key, obyekt_id bigint, seq int);
  create table public.t2_qator(id bigint primary key, obyekt_id bigint not null, kompaniya_id bigint, ota_id bigint, tartib int, daraja smallint,
    tur text, raqam text, kod text, nom text, birlik text, birlik_key text, hajm numeric, narx numeric, kat text, summa numeric, norma numeric,
    qoshimcha boolean default false, zamena boolean default false, change_type text, replaces_line_id bigint, almashtirish_hajm numeric,
    versiya_holat text not null default 'faol', almashtirgan_versiya_id bigint, transport_usul text, versiya int default 1);
  create table public.t2_forma3(id bigint generated always as identity primary key, kompaniya_id bigint, loyiha_id bigint, obyekt_id bigint, shartnoma_id bigint, raqam text,
    davr_boshi date, davr_oxiri date, holat text not null default 'qoralama', bajarilgan_f2_summa numeric not null default 0,
    qoida_holat text default 'FORMA3_RULE_UNRESOLVED', qoida_manba text, izoh text, versiya integer not null default 1, operation_id uuid, actor_id bigint,
    esf_holat text, manba text, sotuv_summa numeric, f2_manba_versiya jsonb, yaratildi timestamptz default now(), yangilandi timestamptz default now());
  create table public.t2_akt(id bigint primary key, obyekt_id bigint, kompaniya_id bigint, tur text, raqam text, oy date, hujjat_jami numeric,
    holat text, lifecycle_status text, shartnoma_id bigint, forma3_id bigint, correction_of_akt_id bigint, versiya int default 1, kim text, izoh text, sana date, davr_muhr boolean default false, revision_id bigint);
  create table public.t2_akt_qator(id bigserial primary key, akt_id bigint not null, qator_id bigint not null, obyekt_id bigint, kompaniya_id bigint,
    hajm numeric, narx numeric, summa numeric, certified_quantity numeric, certified_amount numeric, baseline_narx numeric, baseline_summa numeric,
    actual_narx numeric, narx_manba text, narx_manba_id bigint, raw_snapshot jsonb, variance_summa numeric, izoh text);
  create index on public.t2_akt_qator(akt_id); create index on public.t2_akt_qator(qator_id);
  -- auth / audit chegarasi (haqiqiy funksiyalar tashqi autentifikatsiyaga bog'liq) — STUB:
  create function public.t2_actor_kompaniya_azo_tekshir(p_k bigint, p_a bigint) returns text language sql as $$ select 'boss'::text $$;
  create function public.t2_require_permission_v2(p_k bigint, p_a bigint, p_p text) returns void language sql as $$ select $$;
  create function public.t2_audit_yoz(p_k bigint, a text, b text, c bigint, d text, e text, f text) returns void language sql as $$ select $$;
  create function public._t2_hujjat_yangila_belgila_v1(p_k bigint, p_t text, p_i bigint, p_o bigint) returns void language sql as $$ select $$;
`;

/** Jadval DDL ni HAQIQIY migratsiyadan yuklash (FK lar stub jadvallarga qaraydi). */
export async function jadvallarYuklash(db, nomlar) {
  for (const n of nomlar) for (const d of jadvalDDL(n)) {
    try { await db.exec(d.sql); } catch (e) { if (!/already exists/.test(e.message)) throw new Error(`${d.fayl}: ${e.message}\n${d.sql.slice(0, 200)}`); }
  }
}

/** Funksiya(lar)ni HAQIQIY (eng oxirgi) ta'rifi bilan yuklash. */
export async function funksiyalarYuklash(db, royxat, log) {
  for (const [nom, argSoni] of royxat) {
    const t = songiTarif(nom, argSoni);
    await db.exec(t.sql);
    log?.push(`${nom}/${argSoni ?? '*'} <- ${t.fayl}`);
  }
}

/** Yamoq zanjiri: tartibli qadamlar [{fayl, ...}]. Har qadam HAQIQIY fayl matnidan. */
export async function zanjirYuklash(db, qadamlar, log) {
  for (const q of qadamlar) {
    let sqls;
    if (q.tarif) sqls = [songiTarif(q.tarif[0], q.tarif[1]).sql];
    else if (q.bolak) sqls = [bolak(q.fayl, q.bolak)];
    else sqls = faylIboralari(q.fayl, s => (q.olma ? !q.olma.test(s) : true) && (q.faqat ? q.faqat.test(s) : true));
    for (const s of sqls) {
      try { await db.exec(s); } catch (e) { throw new Error(`zanjir ${q.fayl}: ${e.message}\n--- ${s.slice(0, 300)}`); }
    }
    log?.push(`zanjir ${q.fayl}${q.bolak ? ' (DO bo\'lagi)' : ''}: ${sqls.length} ibora`);
  }
}
export { iboralar };
