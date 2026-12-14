-- Acceptance: 20270212003800 t2_korzinka_30kun_v1 (BEGIN..ROLLBACK; forward migratsiya qo'llangan bazada; prodda faqat 1-2 sinov yozuv, hammasi ROLLBACK).
begin;
set local statement_timeout = '120s';

do $$
declare
  v_actor bigint; v_komp bigint; v_eski bigint; v_yangi bigint; v_r jsonb; v_n int; v_ochirgan bigint;
begin
  select a.foydalanuvchi_id, a.kompaniya_id into v_actor, v_komp
    from t2_azolik a join t2_foydalanuvchi f on f.id = a.foydalanuvchi_id and f.holat = 'faol'
    join t2_kompaniya k on k.id = a.kompaniya_id and k.faol = true
   where a.holat = 'faol' and a.rol in ('admin','superadmin') limit 1;
  if v_actor is null then raise notice 'SKIP: mos admin topilmadi'; return; end if;

  insert into t2_kontragent (kompaniya_id, nom) values (v_komp, 'KORZINKA-SINOV-ESKI') returning id into v_eski;
  insert into t2_kontragent (kompaniya_id, nom) values (v_komp, 'KORZINKA-SINOV-YANGI') returning id into v_yangi;
  v_r := t2_arxivla_v1(v_actor, 'kontragent', v_eski);
  if not (v_r->>'ok')::boolean then raise exception 'arxivlanmadi: %', v_r; end if;
  v_r := t2_arxivla_v1(v_actor, 'kontragent', v_yangi);
  if not (v_r->>'ok')::boolean then raise exception 'arxivlanmadi: %', v_r; end if;

  -- 1) kim o'chirgan: ko'rinishda ochirgan_id = actor
  select ochirgan_id into v_ochirgan from t2_korzinka where jadval = 't2_kontragent' and id = v_eski;
  if v_ochirgan is distinct from v_actor then raise exception 'ochirgan_id noto''g''ri: %', v_ochirgan; end if;

  -- 2) bittasini 31 kun eskirtiramiz (eng eski vaqt - partiyada birinchi), ikkinchisi yangi qoladi
  update t2_arxiv_yozuv set vaqt = now() - interval '31 days' where tur = 'kontragent' and rid = v_eski;
  v_r := t2_korzinka_tozala_v1(30, 5, v_komp);
  if (v_r->>'tozalandi')::int < 1 then raise exception 'tozalanmadi: %', v_r; end if;
  select count(*) into v_n from t2_kontragent where id = v_eski;
  if v_n <> 0 then raise exception 'eski yozuv o''chmadi'; end if;
  select count(*) into v_n from t2_kontragent where id = v_yangi and holat = 'bekor';
  if v_n <> 1 then raise exception '30 kunlik yosh yozuv tegilib ketdi'; end if;

  -- 3) takror chaqirish zararsiz (idempotent)
  v_r := t2_korzinka_tozala_v1(30, 5, v_komp);
  select count(*) into v_n from t2_kontragent where id = v_yangi and holat = 'bekor';
  if v_n <> 1 then raise exception 'takror chaqirishda yangi yozuv yo''qoldi'; end if;
  raise notice 'OK korzinka 30 kun: actor=% komp=%', v_actor, v_komp;
end $$;

rollback;
