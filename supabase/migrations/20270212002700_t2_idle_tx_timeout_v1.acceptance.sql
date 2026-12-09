-- Acceptance: ikkala rolda idle_in_transaction_session_timeout = 120s o'rnatilgan.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'postgres' and 'idle_in_transaction_session_timeout=120s' = any(rolconfig)) then
    raise exception 'postgres: idle_in_transaction_session_timeout o''rnatilmagan';
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticator' and 'idle_in_transaction_session_timeout=120s' = any(rolconfig)) then
    raise exception 'authenticator: idle_in_transaction_session_timeout o''rnatilmagan';
  end if;
end $$;
