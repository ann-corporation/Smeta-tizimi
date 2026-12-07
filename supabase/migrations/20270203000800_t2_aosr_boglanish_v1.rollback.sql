-- Rollback 20270203000800: yangi funksiyalar va ustunlar olinadi; qorovul 20261212500000 ta'rifiga qaytadi.
-- DIQQAT: t2_tomon_murojaat.aosr_id to'ldirilgan bo'lsa ustun o'chiriladi (remark yozuvlari qoladi, АОСР bog'i yo'qoladi) - avval arxivlang.
begin;
create or replace function public._t2_aosr_tasdiq_qorovul() returns trigger
language plpgsql as $$
begin
  if new.holat = 'tasdiqlangan' and (tg_op = 'INSERT' or old.holat is distinct from 'tasdiqlangan')
     and coalesce(current_setting('t2.aosr_tasdiq', true), '') <> '1' then
    raise exception 'AOSR_TASDIQ_BOSHQA_TOMON: tasdiqlangan holatni faqat qarshi tomon qarori o''rnatadi (qog''ozda imzolangan bo''lsa - qogoz)'
      using errcode = '42501';
  end if;
  return new;
end $$;
drop function if exists public.t2_nazorat_aosr_stol_v1(bigint, bigint, bigint, text, integer);
drop function if exists public.t2_aosr_remarklar_v1(bigint, bigint, bigint);
drop function if exists public.t2_aosr_qayta_yubor_v1(bigint, bigint, bigint, text, uuid);
drop function if exists public.t2_aosr_remark_yoz_v1(bigint, bigint, bigint, text, text, text, text, date, uuid);
drop function if exists public.t2_aosr_dalil_v1(bigint, bigint, bigint);
drop function if exists public.t2_f2_aosr_qamrov_v1(bigint, bigint, bigint, bigint);
drop function if exists public._t2_aosr_asos_holat_v1(bigint, bigint);
drop index if exists public.t2_tomon_murojaat_aosr_idx;
alter table public.t2_tomon_murojaat drop column if exists taqdim_id, drop column if exists aosr_id;
commit;
