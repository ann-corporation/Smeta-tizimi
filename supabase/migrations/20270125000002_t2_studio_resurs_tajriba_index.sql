-- pg-delta: transaction=false
-- Apply standalone after 20270125000001. Verify pg_index.indisvalid before enabling the caller.
create index concurrently if not exists t2_studio_resurs_tajriba_kod_idx
  on public.t2_qator (public.t2_studio_resurs_kalit_v1(kod))
  where tur = 'bl' and versiya_holat = 'faol';
