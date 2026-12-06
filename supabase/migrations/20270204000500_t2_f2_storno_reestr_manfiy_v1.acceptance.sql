-- ACCEPTANCE: 20270204000500 (storno/minus F-2 akt reestrda MANFIY qator). BEGIN..ROLLBACK; muvaffaqiyat: NOTICE 'F2_REESTR_STORNO_PASS'.
-- Sintetik ma'lumot. S1 oddiy akt -> musbat qator (o'zgarmagan); S2 storno akt -> manfiy qator (ishora akt paketi bilan bir xil,
-- holat_matn «Сторно», asl akt yozuvi tegilmagan); S3 takror chaqiruv -> 'bor', qator soni o'zgarmaydi; S4 reestr jami = F-2 jami;
-- S5 storno bekor -> qator 'bekor'; S6 backfill: avto yozuvsiz storno akt dry-run da ko'rinadi, yozilgach 'bor'.
-- INSPEKTOR UCHUN dry-run (faqat o'qish, prodda ham xavfsiz): select public.t2_f2_reestr_storno_toldir_v1(<kompaniya_id>, true);
begin;
create function pg_temp.tr(p_k bigint, p_a bigint, p_u bigint, p_st text) returns void language plpgsql as $f$
declare r jsonb;
begin
  r := public.t2_akt_lifecycle_transition_v1(p_k, p_a, p_st, p_u, (select versiya from public.t2_akt where id = p_a), gen_random_uuid(), 'acc');
  if not coalesce((r->>'ok')::boolean, false) then raise exception 'FAIL transition % %: %', p_a, p_st, r; end if;
end $f$;
create function pg_temp.ap(p_k bigint, p_a bigint, p_u bigint) returns void language plpgsql as $f$
begin
  perform pg_temp.tr(p_k, p_a, p_u, 'submitted'); perform pg_temp.tr(p_k, p_a, p_u, 'checked'); perform pg_temp.tr(p_k, p_a, p_u, 'approved');
end $f$;
create function pg_temp.mk(p_k bigint, p_o bigint, p_q bigint, p_u bigint, p_oy date, p_tag text, p_ishora integer default 1) returns bigint language plpgsql as $f$
declare r jsonb;
begin
  r := public.t2_akt_yarat_v2(p_o, p_oy, jsonb_build_array(jsonb_build_object('qator_id', p_q, 'certified_quantity', p_ishora, 'certified_unit_price', 100, 'certified_amount', 100 * p_ishora)), p_u, p_tag, gen_random_uuid(), 'acc');
  if not coalesce((r->>'ok')::boolean, false) then raise exception 'FAIL yarat %: %', p_tag, r; end if;
  return (r->>'akt_id')::bigint;
end $f$;
create function pg_temp.kor(p_k bigint, p_a bigint, p_u bigint) returns bigint language plpgsql as $f$
declare r jsonb;
begin
  r := public.t2_akt_correction_create_v1(p_k, p_u, p_a, gen_random_uuid(), (select versiya from public.t2_akt where id = p_a), null, 'acc', null);
  if not coalesce((r->>'ok')::boolean, false) then raise exception 'FAIL korrektirovka %: %', p_a, r; end if;
  return (r->>'replacement_akt_id')::bigint;
end $f$;
do $acc$
declare k bigint; u bigint; o bigint; rz bigint; m1 bigint; sh bigint; a1 bigint; s1 bigint; s2 bigint; rid bigint; rid_s bigint; n int; n0 int; v jsonb;
        us numeric; qs numeric; qb numeric; r record;
begin
  insert into public.t2_kompaniya(nom, kod) values ('_TEST_STORNO_', gen_random_uuid()::text) returning id into k;
  insert into public.t2_foydalanuvchi(login, ism) values ('_TEST_STORNO_' || gen_random_uuid(), '_TEST_') returning id into u;
  insert into public.t2_azolik(foydalanuvchi_id, kompaniya_id, rol) values (u, k, 'admin');
  insert into public.t2_obyekt(nom, kompaniya_id) values ('_TEST_STORNO_1', k) returning id into o;
  insert into public.t2_shartnoma(kompaniya_id, raqam) values (k, '_TEST_STORNO_SH') returning id into sh;
  insert into public.t2_shartnoma_bog(shartnoma_id, obyekt_id) values (sh, o);
  insert into public.t2_qator(obyekt_id, kompaniya_id, tur, nom, tartib) values (o, k, 'rz', '_TEST_ RZ', 1) returning id into rz;
  insert into public.t2_qator(obyekt_id, kompaniya_id, ota_id, tur, kod, nom, birlik, hajm, narx, summa, kat, tartib, daraja)
    values (o, k, rz, 'mat', 'M1', 'TEST', 'M', 10, 100, 1000, U&'\041C\0410\0422', 2, 1) returning id into m1;

  -- S1: oddiy akt -> musbat avto qator
  a1 := pg_temp.mk(k, o, m1, u, date '2027-01-01', 'S-1');
  perform pg_temp.ap(k, a1, u);
  select id into rid from public.t2_f2_reestr_jami where akt_id = a1 and holat = 'faol' and kim = 'avto:' || a1;
  if rid is null then raise exception 'FAIL S1: oddiy akt qatori yo''q'; end if;
  if (select qqs_bilan from public.t2_f2_reestr_jami where id = rid) <= 0 then raise exception 'FAIL S1: oddiy qator musbat emas'; end if;

  -- S2: minus/storno akt -> manfiy qator; asl qator tegilmagan
  s1 := pg_temp.mk(k, o, m1, u, date '2027-02-01', 'S-2', -1);
  if (select hujjat_jami from public.t2_akt where id = s1) >= 0 then raise exception 'FAIL S2: akt manfiy emas (fixture)'; end if;
  perform pg_temp.ap(k, s1, u);
  select * into r from public.t2_f2_reestr_jami where akt_id = s1 and holat = 'faol';
  if r.id is null then raise exception 'FAIL S2: storno akt reestrga tushmadi'; end if;
  if r.kim <> 'avto:' || s1 or r.holat_matn <> U&'\0421\0442\043E\0440\043D\043E' then raise exception 'FAIL S2: kim/holat_matn'; end if;
  select p.paket into v from public._t2_summa_paket_v1(array[o], 'aktlar', array[s1]) p limit 1;
  if r.qqssiz is distinct from nullif(v->>'ustamali', '')::numeric or r.qqs is distinct from nullif(v->>'qqs', '')::numeric
     or r.qqs_bilan is distinct from nullif(v->>'qqs_bilan', '')::numeric then raise exception 'FAIL S2: reestr != akt paketi'; end if;
  if r.qqssiz >= 0 or r.qqs_bilan >= 0 then raise exception 'FAIL S2: qator manfiy emas'; end if;
  if not exists (select 1 from public.t2_f2_reestr_jami where id = rid and akt_id = a1 and holat = 'faol' and kim = 'avto:' || a1) then
    raise exception 'FAIL S2: asl akt yozuvi o''zgardi'; end if;
  rid_s := r.id;

  -- S3: takror -> 'bor', qator soni o'zgarmaydi
  select count(*) into n0 from public.t2_f2_reestr_jami where shartnoma_id = sh and holat = 'faol';
  v := public._t2_f2_reestr_avto_v1(s1);
  if v->>'holat' <> 'bor' then raise exception 'FAIL S3: % ', v; end if;
  select count(*) into n from public.t2_f2_reestr_jami where shartnoma_id = sh and holat = 'faol';
  if n <> n0 or n <> 2 then raise exception 'FAIL S3: qator soni % (2 kutilgan)', n; end if;

  -- S4: reestr jami (ustamali) = akt paketlari yig'indisi (F-2 jami)
  select sum(qqssiz) into us from public.t2_f2_reestr_jami where shartnoma_id = sh and holat = 'faol';
  select nullif(p.paket->>'ustamali', '')::numeric into qs from public._t2_summa_paket_v1(array[o], 'aktlar', array[a1, s1]) p limit 1;
  if us is distinct from qs then raise exception 'FAIL S4: reestr jami % != F-2 jami %', us, qs; end if;

  -- S6: backfill: avto qatorsiz storno akt (qatorni qo'lda 'bekor' qilib modellashtiramiz)
  update public.t2_f2_reestr_jami set holat = 'bekor' where id = rid_s;
  v := public.t2_f2_reestr_storno_toldir_v1(k, true);
  if (v->>'nomzod_jami')::int <> 1 or v->'nomzodlar'->0->>'akt_id' <> s1::text then raise exception 'FAIL S6: dry-run %', v; end if;
  if exists (select 1 from public.t2_f2_reestr_jami where akt_id = s1 and holat = 'faol') then raise exception 'FAIL S6: dry-run yozdi'; end if;
  v := public.t2_f2_reestr_storno_toldir_v1(k, false);
  if (v->>'yangi')::int <> 1 then raise exception 'FAIL S6: yozish %', v; end if;
  v := public.t2_f2_reestr_storno_toldir_v1(k, false);
  if (v->>'nomzod_jami')::int <> 0 then raise exception 'FAIL S6: takror %', v; end if;

  -- S5: storno bekor -> qator 'bekor'
  perform pg_temp.tr(k, s1, u, 'cancelled');
  if exists (select 1 from public.t2_f2_reestr_jami where akt_id = s1 and holat = 'faol') then raise exception 'FAIL S5: storno qatori bekor bo''lmadi'; end if;

  raise notice 'F2_REESTR_STORNO_PASS';
end $acc$;
rollback;
