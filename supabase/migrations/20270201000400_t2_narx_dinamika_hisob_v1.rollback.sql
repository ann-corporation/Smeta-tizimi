-- Rollback: NARX-DINAMIKA-F4. Kesh hosila ma'lumot (manba emas) — yo'qolsa qayta hisoblanadi. F1 (t2_narx_kuzatuv) ga TEGILMAYDI.
begin;
drop trigger if exists t2_narx_kesh_t2_narx_kuzatuv_ins on public.t2_narx_kuzatuv;
drop trigger if exists t2_narx_kesh_t2_narx_kuzatuv_upd on public.t2_narx_kuzatuv;
do $rb$
declare t text; op text;
begin
  foreach t in array array['t2_qator','t2_akt','t2_akt_qator','t2_svod_yaxlit','t2_nakrutka_podval','t2_nakrutka_koef','t2_shartnoma_bog'] loop
    foreach op in array array['ins','upd','del'] loop
      execute format('drop trigger if exists %1$s on public.%2$I', 't2_narx_kesh_' || t || '_' || op, t);
      execute format('drop function if exists public._%1$s()', 't2_narx_kesh_' || t || '_' || op);
    end loop;
  end loop;
end $rb$;
drop function if exists public._t2_narx_kesh_kuzatuv_ins();
drop function if exists public._t2_narx_kesh_kuzatuv_upd();
drop function if exists public.t2_narx_dinamika_v1(bigint, bigint, bigint, date, text, integer);
drop function if exists public.t2_narx_dinamika_yangila_v1(bigint, bigint, bigint, date, boolean, date);
drop function if exists public.t2_obyekt_narx_kesh_yangila_v1(integer, text, date);
drop function if exists public._t2_narx_kesh_yoz_v1(bigint, date, date, integer);
drop function if exists public._t2_narx_dinamika_hisobla_v1(bigint, date, date, integer);
drop function if exists public._t2_narx_agg_kat_v1(jsonb, text, text);
drop function if exists public._t2_narx_kesh_belgila_v1(bigint[], text);
drop table if exists public.t2_obyekt_narx_kesh;
drop table if exists public.t2_obyekt_narx_iflos;
commit;
