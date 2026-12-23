-- 20270218100000 rollback: bo'lim paketi funksiyasi olib tashlanadi, «smetadan oshgan» sharti avvalgi holga qaytadi.
begin;
drop function if exists public.t2_obyekt_f2_bolim_paket_v1(bigint, bigint, bigint[]);
do $mig$
declare v text;
begin
  v := pg_get_functiondef('public._t2_summa_agg_v1(bigint[],text,bigint[],date,date,text,text,jsonb)'::regprocedure);
  execute replace(v, ' and coalesce(h.smeta_hajm, 0) >= 0 and h.smeta_narx is not null', ' and h.smeta_narx is not null');
end $mig$;
commit;
