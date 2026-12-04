-- ACCEPTANCE: 20270208000600_t2_sub_kunlik_v1. BEGIN..ROLLBACK, sintetik ma'lumot (hech narsa qolmaydi).
-- Talab: 20261216300000 (subpudratchi) va 20261215100000 (foto_dalil) qo'llangan.
begin;
set local statement_timeout = '120s';

do $acc$
declare
  x bigint; y bigint; z bigint; ux bigint; uy bigint; uz bigint; ox bigint; rz bigint; b1 bigint; b2 bigint; al bigint;
  t1 bigint; t2 bigint; ak bigint; l1 bigint; l2 bigint; d1 bigint; dx bigint; r jsonb; v_oy date; v_kun date;
  o1 uuid := gen_random_uuid(); o2 uuid := gen_random_uuid(); o3 uuid := gen_random_uuid();
begin
  -- 0. Sxema: ustun + shakl cheklovi; foto manba CHECK regex 'sub_kunlik' ni o'tkazadi
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_sub_akt_qator' and column_name = 'kunlik' and is_nullable = 'YES') then
    raise exception 'ACC_FAIL 0a: kunlik ustuni yo''q yoki NOT NULL'; end if;
  if not exists (select 1 from pg_constraint where conname = 't2_sub_akt_qator_kunlik_shakl') then raise exception 'ACC_FAIL 0b: shakl cheklovi yo''q'; end if;
  if not ('sub_kunlik' ~ '^[a-z][a-z0-9_]{1,30}$') then raise exception 'ACC_FAIL 0c'; end if;
  if public._t2_sub_kunlik_shakl_ok('[{"sana":"2026-12-01","hajm":0,"actor_id":1,"operation_id":"00000000-0000-0000-0000-000000000001"}]')
     or public._t2_sub_kunlik_shakl_ok('[{"sana":"2026-12-01","actor_id":1,"operation_id":"00000000-0000-0000-0000-000000000001","begona":1}]')
     or not public._t2_sub_kunlik_shakl_ok('[{"sana":"2026-12-01","hajm":null,"izoh":"x","actor_id":1,"operation_id":"00000000-0000-0000-0000-000000000001","foto_idlar":[]}]')
     or not public._t2_sub_kunlik_shakl_ok(null) then
    raise exception 'ACC_FAIL 0d: shakl tekshiruvi'; end if;

  update t2_tomon_resurs set faol = true where kalit in ('sub_ish', 'sub_akt', 'tolov_holati');
  insert into t2_kompaniya (nom, kod, inn, faol) values ('ACC_KUN_GC', 'ACC-KGC', '920000191', true) returning id into x;
  insert into t2_kompaniya (nom, kod, inn, faol) values ('ACC_KUN_SUB', 'ACC-KSB', '920000192', true) returning id into y;
  insert into t2_kompaniya (nom, kod, inn, faol) values ('ACC_KUN_BEGONA', 'ACC-KBG', '920000193', true) returning id into z;
  insert into t2_foydalanuvchi (login, ism, holat) values ('acckun_gc', 'GC', 'faol') returning id into ux;
  insert into t2_foydalanuvchi (login, ism, holat) values ('acckun_sb', 'SUB', 'faol') returning id into uy;
  insert into t2_foydalanuvchi (login, ism, holat) values ('acckun_bg', 'BEGONA', 'faol') returning id into uz;
  insert into t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat) values (ux, x, 'boss', 'faol'), (uy, y, 'usta', 'faol'), (uz, z, 'boss', 'faol');
  insert into t2_obyekt (nom, kompaniya_id) values ('ACC-KUN-obyekt', x) returning id into ox;
  insert into t2_qator (obyekt_id, kompaniya_id, tur, nom, tartib) values (ox, x, 'rz', 'ACC-KUN bo''lim', 1) returning id into rz;
  insert into t2_qator (obyekt_id, kompaniya_id, ota_id, tur, kod, nom, birlik, hajm, narx, summa, tartib)
    values (ox, x, rz, 'bl', 'ACCK-1', 'ACCK ish bir', 'm2', 100, 1234.56, 123456, 2) returning id into b1;
  insert into t2_qator (obyekt_id, kompaniya_id, ota_id, tur, kod, nom, birlik, hajm, narx, summa, tartib)
    values (ox, x, rz, 'bl', 'ACCK-2', 'ACCK ish ikki', 'm2', 100, 1234.56, 123456, 3) returning id into b2;
  insert into t2_tomon_aloqa (taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, turi, holat, taklif_actor_id)
    values (x, y, 'pudratchi', 'subpudratchi', 'subpudrat', 'faol', ux) returning id into al;
  v_oy := date_trunc('month', current_date)::date;
  v_kun := v_oy;  -- oyning 1-kuni (har doim <= bugun)

  r := t2_sub_topshir_v1(ux, x, al, ox, jsonb_build_array(jsonb_build_object('qator_id', b1, 'hajm', 10, 'narx', 800), jsonb_build_object('qator_id', b2, 'hajm', 5)));
  if not (r->>'ok')::boolean then raise exception 'ACC_FAIL 1a: %', r; end if;
  select id into t1 from t2_sub_topshiriq where qator_id = b1 and holat = 'faol';
  select id into t2 from t2_sub_topshiriq where qator_id = b2 and holat = 'faol';
  r := t2_sub_akt_yoz_v1(uy, y, al, ox, v_oy, jsonb_build_array(jsonb_build_object('topshiriq_id', t1, 'hajm', 1), jsonb_build_object('topshiriq_id', t2, 'hajm', 1)));
  if not (r->>'ok')::boolean then raise exception 'ACC_FAIL 1b: %', r; end if;
  ak := (r->>'id')::bigint;
  select id into l1 from t2_sub_akt_qator where sub_akt_id = ak and topshiriq_id = t1;
  select id into l2 from t2_sub_akt_qator where sub_akt_id = ak and topshiriq_id = t2;

  -- foto: sub'ning o'z saqlangan foto_dalil hujjati; begona kompaniya hujjati rad
  insert into public.t2_document_registry(kompaniya_id, document_type, revision, original_filename, size_bytes, sha256, revision_seq, canonical_storage_status, status, finalized_at, r2_key, actor_id)
  values (y, 'foto_dalil', '1', 'acc_kun.jpg', 10, repeat('c', 64), 99701, 'stored', 'active', now(), 'docs/acc/kun1', uy) returning id into d1;
  insert into public.t2_document_registry(kompaniya_id, document_type, revision, original_filename, size_bytes, sha256, revision_seq, canonical_storage_status, status, finalized_at, r2_key, actor_id)
  values (z, 'foto_dalil', '1', 'acc_kun_bg.jpg', 10, repeat('d', 64), 99702, 'stored', 'active', now(), 'docs/acc/kun2', uz) returning id into dx;

  -- 2. Yozish + idempotentlik
  r := t2_sub_kunlik_yoz_v1(uy, y, l1, v_kun, 3, 'birinchi kun', jsonb_build_array(d1), o1);
  if not (r->>'ok')::boolean or (r->>'soni')::int <> 1 then raise exception 'ACC_FAIL 2a: %', r; end if;
  r := t2_sub_kunlik_yoz_v1(uy, y, l1, v_kun, 3, 'birinchi kun', jsonb_build_array(d1), o1);
  if not coalesce((r->>'qayta')::boolean, false) or jsonb_array_length((select kunlik from t2_sub_akt_qator where id = l1)) <> 1 then raise exception 'ACC_FAIL 2b: %', r; end if;
  r := t2_sub_kunlik_yoz_v1(uy, y, l1, v_kun, 2.5, null, null, o2);
  if not (r->>'ok')::boolean then raise exception 'ACC_FAIL 2c: %', r; end if;
  -- chegarasi: 3 + 2.5 + 5 > 10
  r := t2_sub_kunlik_yoz_v1(uy, y, l1, v_kun, 5, null, null, gen_random_uuid());
  if (r->>'ok')::boolean or r->>'code' <> 'HAJM_ORTIQ' then raise exception 'ACC_FAIL 2d: %', r; end if;
  r := t2_sub_kunlik_yoz_v1(uy, y, l1, v_kun, 1, null, jsonb_build_array(dx), gen_random_uuid());
  if (r->>'ok')::boolean or r->>'code' <> 'DALIL_BEGONA' then raise exception 'ACC_FAIL 2e: %', r; end if;
  r := t2_sub_kunlik_yoz_v1(uy, y, l1, (v_oy - 1), 1, null, null, gen_random_uuid());
  if (r->>'ok')::boolean or r->>'code' <> 'SANA_OYDAN_TASHQARI' then raise exception 'ACC_FAIL 2f: %', r; end if;
  r := t2_sub_kunlik_yoz_v1(uy, y, l1, v_kun, 0, null, null, gen_random_uuid());
  if (r->>'ok')::boolean or r->>'code' <> 'HAJM' then raise exception 'ACC_FAIL 2g: %', r; end if;

  -- 3. Begona: bosh pudratchi sub qatoriga yoza olmaydi; begona kompaniya a'zo emas -> 42501
  r := t2_sub_kunlik_yoz_v1(ux, x, l1, v_kun, 1, null, null, gen_random_uuid());
  if (r->>'ok')::boolean or r->>'code' <> 'TOPILMADI' then raise exception 'ACC_FAIL 3a: %', r; end if;
  begin
    perform t2_sub_kunlik_yoz_v1(uz, y, l1, v_kun, 1, null, null, gen_random_uuid());
    raise exception 'ACC_FAIL 3b: begona actor yozdi';
  exception when insufficient_privilege then null; end;
  r := t2_sub_kunlik_royxat_v1(uz, z, ak);
  if (r->>'ok')::boolean then raise exception 'ACC_FAIL 3c: begona ko''rdi: %', r; end if;

  -- 4. Ikki tomon o'qiydi; smeta narxi chiqmaydi; NULL hajm -> jami NULL
  r := t2_sub_kunlik_royxat_v1(uy, y, ak);
  if not (r->>'ok')::boolean or r->>'tomon' <> 'sub' or position('1234.56' in r::text) > 0 then raise exception 'ACC_FAIL 4a: %', r; end if;
  if (select (q->>'kunlik_jami')::numeric from jsonb_array_elements(r->'qatorlar') q where (q->>'id')::bigint = l1) <> 5.5 then raise exception 'ACC_FAIL 4b: %', r; end if;
  if (select q->'kunlik_jami' from jsonb_array_elements(r->'qatorlar') q where (q->>'id')::bigint = l2) <> 'null'::jsonb then raise exception 'ACC_FAIL 4c: %', r; end if;
  r := t2_sub_kunlik_royxat_v1(ux, x, ak);
  if not (r->>'ok')::boolean or r->>'tomon' <> 'bosh_pudratchi' or jsonb_array_length(r->'qatorlar') <> 2 then raise exception 'ACC_FAIL 4d: %', r; end if;

  -- 5. Kunlikdan: l1 -> 5.5, l2 (kunliksiz) o'zgarmaydi
  r := t2_sub_akt_kunlikdan_v1(uy, y, ak);
  if not (r->>'ok')::boolean or (select hajm from t2_sub_akt_qator where id = l1) <> 5.5 or (select hajm from t2_sub_akt_qator where id = l2) <> 1 then
    raise exception 'ACC_FAIL 5a: %', r; end if;
  if not (r->'kunliksiz') @> to_jsonb(l2) then raise exception 'ACC_FAIL 5b: %', r; end if;
  r := t2_sub_akt_kunlikdan_v1(uy, y, ak);   -- deterministik
  if not (r->>'ok')::boolean or (select hajm from t2_sub_akt_qator where id = l1) <> 5.5 then raise exception 'ACC_FAIL 5c: %', r; end if;
  -- Hajmsiz kun (faqat izoh) -> akt rad ETILMAYDI: o'sha kun hajmga qo'shilmaydi, dalil bo'ladi, ogohlantirish qaytadi
  r := t2_sub_kunlik_yoz_v1(uy, y, l2, v_kun, null, 'faqat izoh', null, o3);
  if not (r->>'ok')::boolean then raise exception 'ACC_FAIL 5d: %', r; end if;
  r := t2_sub_akt_kunlikdan_v1(uy, y, ak);
  if not (r->>'ok')::boolean or (r->>'hajmsiz_kunlar')::int <> 1 or r->>'ogohlantirish' <> '1 kun hajmsiz, faqat dalil'
     or (select hajm from t2_sub_akt_qator where id = l2) <> 1 or (select hajm from t2_sub_akt_qator where id = l1) <> 5.5 then
    raise exception 'ACC_FAIL 5e: %', r; end if;
  -- o'chirish
  r := t2_sub_kunlik_yoz_v1(uy, y, l2, null, null, null, null, gen_random_uuid(), o3);
  if not (r->>'ok')::boolean or (select kunlik from t2_sub_akt_qator where id = l2) is not null then raise exception 'ACC_FAIL 5f: %', r; end if;
  -- bosh pudratchi kunlikdan to'ldira olmaydi
  r := t2_sub_akt_kunlikdan_v1(ux, x, ak);
  if (r->>'ok')::boolean then raise exception 'ACC_FAIL 5g: %', r; end if;

  -- 6. Foto manbasi 'sub_kunlik': bosh pudratchi obyektida l1 ga bog'lanadi, begona qator id -> MANBA_TOPILMADI
  r := public._t2_foto_manba_tekshir(x, ox, 'sub_kunlik', l1);
  if not (r->>'ok')::boolean or (r->>'razdel_id')::bigint <> rz then raise exception 'ACC_FAIL 6a: %', r; end if;
  r := public._t2_foto_manba_tekshir(z, ox, 'sub_kunlik', l1);
  if (r->>'ok')::boolean then raise exception 'ACC_FAIL 6b: %', r; end if;
  r := public._t2_foto_manba_tekshir(x, ox, 'qator', b1);
  if not (r->>'ok')::boolean then raise exception 'ACC_FAIL 6c (eski shox): %', r; end if;

  -- 7. Yuborilgandan keyin yozib bo'lmaydi
  update t2_sub_akt set holat = 'yuborilgan' where id = ak;
  r := t2_sub_kunlik_yoz_v1(uy, y, l1, v_kun, 0.5, null, null, gen_random_uuid());
  if (r->>'ok')::boolean or r->>'code' <> 'HOLAT' then raise exception 'ACC_FAIL 7a: %', r; end if;
  r := t2_sub_akt_kunlikdan_v1(uy, y, ak);
  if (r->>'ok')::boolean or r->>'code' <> 'HOLAT' then raise exception 'ACC_FAIL 7b: %', r; end if;
  r := t2_sub_kunlik_yoz_v1(uy, y, l1, v_kun, 3, 'birinchi kun', jsonb_build_array(d1), o1);   -- qayta yuborilgan so'rov — qayta
  if not coalesce((r->>'qayta')::boolean, false) then raise exception 'ACC_FAIL 7c: %', r; end if;

  -- 8. Versiya qo'riqchisi (AGENTS.md §2c)
  if exists (select 1 from information_schema.routines where routine_schema = 'public' and routine_name = 't2_versiya_xabardorlik_audit_v1') then
    if exists (select 1 from public.t2_versiya_xabardorlik_audit_v1() a where a.nom in ('t2_sub_kunlik_royxat_v1', '_t2_foto_manba_tekshir', 't2_sub_kunlik_yoz_v1', 't2_sub_akt_kunlikdan_v1')) then
      raise exception 'ACC_FAIL 8: versiya audit'; end if;
  end if;
  raise notice 'ACC OK: 20270208000600_t2_sub_kunlik_v1';
end $acc$;

rollback;
