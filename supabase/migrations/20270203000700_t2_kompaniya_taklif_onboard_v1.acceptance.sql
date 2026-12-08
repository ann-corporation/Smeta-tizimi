-- Acceptance: 20270203000700_t2_kompaniya_taklif_onboard_v1. BEGIN ... ROLLBACK — hech narsa saqlanmaydi. Soxta ma'lumot (KTO-*), real nom/INN YO'Q.
-- To'liq stsenariylar (rad yo'llari, INN moslash, noaniqlik, eskalatsiya, tezlik) — supabase/tests/kompaniya-taklif-pglite.mjs.
begin;
set local statement_timeout = '300s';

create or replace function pg_temp._k(p_ok boolean, p_qadam text, p_tafsilot text default '') returns void language plpgsql as $$
begin
  if p_ok is distinct from true then raise exception 'KTO qadam [%] %', p_qadam, p_tafsilot; end if;
end $$;

do $t$
declare
  q text := 'tayyorlov'; v_boss bigint; v_yangi bigint; v_k bigint; v_sh bigint; v_p bigint; r jsonb; v_hash text := encode(sha256(convert_to('tomon-taklif:KTOTESTKOD01', 'UTF8')), 'hex');
  v_inn text := '990000771';
begin
  insert into public.t2_foydalanuvchi (login, ism, holat) values ('kto-boss', 'KTO boss', 'faol') returning id into v_boss;
  insert into public.t2_foydalanuvchi (login, ism, holat) values ('kto-yangi', 'KTO yangi', 'faol') returning id into v_yangi;
  insert into public.t2_kompaniya (nom, kod) values ('KTO taklif qiluvchi', 'KTO-' || floor(random() * 1e9)::text) returning id into v_k;
  insert into public.t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (v_boss, v_k, 'boss', 'faol');
  insert into public.t2_shartnoma (kompaniya_id, raqam, nom, kim, holat) values (v_k, 'KTO-1', 'KTO', 'kto', 'faol') returning id into v_sh;
  insert into public.t2_shartnoma_tomon (kompaniya_id, shartnoma_id, rol, nom, inn) values (v_k, v_sh, 'Subpudratchi', 'KTO sub', v_inn) returning id into v_p;

  q := 'grantlar';
  perform pg_temp._k(not has_function_privilege('anon', 'public.t2_kompaniya_taklif_qabul_v1(bigint,text,text,bigint,text,text,text,uuid)', 'execute')
    and not has_function_privilege('authenticated', 'public.t2_kompaniya_taklif_qabul_v1(bigint,text,text,bigint,text,text,text,uuid)', 'execute')
    and has_function_privilege('service_role', 'public.t2_kompaniya_taklif_qabul_v1(bigint,text,text,bigint,text,text,text,uuid)', 'execute'), q, 'qabul grantlari');

  q := 'yaratish';
  r := public.t2_kompaniya_taklif_yarat_v1(v_boss, v_k, v_p, null, null, 'Pudratchi', '', 7, v_hash, gen_random_uuid());
  perform pg_temp._k((r->>'ok')::boolean and (r->>'kod_kerak')::boolean, q, r::text);
  perform pg_temp._k(exists (select 1 from public.t2_tomon_aloqa where shartnoma_tomon_id = v_p and kod_xesh = v_hash and havola_holat = 'ochiq'), q, 'xesh saqlanmadi');

  q := 'qabul';
  r := public.t2_kompaniya_taklif_qabul_v1(v_yangi, v_hash, 'yangi', null, 'KTO sub', null, null, gen_random_uuid());
  perform pg_temp._k((r->>'ok')::boolean and (r->>'yangi')::boolean and (r->>'ulangan_tomon')::int = 1, q, r::text);
  perform pg_temp._k(exists (select 1 from public.t2_shartnoma_tomon where id = v_p and tomon_kompaniya_id = (r->>'kompaniya_id')::bigint), q, 'tomon ulanmadi');
  perform pg_temp._k(not exists (select 1 from public.t2_azolik where foydalanuvchi_id = v_yangi and kompaniya_id = v_k), q, 'taklif qiluvchida a''zolik berildi');
  r := public.t2_kompaniya_taklif_qabul_v1(v_yangi, v_hash, 'yangi', null, 'KTO sub', null, null, gen_random_uuid());
  perform pg_temp._k(r->>'code' = 'TAKLIF_RAD', q, 'token qayta ishlatildi: ' || r::text);
end $t$;

rollback;
