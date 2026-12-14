-- ROLLBACK: 20270212004930 (token onlayn to'lov). Faqat provayder tranzaksiyalari bo'sh bo'lsa xavfsiz: bajarilgan kredit daftarda QOLADI (daftar o'zgarmas).
begin;
do $$ begin
  if to_regclass('public.t2_token_tolov_tranzaksiya') is not null and exists (select 1 from public.t2_token_tolov_tranzaksiya where holat = 'bajarildi') then
    raise exception 'ROLLBACK_TOXTATILDI: bajarilgan onlayn to''lovlar bor (daftar kreditlari qoladi) — avval egasi bilan kelishing';
  end if;
end $$;
drop function if exists public.t2_token_click_yakunla_v1(text, bigint, bigint, bigint, integer);
drop function if exists public.t2_token_click_tayyorla_v1(text, text, bigint, bigint);
drop function if exists public.t2_token_payme_royxat_v1(bigint, bigint);
drop function if exists public.t2_token_payme_holat_v1(text);
drop function if exists public.t2_token_payme_bekor_v1(text, integer);
drop function if exists public.t2_token_payme_bajar_v1(text);
drop function if exists public.t2_token_payme_yarat_v1(text, bigint, bigint, bigint);
drop function if exists public.t2_token_payme_tekshir_v1(bigint, bigint);
drop function if exists public.t2_token_tolov_paket_narx_v1(bigint, text, numeric, numeric);
drop function if exists public.t2_token_tolov_paket_holat_v1();
drop function if exists public.t2_token_tolov_holat_v1(bigint, bigint);
drop function if exists public.t2_token_tolov_onlayn_yarat_v1(bigint, bigint, text, text, uuid);
drop function if exists public._t2_token_tolov_kredit_v1(bigint, text, text, uuid);
drop function if exists public._t2_tolov_sorov_eskirt_v1(bigint);
drop function if exists public._t2_tolov_sorov_holat_yoz_v1(bigint, text, text, text);
drop function if exists public._t2_token_tolov_sorov_kod_v1(bigint, text, bigint);
do $$ begin
  if to_regclass('public.t2_token_tolov_tranzaksiya') is not null then
    execute 'drop function if exists public._t2_token_tolov_tr_json_v1(public.t2_token_tolov_tranzaksiya)';
  end if;
end $$;
drop table if exists public.t2_token_tolov_tranzaksiya;
drop function if exists public._t2_token_tolov_tr_trg();
drop function if exists public._t2_token_tolov_tiyin_v1(numeric);
drop function if exists public._t2_token_tolov_ms();
alter table public.t2_token_paket drop column if exists narx_belgilandi;
alter table public.t2_token_paket drop column if exists placeholder;
commit;
