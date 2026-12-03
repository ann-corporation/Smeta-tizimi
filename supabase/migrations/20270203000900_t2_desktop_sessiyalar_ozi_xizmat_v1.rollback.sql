-- Rollback of 20270203000900_t2_desktop_sessiyalar_ozi_xizmat_v1. Refuses while self-service audit rows exist (audit history is not deleted).
do $$ begin
  if exists(select 1 from public.t2_desktop_audit where amal in ('sessiya_bekor','sessiya_boshqalar_bekor')) then
    raise exception 'DESKTOP_SESSIYALAR_ROLLBACK_NONEMPTY';
  end if;
end $$;
drop function if exists public.t2_desktop_sessiya_boshqalar_bekor_v1(bigint,uuid,uuid);
drop function if exists public.t2_desktop_sessiya_bekor_v1(bigint,uuid,uuid,uuid);
drop function if exists public.t2_desktop_sessiyalar_v1(bigint,uuid);
drop function if exists public.t2_desktop_qurilma_yarat_v3(bigint,uuid,text,bigint,uuid,text,text,text,text);
alter table public.t2_desktop_audit drop constraint if exists t2_desktop_audit_amal_check;
alter table public.t2_desktop_audit add constraint t2_desktop_audit_amal_check check (amal in ('bekor','foydalanuvchi_bekor','muddat','siyosat','siyosat_rad'));
alter table public.t2_desktop_qurilma drop constraint if exists t2_desktop_qurilma_platforma_chk;
alter table public.t2_desktop_qurilma drop column if exists platforma;
