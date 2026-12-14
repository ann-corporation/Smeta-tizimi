drop trigger if exists t2_signal_push_token on public.t2_token_harakat;
drop trigger if exists t2_signal_push_bildirishnoma on public.t2_bildirishnoma;
drop function if exists public.t2_signal_push_token_trg();
drop function if exists public.t2_signal_push_bildirishnoma_trg();
drop function if exists public._t2_signal_push_yubor_v1(bigint[], text, bigint);
drop table if exists public.t2_signal_push_sozlama;