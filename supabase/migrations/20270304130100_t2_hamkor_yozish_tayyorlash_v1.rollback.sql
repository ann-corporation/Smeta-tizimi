-- ROLLBACK 20270304130100_t2_hamkor_yozish_tayyorlash_v1: yamoqlar teskari almashtiriladi, yordamchilar o'chiriladi. Ma'lumotga tegmaydi.
begin;
set local lock_timeout = '3s';

do $mig$
declare x record; d text; n integer;
begin
  for x in select * from (values
    (1, 'public.t2_zakazchik_tolov_yoz_v1(bigint,bigint,bigint,bigint,numeric,date,text,text,uuid)', $q$  v_g := public._t2_tomon_kunlik_chek_v1(v_a.id, p_kompaniya_id, 'tolov');
  if v_g is not null then return v_g; end if;
  insert into public.t2_tomon_tolov ($q$, $q$  insert into public.t2_tomon_tolov ($q$),
    (2, 'public.t2_tomon_murojaat_yarat_v1(bigint,bigint,bigint,text,text,text,text,date,bigint,text,uuid)', $q$  if public._t2_tomon_kunlik_chek_v1(a.id, p_kompaniya_id, 'murojaat') is not null then return public._t2_tomon_kunlik_chek_v1(a.id, p_kompaniya_id, 'murojaat'); end if;
  insert into public.t2_tomon_murojaat (aloqa_id, turi,$q$, $q$  insert into public.t2_tomon_murojaat (aloqa_id, turi,$q$),
    (3, 'public.t2_tomon_tolov_qaror_v1(bigint,bigint,bigint,text,text)', $q$  if p_qaror = 'tasdiq' then
    v_g := public._t2_tomon_oz_tolov_rad_v1(p_actor_id, p_kompaniya_id, t.tolovchi_kompaniya_id);
    if v_g is not null then return v_g; end if;
$q$, $q$  if p_qaror = 'tasdiq' then
$q$),
    (4, 'public.t2_obyekt_imzochi_saqla_v1(bigint,bigint,bigint,text,text,bigint,text,text,text,uuid)', $q$v_amal, p_kompaniya_id)
      || case when v_q.id is null then '' else format('; avval: %s, %s, %s (%s, kompaniya %s)', coalesce(v_q.tashkilot, '-'), coalesce(v_q.lavozim, '-'), coalesce(v_q.fio, '-'), v_q.manba, coalesce(v_q.tomon_kompaniya_id, v_q.kiritgan_kompaniya_id)) end,
    'actor:' || p_actor_id, null);$q$, $q$v_amal, p_kompaniya_id), 'actor:' || p_actor_id, null);$q$),
    (5, 'public._t2_imzochi_yozish_sabab(bigint,boolean,text,text,public.t2_obyekt_imzochi)', $q$p_qator.tomon_kompaniya_id is distinct from p_kompaniya_id and not public._t2_imzochi_egasiz_v1(p_qator) then return 'NOT_YOUR_SIDE'; end if;$q$, $q$p_qator.tomon_kompaniya_id is distinct from p_kompaniya_id then return 'NOT_YOUR_SIDE'; end if;$q$),
    (6, 'public._t2_imzochi_yozish_sabab(bigint,boolean,text,text,public.t2_obyekt_imzochi)', $q$p_qator.tomon_kompaniya_id is distinct from p_kompaniya_id and not public._t2_imzochi_egasiz_v1(p_qator) then return 'ROL_BAND'; end if;$q$, $q$p_qator.tomon_kompaniya_id is distinct from p_kompaniya_id then return 'ROL_BAND'; end if;$q$),
    (7, 'public._t2_imzochi_yozish_sabab(bigint,boolean,text,text,public.t2_obyekt_imzochi)', $q$ STABLE$q$, $q$ IMMUTABLE$q$),
    (8, 'public._t2_imzochi_kontekst(bigint,bigint)', $q$       and public._t2_tomon_aloqa_obyekt_v1(a.id, p_kompaniya_id, p_obyekt_id)
       and public._t2_imzochi_rol_norm(case when a.taklif_kompaniya_id = p_kompaniya_id then a.taklif_rol else a.qabul_rol end) is not null$q$, $q$       and public._t2_imzochi_rol_norm(case when a.taklif_kompaniya_id = p_kompaniya_id then a.taklif_rol else a.qabul_rol end) is not null$q$)
  ) as v(tartib, imzo, eski, yangi) order by tartib loop
    d := pg_get_functiondef(x.imzo::regprocedure);
    continue when position(x.yangi in d) > 0 and position(x.eski in d) = 0;
    n := (length(d) - length(replace(d, x.eski, ''))) / length(x.eski);
    if n <> 1 then raise exception 'HAMKOR-TAYYOR rollback: % drift - kutilgan satr 1 marta, topildi % (%)', x.imzo, n, x.tartib; end if;
    execute replace(d, x.eski, x.yangi);
  end loop;
end $mig$;

drop function if exists public._t2_tomon_kunlik_chek_v1(bigint,bigint,text);
drop function if exists public._t2_tomon_oz_tolov_rad_v1(bigint,bigint,bigint);
drop function if exists public._t2_imzochi_egasiz_v1(public.t2_obyekt_imzochi);

commit;
