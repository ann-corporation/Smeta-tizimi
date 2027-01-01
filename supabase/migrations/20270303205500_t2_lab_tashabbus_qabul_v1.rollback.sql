-- 20270303205500_t2_lab_tashabbus_qabul_v1 - rollback: uchta tana aynan eski holiga qaytadi. Qatorlar o'zgarmaydi (uzilgan protokollar qayta ulanmaydi).
begin;
drop trigger if exists t2_lab_tashabbus_qaror on public.t2_tomon_taqdim;
drop function if exists public._t2_lab_tashabbus_qaror_v1();
do $do$
declare r record; d text;
begin
  for r in select * from (values
    ('public._t2_lab_aosr_holat(bigint)', $s$ and public._t2_lab_aosr_majburiy_v1(s.murojaat_id, s.natija) is not null$s$, ''),
    ('public._t2_lab_aosr_holat(bigint)', $s$ and not public._t2_lab_protokol_rad_v1(r.taqdim_id)$s$, ''),
    ('public.t2_lab_sorov_natija_v1(bigint,bigint,bigint,integer,jsonb,bigint[])', $s$ and (v_natija = 'mos' or public._t2_lab_aosr_majburiy_v1(s.murojaat_id, v_natija) is not null)$s$, ''),
    ('public.t2_lab_sorov_natija_v1(bigint,bigint,bigint,integer,jsonb,bigint[])', $s$public._t2_lab_aosr_majburiy_v1(s.murojaat_id, v_natija))$s$, 's.aosr_id)'),
    ('public.t2_lab_sorov_natija_v1(bigint,bigint,bigint,integer,jsonb,bigint[])', $s$  perform public._t2_lab_protokol_ozgardi_v1(s.murojaat_id, p_actor_id);
$s$, ''),
    ('public._t2_lab_aosr_ula(bigint,bigint)', $s$ or exists (select 1 from public.t2_lab_sinov_sorov s where s.mirror_protokol_id = p.id and public._t2_lab_protokol_rad_v1(s.taqdim_id))$s$, '')
  ) t(fn, yangi, eski) loop
    if to_regprocedure(r.fn) is null then continue; end if;
    d := pg_get_functiondef(r.fn::regprocedure);
    if position(r.yangi in d) > 0 then execute replace(d, r.yangi, r.eski); end if;
  end loop;
end $do$;
drop function if exists public._t2_lab_aosr_majburiy_v1(bigint, text);
drop function if exists public._t2_lab_protokol_rad_v1(bigint);
drop function if exists public._t2_lab_protokol_ozgardi_v1(bigint, bigint);
drop function if exists public._t2_tomon_taqdim_eskirdi_v1(bigint, bigint, bigint, text);
drop function if exists public._t2_tomon_murojaat_akt_v1(bigint, bigint, bigint);
alter table public.t2_lab_sinov_sorov drop column if exists qabul_natija;
notify pgrst, 'reload schema';
commit;
