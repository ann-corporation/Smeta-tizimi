grant insert, update, delete, truncate on public.t2_narx_kuzatuv, public.t2_narx_davr, public.t2_narx_indeks,
  public.t2_shartnoma_narx_shart, public.t2_obyekt_narx_kesh, public.t2_obyekt_narx_iflos, public.t2_narx_signal_sozlama to service_role;
grant execute on function public._t2_narx_dinamika_hisobla_v1(bigint, date, date, integer) to service_role;
grant execute on function public._t2_narx_signal_tekshir_v1(bigint, bigint, date, jsonb) to service_role;
