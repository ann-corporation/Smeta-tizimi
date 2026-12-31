-- 20270303205200 qaytarish: funksiyalar va KHY yamog'i olib tashlanadi, katalog yozuvi o'chiriladi (faol=false). Ustunlar qoladi: qachon, kimga va nima yuborilgani yo'qolmasin.
begin;
set local lock_timeout = '3s';
do $p$
declare d text := regexp_replace(pg_get_functiondef('public.t2_maydon_ol_v1(bigint,bigint,text,jsonb)'::regprocedure), '/\*KHY\*/.*?/\*/KHY\*/', '', 'g');
begin
  if position('KHY' in d) > 0 then raise exception 'rollback: KHY yamog''i qoldi'; end if;
  execute d;
end $p$;
drop function if exists public.t2_tomon_kunlik_hisobot_v1(bigint, bigint, text);
drop function if exists public.t2_maydon_hisobot_yubor_v1(bigint, bigint, uuid, bigint);
drop function if exists public._t2_maydon_hisobot_oluvchilar_v1(bigint, bigint);
drop function if exists public._t2_maydon_hisobot_tashqi_v1(bigint);
drop function if exists public._t2_maydon_tashqi_odam_v1(bigint, bigint);
update public.t2_tomon_resurs set faol = false where kalit = 'kunlik_hisobot';
commit;
