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
  -- 4) CASCADE bola: 31 kunlik arxivdagi shartnoma + t2_shartnoma_tomon -> ikkalasi ham SAQLANISHI shart
  declare
    v_sh bigint; v_kg bigint; v_t1 bigint; v_t2 bigint;
  begin
    insert into t2_shartnoma (kompaniya_id, raqam, nom) values (v_komp, 'KORZINKA-SINOV', 'KORZINKA-SINOV-SHARTNOMA') returning id into v_sh;
    insert into t2_shartnoma_tomon (kompaniya_id, shartnoma_id, rol, nom) values (v_komp, v_sh, 'Sinov', 'KORZINKA-SINOV-TOMON') returning id into v_t1;
    v_r := t2_arxivla_v1(v_actor, 'shartnoma', v_sh);
    if not (v_r->>'ok')::boolean then raise exception 'shartnoma arxivlanmadi: %', v_r; end if;
    update t2_arxiv_yozuv set vaqt = now() - interval '31 days' where tur = 'shartnoma' and rid = v_sh;

    -- 5) SET NULL bola: 31 kunlik arxivdagi kontragent + unga ishora qiluvchi t2_shartnoma_tomon.kontragent_id
    insert into t2_kontragent (kompaniya_id, nom) values (v_komp, 'KORZINKA-SINOV-BOGLIQ') returning id into v_kg;
    insert into t2_shartnoma_tomon (kompaniya_id, shartnoma_id, rol, nom, kontragent_id) values (v_komp, v_sh, 'Sinov2', 'KORZINKA-SINOV-TOMON2', v_kg) returning id into v_t2;
    v_r := t2_arxivla_v1(v_actor, 'kontragent', v_kg);
    if not (v_r->>'ok')::boolean then raise exception 'kontragent arxivlanmadi: %', v_r; end if;
    update t2_arxiv_yozuv set vaqt = now() - interval '31 days' where tur = 'kontragent' and rid = v_kg;

    v_r := t2_korzinka_tozala_v1(30, 50, v_komp);
    if (select count(*) from t2_shartnoma where id = v_sh) <> 1 then raise exception 'CASCADE bolali shartnoma o''chib ketdi: %', v_r; end if;
    if (select count(*) from t2_shartnoma_tomon where id = v_t1) <> 1 then raise exception 'shartnoma bola qatori o''chdi: %', v_r; end if;
    if (select count(*) from t2_kontragent where id = v_kg and holat = 'bekor') <> 1 then raise exception 'SET NULL bolali kontragent o''chib ketdi: %', v_r; end if;
    if (select kontragent_id from t2_shartnoma_tomon where id = v_t2) is distinct from v_kg then raise exception 'tomon.kontragent_id nullanib ketdi'; end if;
    if (select count(*) from t2_arxiv_yozuv where tur in ('shartnoma','kontragent') and rid in (v_sh, v_kg) and tozalash_urinish is not null) <> 2 then
      raise exception 'tozalash_urinish belgilanmadi'; end if;
    -- takror chaqirish 7 kun ichida ularga tegmaydi (navbat to'smaydi)
    v_r := t2_korzinka_tozala_v1(30, 50, v_komp);
    if (select count(*) from t2_shartnoma where id = v_sh) <> 1 then raise exception 'takrorda shartnoma yo''qoldi'; end if;
  end;
  raise notice 'OK korzinka 30 kun: actor=% komp=%', v_actor, v_komp;
end $$;

rollback;
