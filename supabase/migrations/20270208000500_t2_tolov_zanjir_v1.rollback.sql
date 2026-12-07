-- Rollback: 20270208000500_t2_tolov_zanjir_v1 (kafolat_oy umumiy - qoldiriladi). Ustunlarda ma'lumot bo'lsa TO'XTAYDI (yozuv yo'qolmasin).
begin;

do $$ begin
  if exists (select 1 from public.t2_tolov where akt_id is not null or sub_akt_id is not null) then
    raise exception 'ROLLBACK_TOXTADI: t2_tolov.akt_id/sub_akt_id to''ldirilgan - avval egasi bilan kelishing';
  end if;
  if exists (select 1 from public.t2_shartnoma where retention_foiz is not null or retention_baza is not null or avans_zachet_foiz is not null) then
    raise exception 'ROLLBACK_TOXTADI: t2_shartnoma.retention_* to''ldirilgan - avval egasi bilan kelishing';
  end if;
  if exists (select 1 from public.t2_shartnoma where yakuniy_qabul_sana is not null)
     or exists (select 1 from public.t2_obyekt where yakuniy_qabul_sana is not null) then
    raise exception 'ROLLBACK_TOXTADI: yakuniy_qabul_sana to''ldirilgan (Nazorat #904) - avval egasi bilan kelishing';
  end if;
end $$;

drop function if exists public.t2_tolov_zanjir_v1(bigint, bigint, bigint, bigint);
drop function if exists public.t2_avans_zachet_v1(bigint, bigint, bigint);
drop function if exists public.t2_retention_holat_v1(bigint, bigint, bigint);
drop function if exists public._t2_akt_hisob_v1(bigint, jsonb, jsonb, jsonb);
drop function if exists public._t2_tolov_zanjir_aktlar_v1(bigint, jsonb, bigint);
drop function if exists public._t2_tolov_zanjir_sub_aktlar_v1(bigint, bigint, bigint, bigint);
drop function if exists public._t2_tolov_zanjir_svod_v1(bigint, bigint, bigint, bigint);

drop trigger if exists trg_t2_tolov_akt_bog on public.t2_tolov;
drop function if exists public._t2_tolov_akt_bog_trg();
drop index if exists public.t2_tolov_akt_idx;
drop index if exists public.t2_tolov_sub_akt_idx;
alter table public.t2_tolov drop constraint if exists t2_tolov_akt_bitta_chk;
alter table public.t2_tolov drop column if exists akt_id;
alter table public.t2_tolov drop column if exists sub_akt_id;

alter table public.t2_shartnoma drop constraint if exists t2_shartnoma_retention_foiz_chk;
alter table public.t2_shartnoma drop constraint if exists t2_shartnoma_retention_baza_chk;
alter table public.t2_shartnoma drop constraint if exists t2_shartnoma_avans_zachet_foiz_chk;
alter table public.t2_shartnoma drop column if exists retention_foiz;
alter table public.t2_shartnoma drop column if exists retention_baza;
alter table public.t2_shartnoma drop column if exists avans_zachet_foiz;
alter table public.t2_shartnoma drop column if exists yakuniy_qabul_sana;
alter table public.t2_obyekt drop column if exists yakuniy_qabul_sana;
-- kafolat_oy (va uning cheklovi) QOLDIRILADI: Q2-c (buyurtmachi) ham shu ustunni ishlatadi; bo'sh nullable ustun zararsiz.

commit;
