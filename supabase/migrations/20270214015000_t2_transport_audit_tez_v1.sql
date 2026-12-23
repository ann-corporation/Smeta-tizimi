-- 20270214015000 - transport auditi tezligi (transport_tekshir 57014). Natija O'ZGARMAYDI: korrelyatsiyalangan subso'rovlar o'rniga ulanish. Pul formulasi yo'q (faqat o'qish).
begin;
do $patch$
declare d text; a1 text; b1 text; a2 text; b2 text;
begin
  d := replace(pg_get_functiondef('public._t2_qator_transport_xato_v1(bigint)'::regprocedure), chr(13), '');
  a1 := $a1$  mt as (
    select m.*, coalesce((select jsonb_agg(t.id order by t.id) from tr t where t.m_id = m.id), '[]'::jsonb) as tr_idlar,
           (select count(*) from tr t where t.m_id = m.id) as tr_soni
      from m
  ),$a1$;
  b1 := $b1$  tg as (select t.m_id, jsonb_agg(t.id order by t.id) as tr_idlar, count(*) as tr_soni from tr t group by t.m_id),
  mt as (
    select m.*, coalesce(tg.tr_idlar, '[]'::jsonb) as tr_idlar, coalesce(tg.tr_soni, 0) as tr_soni
      from m left join tg on tg.m_id = m.id
  ),
  -- TEZLIK: _t2_transport_nom_mos_v1 (material, ish) har juftga emas - ikkala tomonning 3 harfli kaliti bir marta hisoblanib, tenglik bo'yicha ulanadi.
  hxk as (
    select distinct hx.id, left(x.v, 3) as k
      from hx cross join lateral unnest(public._t2_transport_nom_soz_v1(hx.nom)) x(v)
     where x.v !~ '^(перевоз|автовоз|автоперевоз|perevoz|avtovoz|транспорт|самосвал|автомоб|расстоян|груз)'
  ),
  mk as materialized (
    select mt.id, left((public._t2_transport_nom_soz_v1(mt.nom))[1], 3) as k
      from mt where mt.usul = 'foiz' and not mt.o_z_tashish and exists (select 1 from hxk)
  ),
  juft as (
    select mk.id, min(hxk.id) as ish_id from mk join hxk on hxk.k = mk.k and hxk.id <> mk.id group by mk.id
  ),$b1$;
  a2 := $a2$           'material ' || mt.id || ' podval transport-% bazasida, lekin perevozka/avtovozka qatori ' || (select min(hx.id) from hx where hx.id <> mt.id and public._t2_transport_nom_mos_v1(mt.nom, hx.nom))
             || ' uni qoplashi mumkin - ikki marta transport xavfi (transport_belgila usul=ish, ish_qator_id)' as xabar
      from mt
     where mt.usul = 'foiz' and not mt.o_z_tashish
       and exists (select 1 from hx where hx.id <> mt.id and public._t2_transport_nom_mos_v1(mt.nom, hx.nom))$a2$;
  b2 := $b2$           'material ' || mt.id || ' podval transport-% bazasida, lekin perevozka/avtovozka qatori ' || juft.ish_id
             || ' uni qoplashi mumkin - ikki marta transport xavfi (transport_belgila usul=ish, ish_qator_id)' as xabar
      from mt join juft on juft.id = mt.id$b2$;
  if position(b1 in d) > 0 then return; end if;  -- allaqachon qo'llangan
  if position(a1 in d) = 0 or position(a2 in d) = 0 then raise exception 'TRANSPORT_AUDIT_TEZ: funksiya tanasi kutilganidan farq qiladi'; end if;
  execute replace(replace(d, a1, b1), a2, b2);
end $patch$;
commit;
