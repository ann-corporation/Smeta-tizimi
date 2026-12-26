-- 20270228110000 ni qaytarish. DIQQAT: login-siz haydovchi kartochkalari va yukdagi mijoz ism/telefoni o'chadi.
set local lock_timeout = '5s';

drop function if exists public.t2_yb_haydovchi_karta_qosh_v1(bigint, uuid, jsonb);
drop function if exists public.t2_yb_haydovchi_bogla_v1(bigint, uuid, jsonb);
drop function if exists public.t2_yb_oz_reys_saqla_v1(bigint, uuid, jsonb);
drop function if exists public.t2_yb_oz_park_v1(bigint, jsonb);
drop function if exists public._t2_yb_oz_firma(bigint, jsonb);
drop trigger if exists t2_yb_oz_elon on public.t2_yb_yuk;
drop function if exists public._t2_yb_oz_elon_trg();

alter table public.t2_yb_yuk drop column if exists oz_mashina_id, drop column if exists oz_haydovchi_id,
  drop column if exists mijoz_ism, drop column if exists mijoz_telefon;

delete from public.t2_yb_haydovchi where foydalanuvchi_id is null;
alter table public.t2_yb_haydovchi drop constraint if exists t2_yb_haydovchi_kim_chk;
alter table public.t2_yb_haydovchi drop column if exists ism, drop column if exists telefon;
alter table public.t2_yb_haydovchi alter column foydalanuvchi_id set not null;
