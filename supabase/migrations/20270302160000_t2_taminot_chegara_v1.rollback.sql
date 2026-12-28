-- Rollback: 20270302160000_t2_taminot_chegara_v1. Kiritilgan chegaralar o'chadi (ogohlantirishlar o'chadi); boshqa sozlamalar o'zgarmaydi.
begin;

do $mig$
declare
  v_def text;
  v_eski constant text := $a$p_kalit not in ('hujjat.imzo_tomonlari', 'hujjat.dizayn', 'f2.tasdiq_rejimi')$a$;
  v_yangi constant text := $a$p_kalit not in ('hujjat.imzo_tomonlari', 'hujjat.dizayn', 'f2.tasdiq_rejimi', 'taminot.narx_chegara')$a$;
begin
  v_def := pg_get_functiondef('public.t2_kompaniya_sozlama_saqla_v1(bigint,bigint,text,jsonb,uuid)'::regprocedure);
  if position('taminot.narx_chegara' in v_def) > 0 then
    if position(v_yangi in v_def) = 0 then raise exception 'R6_P1_ANCHOR: rollback uchun funksiya tanasi kutilganidek emas'; end if;
    execute replace(v_def, v_yangi, v_eski);
  end if;
end
$mig$;

delete from public.t2_kompaniya_sozlama where kalit = 'taminot.narx_chegara';
alter table public.t2_kompaniya_sozlama drop constraint if exists t2_kompaniya_sozlama_kalit_check;
alter table public.t2_kompaniya_sozlama add constraint t2_kompaniya_sozlama_kalit_check
  check (kalit in ('hujjat.imzo_tomonlari', 'hujjat.dizayn'));

commit;
