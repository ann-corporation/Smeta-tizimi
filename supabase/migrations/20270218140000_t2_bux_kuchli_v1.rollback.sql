-- ROLLBACK: 20270218140000_t2_bux_kuchli_v1.
-- Yozilgan (bekor qilinmagan) ko'chirish hujjati bo'lsa TO'XTAYDI: hujjat o'chsa qoldiq (t2_sklad_qoldiq) izohsiz qoladi. Avval hujjatlarni bekor qiling.
begin;
do $$
begin
  if to_regclass('public.t2_sklad_kochirish') is not null then
    if exists (select 1 from public.t2_sklad_kochirish where holat = 'yozildi') then
      raise exception 'ROLLBACK_TOXTADI: bekor qilinmagan ko''chirish hujjati bor - qoldiq ular bilan ko''chgan';
    end if;
  end if;
end $$;
drop function if exists public.t2_kesh_pul_davr_tekshir_v1(bigint, bigint, date);
drop function if exists public.t2_bux_davr_tekshir_v1(bigint, bigint, date);
drop function if exists public.t2_kesh_pul_uch_foyda_v1(bigint, bigint);
drop function if exists public.t2_pul_uch_foyda_v1(bigint, bigint);
drop function if exists public._t2_bux_kuchli_versiya_v1(bigint);
drop function if exists public._t2_bux_provodkasiz_v1(bigint);
drop function if exists public._t2_sklad_obyekt_zaxira_v1(bigint);
drop function if exists public.t2_sklad_kochirish_royxat_v1(bigint, bigint, integer);
drop function if exists public.t2_sklad_kochirish_bekor_v1(bigint, bigint, bigint, text);
drop function if exists public.t2_sklad_kochirish_yoz_v1(bigint, bigint, bigint, bigint, date, jsonb, text, uuid);
drop function if exists public._t2_sklad_kochirish_ruxsat(bigint, bigint, boolean);
drop table if exists public.t2_sklad_kochirish_harakat;
drop table if exists public.t2_sklad_kochirish;
drop function if exists public._t2_sklad_kochirish_qotir();
delete from public.t2_hisob_kesh where tur in ('pul_uch_foyda', 'pul_davr_tekshir');
commit;
