-- Rollback 20270303210500: yangi o'qish funksiyasi o'chadi, t2_boss_decision_v1 avvalgi matniga qaytadi; ma'lumot o'zgarmaydi.
drop function if exists public.t2_akt_imzosiz_v1(bigint, bigint);
do $rb$
declare
  d text := pg_get_functiondef('public.t2_boss_decision_v1(bigint,bigint)'::regprocedure); p text[];
begin
  foreach p slice 1 in array array[
    [$s$'f2',(select jsonb_build_object('jami',null,'soni',count(*),'tasdiqlangan',count(*) filter (where a.holat in ('tasdiqlangan','yakunlangan')),'qoralama',count(*) filter (where a.holat='qoralama'),'oxirgi_oy',to_char(max(a.oy),'YYYY-MM')) from public.t2_akt a where a.kompaniya_id=k.id and a.tur='f2' and a.holat<>'bekor'),$s$,
     $s$'f2',jsonb_build_object('jami',null,'soni',0,'tasdiqlangan',0,'qoralama',0,'oxirgi_oy',null),$s$],
    [$s$'shartnoma',(select jsonb_build_object('soni',count(*),'jami_summa',null,'faol',count(*) filter (where s.holat='faol')) from public.t2_shartnoma s where s.kompaniya_id=k.id and s.holat<>'bekor'),$s$,
     $s$'shartnoma',jsonb_build_object('soni',0,'jami_summa',null,'faol',0),$s$]] loop
    continue when position(p[2] in d) > 0;
    if (length(d) - length(replace(d, p[1], ''))) / length(p[1]) <> 1 then raise exception '20270303210500: t2_boss_decision_v1 langari aynan 1 marta topilmadi'; end if;
    d := replace(d, p[1], p[2]);
  end loop;
  execute d;
end $rb$;
