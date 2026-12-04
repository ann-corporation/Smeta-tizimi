begin;
do $$ declare r jsonb; begin
  if (select count(*) from public.t2_token_narx_tolovchi where formula_turi is not null and holat = 'tasdiqlanmagan' and baza = 0 and stavka = 0) < 2 then
    raise exception 'ACCEPT: formula seed 0/tasdiqlanmagan emas'; end if;
  if exists (select 1 from public.t2_token_narx_tolovchi where toifa = 'bepul' and formula_turi is not null) then raise exception 'ACCEPT: bepul formulali'; end if;
  r := public.t2_token_narx_hisob_v1('f2_hujjat', 'hujjat_yasovchi', null);
  if (r->>'ok')::boolean is not true or (r->>'nomalum_x')::boolean is not true or (r->>'tasdiqlangan')::boolean then raise exception 'ACCEPT: noma''lum X: %', r; end if;
  if has_function_privilege('authenticated', 'public.t2_token_narx_hisob_v1(text,text,numeric)', 'execute') then raise exception 'ACCEPT: hisob yopiq bo''lishi kerak'; end if;
end $$;
rollback;
