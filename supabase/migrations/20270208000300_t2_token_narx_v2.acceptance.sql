begin;
do $$ begin
  if (select count(*) from public.t2_token_narx_tolovchi) < 24 then raise exception 'ACCEPT: seed yetarli emas'; end if;
  if exists (select 1 from public.t2_token_narx_tolovchi where token <> 0 or holat <> 'tasdiqlanmagan' or yechish_nuqtasi) then raise exception 'ACCEPT: sukut 0/tasdiqlanmagan/yechish=false buzilgan'; end if;
  if has_table_privilege('authenticated', 'public.t2_token_narx_tolovchi', 'select') then raise exception 'ACCEPT: jadval yopiq bo''lishi kerak'; end if;
  if (select count(*) from public.t2_token_narx_tolovchi where amal_kodi = 'tolov_yoz') <> 2 then raise exception 'ACCEPT: ko''p to''lovchi'; end if;
end $$;
rollback;
