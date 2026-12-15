-- ACCEPTANCE: 20270212004990_t2_sub_kun_texnika_ijara_v1. BEGIN..ROLLBACK, sintetik ma'lumot (hech narsa qolmaydi). Oddiy SQL + DO bloklar.
-- Talab: 20261216300000 (subpudratchi), 20270208000600 (sub_kunlik), t2_tr_mashina (transport) qo'llangan.
begin;
set local statement_timeout = '120s';

do $acc$
declare
  x bigint; y bigint; e bigint; ux bigint; uy bigint; uy2 bigint; ur bigint; up bigint; ue bigint; uo bigint; ox bigint; rz bigint; b1 bigint; b2 bigint;
  al bigint; al2 bigint; t1 bigint; t2 bigint; ak bigint; l1 bigint; ij bigint; ij2 bigint; ik bigint; mid bigint; r jsonb; v_oy date; v_kun date; v_kun2 date;
  o1 uuid := gen_random_uuid(); o2 uuid := gen_random_uuid(); o3 uuid := gen_random_uuid(); op uuid := gen_random_uuid();
begin
  update t2_tomon_resurs set faol = true where kalit in ('sub_ish', 'sub_akt', 'tolov_holati');
  insert into t2_kompaniya (nom, kod, inn, faol) values ('ACC_TX_GC', 'ACC-XGC', '920000391', true) returning id into x;
  insert into t2_kompaniya (nom, kod, inn, faol) values ('ACC_TX_SUB', 'ACC-XSB', '920000392', true) returning id into y;
  insert into t2_kompaniya (nom, kod, inn, faol) values ('ACC_TX_EGASI', 'ACC-XEG', '920000393', true) returning id into e;
  insert into t2_foydalanuvchi (login, ism, holat) values ('acctx_gc', 'GC', 'faol') returning id into ux;
  insert into t2_foydalanuvchi (login, ism, holat) values ('acctx_sb', 'SUB', 'faol') returning id into uy;
  insert into t2_foydalanuvchi (login, ism, holat) values ('acctx_sb2', 'SUB2', 'faol') returning id into uy2;
  insert into t2_foydalanuvchi (login, ism, holat) values ('acctx_pr', 'PRORAB', 'faol') returning id into up;
  insert into t2_foydalanuvchi (login, ism, holat) values ('acctx_eg', 'EGASI', 'faol') returning id into ue;
  insert into t2_foydalanuvchi (login, ism, holat) values ('acctx_op', 'OPERATOR', 'faol') returning id into uo;
  insert into t2_foydalanuvchi (login, ism, holat) values ('acctx_rb', 'RENTER BOSS', 'faol') returning id into ur;
  insert into t2_azolik (foydalanuvchi_id, kompaniya_id, rol, holat)
    values (ux, x, 'pto', 'faol'), (ur, x, 'boss', 'faol'), (up, x, 'prorab', 'faol'), (uy, y, 'usta', 'faol'), (uy2, y, 'usta', 'faol'),
           (ue, e, 'boss', 'faol'), (uo, e, 'haydovchi', 'faol');
  insert into t2_obyekt (nom, kompaniya_id) values ('ACC-TX-obyekt', x) returning id into ox;
  insert into t2_qator (obyekt_id, kompaniya_id, tur, nom, tartib) values (ox, x, 'rz', 'ACC-TX bo''lim', 1) returning id into rz;
  insert into t2_qator (obyekt_id, kompaniya_id, ota_id, tur, kod, nom, birlik, hajm, narx, summa, tartib)
    values (ox, x, rz, 'bl', 'ACCX-1', 'ACCX ish bir', 'm2', 100, 1234.56, 123456, 2) returning id into b1;
  insert into t2_qator (obyekt_id, kompaniya_id, ota_id, tur, kod, nom, birlik, hajm, narx, summa, tartib)
    values (ox, x, rz, 'bl', 'ACCX-2', 'ACCX ish ikki', 'm2', 100, 1234.56, 123456, 3) returning id into b2;
  insert into t2_tomon_aloqa (taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, turi, holat, taklif_actor_id)
    values (x, y, 'pudratchi', 'subpudratchi', 'subpudrat', 'faol', ux) returning id into al;
  insert into t2_tomon_aloqa (taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, turi, holat, taklif_actor_id)
    values (x, e, 'pudratchi', 'texnika_ijarachi', 'texnika', 'faol', ux) returning id into al2;
  v_oy := date_trunc('month', current_date)::date;
  v_kun := v_oy;
  v_kun2 := v_oy + 1;
  if v_kun2 > current_date + 1 then v_kun2 := v_kun; end if;

  -- ===== A. SUBPUDRATCHI =====
  r := t2_sub_topshir_v1(ux, x, al, ox, jsonb_build_array(jsonb_build_object('qator_id', b1, 'hajm', 10, 'narx', 800), jsonb_build_object('qator_id', b2, 'hajm', 5)));
  if not (r->>'ok')::boolean then raise exception 'ACC_FAIL A1: %', r; end if;
  select id into t1 from t2_sub_topshiriq where qator_id = b1 and holat = 'faol';
  select id into t2 from t2_sub_topshiriq where qator_id = b2 and holat = 'faol';

  r := t2_sub_kun_hisobot_v1(uy, y, t1, v_kun, 4, 'birinchi', null, o1);
  if not (r->>'ok')::boolean or not (r->>'yangi_akt')::boolean then raise exception 'ACC_FAIL A2a: %', r; end if;
  ak := (r->>'sub_akt_id')::bigint; l1 := (r->>'qator_id')::bigint;
  r := t2_sub_kun_hisobot_v1(uy, y, t1, v_kun, 4, 'birinchi', null, o1);
  if not coalesce((r->>'qayta')::boolean, false) then raise exception 'ACC_FAIL A2b (idempotent): %', r; end if;
  r := t2_sub_kun_hisobot_v1(uy, y, t1, v_kun2, 3, null, null, o2);
  if not (r->>'ok')::boolean then raise exception 'ACC_FAIL A2c: %', r; end if;
  if (select count(*) from t2_sub_akt where sub_kompaniya_id = y) <> 1 then raise exception 'ACC_FAIL A2d: bitta oy akti'; end if;
  -- chegara: 4 + 3 + 9 > 10 -> rad va HECH NARSA qolmaydi
  r := t2_sub_kun_hisobot_v1(uy, y, t2, v_kun, 9, null, null, o3);
  if (r->>'ok')::boolean or r->>'code' <> 'QATOR_NOTOGRI' then raise exception 'ACC_FAIL A2e: %', r; end if;
  if exists (select 1 from t2_sub_akt_qator where sub_akt_id = ak and topshiriq_id = t2) then raise exception 'ACC_FAIL A2f: rad etilgan qator qolgan'; end if;

  -- navbat: 2 yozuv kutilmoqda
  r := t2_sub_kun_navbat_v1(ux, x, ak);
  if not (r->>'ok')::boolean or (r #>> '{qatorlar,0,kunlar,0,qaror}') <> 'kutilmoqda' then raise exception 'ACC_FAIL A3a: %', r; end if;
  r := t2_sub_kun_navbat_v1(ux, x, null);
  if (r #>> '{aktlar,0,kutilmoqda}')::int <> 2 then raise exception 'ACC_FAIL A3b: %', r; end if;

  -- yuborishdan oldin qabul kerak: trigger to'sadi
  begin
    update t2_sub_akt set holat = 'yuborilgan' where id = ak;
    raise exception 'ACC_FAIL A4a: trigger to''smadi';
  exception when sqlstate '23514' then null; end;

  -- qaror: yozuvchi o'zi ham (MAKER_CHECKER emas - boshqa kompaniya, lekin sub PTO emas -> rol xatosi), PTO qabul/rad
  begin
    perform t2_sub_kun_qaror_v1(uy, y, l1, o1, 'qabul', null);
    raise exception 'ACC_FAIL A5a: sub o''ziga qaror berdi';
  exception when sqlstate '42501' then null; end;
  r := t2_sub_kun_qaror_v1(ux, x, l1, o1, 'qabul', null);
  if not (r->>'ok')::boolean then raise exception 'ACC_FAIL A5b: %', r; end if;
  r := t2_sub_kun_qaror_v1(ux, x, l1, o2, 'rad', null);
  if (r->>'ok')::boolean or r->>'code' <> 'SABAB_KERAK' then raise exception 'ACC_FAIL A5c: %', r; end if;
  r := t2_sub_kun_qaror_v1(ux, x, l1, o2, 'rad', 'hajm noto''g''ri');
  if not (r->>'ok')::boolean then raise exception 'ACC_FAIL A5d: %', r; end if;
  r := t2_sub_kun_qaror_v1(ux, x, l1, o1, 'qabul', null);
  if not coalesce((r->>'qayta')::boolean, false) then raise exception 'ACC_FAIL A5e: %', r; end if;

  -- qabulli kunlikdan: hajm = faqat qabul qilingan (4); rad etilgan 3 hisobga olinmaydi
  r := t2_sub_akt_qabulli_kunlikdan_v1(uy, y, ak);
  if not (r->>'ok')::boolean then raise exception 'ACC_FAIL A6a: %', r; end if;
  if (select hajm from t2_sub_akt_qator where id = l1) <> 4 then raise exception 'ACC_FAIL A6b: hajm 4 emas'; end if;

  -- xulosa: summa = 4 x 800 = 3200 (QQS siz); smeta narxi (1234.56) chiqmaydi
  r := t2_sub_oy_xulosa_v1(ux, x, v_oy, null);
  if (r #>> '{aktlar,0,summa_qqs_siz}')::numeric <> 3200 or (r #>> '{aktlar,0,qabul}')::int <> 1 or (r #>> '{aktlar,0,rad}')::int <> 1
     or position('1234.56' in r::text) > 0 then raise exception 'ACC_FAIL A7: %', r; end if;
  r := t2_sub_oy_xulosa_v1(uy, y, v_oy, null);
  if jsonb_array_length(r->'aktlar') <> 1 then raise exception 'ACC_FAIL A7b: %', r; end if;

  -- trigger endi o'tkazadi (akt summasi / fakt arifmetikasi o'zgarmagan: faqat holat)
  update t2_sub_akt set holat = 'yuborilgan' where id = ak;
  r := t2_sub_kun_qaror_v1(ux, x, l1, o1, 'rad', 'qayta');
  if (r->>'ok')::boolean or r->>'code' <> 'HOLAT' then raise exception 'ACC_FAIL A8: yuborilgan aktga qaror: %', r; end if;

  -- ===== B. TEXNIKA IJARASI =====
  insert into t2_tr_mashina (kompaniya_id, nomi, davlat_raqami, turi) values (e, 'ACC ekskavator', '01A123AA', 'ekskavator') returning id into mid;
  -- aloqa yo'q kompaniya egasi sifatida rad
  r := t2_texnika_ijara_yarat_v1(ux, x, ox, y, al, null, 'Begona', null, 'soat', 100, null, null, v_oy, null, gen_random_uuid());
  if (r->>'ok')::boolean or r->>'code' <> 'ALOQA_YOQ' then raise exception 'ACC_FAIL B1a: %', r; end if;
  begin
    perform t2_texnika_ijara_yarat_v1(uo, e, ox, e, null, null, 'x', null, 'soat', 1, null, null, v_oy, null, gen_random_uuid());
    raise exception 'ACC_FAIL B1b: operator buyurtma yaratdi';
  exception when sqlstate '42501' then null; end;
  r := t2_texnika_ijara_yarat_v1(ux, x, ox, e, al2, mid, null, null, 'smena', 1000.50, 8, 12, v_oy, null, op);
  if not (r->>'ok')::boolean then raise exception 'ACC_FAIL B2a: %', r; end if;
  ij := (r->>'id')::bigint;
  r := t2_texnika_ijara_yarat_v1(ux, x, ox, e, al2, mid, null, null, 'smena', 1000.50, 8, 12, v_oy, null, op);
  if not coalesce((r->>'qayta')::boolean, false) then raise exception 'ACC_FAIL B2b: %', r; end if;
  if (select mashina_nom from t2_texnika_ijara where id = ij) <> 'ACC ekskavator' then raise exception 'ACC_FAIL B2c: mashina nomi parkdan'; end if;
  r := t2_texnika_ijara_yarat_v1(ux, x, ox, e, al2, null, 'Boshqa', null, 'soat', 90.333, null, null, v_oy, null, gen_random_uuid());
  ij2 := (r->>'id')::bigint;

  -- kunlik soat: egasi operatori yozadi; ikki kun (5 va 7 soat) -> jami 12 soat = 1.5 smena
  r := t2_texnika_kun_yoz_v1(uo, e, ij, v_kun, 5, 'ertalab', gen_random_uuid());
  if not (r->>'ok')::boolean then raise exception 'ACC_FAIL B3a: %', r; end if;
  r := t2_texnika_kun_yoz_v1(uo, e, ij, v_kun2, 7, null, gen_random_uuid());
  if not (r->>'ok')::boolean then raise exception 'ACC_FAIL B3b: %', r; end if;
  r := t2_texnika_kun_yoz_v1(uo, e, ij, v_kun2, 25, null, gen_random_uuid());
  if (r->>'ok')::boolean or r->>'code' <> 'SOAT' then raise exception 'ACC_FAIL B3c: %', r; end if;
  -- imzosiz kunlar bilan akt tuzib bo'lmaydi
  r := t2_texnika_akt_yoz_v1(ue, e, ij, v_oy);
  if (r->>'ok')::boolean or r->>'code' <> 'IMZOSIZ_KUNLAR' then raise exception 'ACC_FAIL B4a: %', r; end if;
  -- imzo faqat prorab/boshqaruv va ijarachi tomonda
  begin
    perform t2_texnika_kun_imzo_v1(uo, e, ij, null);
    raise exception 'ACC_FAIL B4b: operator imzoladi';
  exception when sqlstate '42501' then null; end;
  r := t2_texnika_kun_imzo_v1(up, x, ij, array[v_kun]);
  if not (r->>'ok')::boolean or (r->>'imzolandi')::int <> 1 then raise exception 'ACC_FAIL B4c: %', r; end if;
  r := t2_texnika_kun_yoz_v1(uo, e, ij, v_kun, 6, null, gen_random_uuid());
  if (r->>'ok')::boolean or r->>'code' <> 'IMZOLANGAN' then raise exception 'ACC_FAIL B4d: %', r; end if;
  if v_kun2 <> v_kun then
    -- maker-checker: ijarachi prorabi o'zi yozgan kunni o'zi imzolay olmaydi
    perform t2_texnika_kun_yoz_v1(up, x, ij, v_kun2, 7, null, gen_random_uuid());
    r := t2_texnika_kun_imzo_v1(up, x, ij, null);
    if (r->>'ok')::boolean or r->>'code' <> 'MAKER_CHECKER' then raise exception 'ACC_FAIL B4e: %', r; end if;
    r := t2_texnika_kun_imzo_v1(ur, x, ij, null);
    if not (r->>'ok')::boolean then raise exception 'ACC_FAIL B4f: %', r; end if;
  end if;

  -- akt: soat 12 / smena 8 = 1.5 smena x 1000.50 = 1500.75 (yagona yaxlitlash)
  if v_kun2 <> v_kun then
    r := t2_texnika_akt_yoz_v1(ue, e, ij, v_oy);
    if not (r->>'ok')::boolean or (r->>'summa_qqs_siz')::numeric <> 1500.75 or (r->>'soat_jami')::numeric <> 12 then raise exception 'ACC_FAIL B5a: %', r; end if;
    ik := (r->>'id')::bigint;
    -- soat tarifi uchun yaxlitlash: 90.333 x 3 = 270.999 -> 271.00
    perform t2_texnika_kun_yoz_v1(uo, e, ij2, v_kun, 3, null, gen_random_uuid());
    perform t2_texnika_kun_imzo_v1(up, x, ij2, null);
    r := t2_texnika_akt_yoz_v1(ue, e, ij2, v_oy);
    if (r->>'summa_qqs_siz')::numeric <> 271.00 then raise exception 'ACC_FAIL B5b: %', r; end if;
    -- yuborish (egasi) va qaror (ijarachi): yuboruvchi o'zi qaror bera olmaydi
    r := t2_texnika_akt_amal_v1(ue, e, ik, 'yubor', null);
    if not (r->>'ok')::boolean then raise exception 'ACC_FAIL B6a: % ik=% ij=%', r, ik, ij; end if;
    r := t2_texnika_akt_amal_v1(ue, e, ik, 'qabul', null);
    if (r->>'ok')::boolean then raise exception 'ACC_FAIL B6b: egasi qaror berdi'; end if;
    r := t2_texnika_kun_yoz_v1(uo, e, ij, v_kun2, 1, null, gen_random_uuid());
    if (r->>'ok')::boolean or r->>'code' <> 'AKT_QULF' then raise exception 'ACC_FAIL B6c: %', r; end if;
    r := t2_texnika_akt_amal_v1(ux, x, ik, 'tuzatish', null);
    if (r->>'ok')::boolean or r->>'code' <> 'IZOH_KERAK' then raise exception 'ACC_FAIL B6d: %', r; end if;
    r := t2_texnika_akt_amal_v1(ux, x, ik, 'qabul', null);
    if not (r->>'ok')::boolean or r->>'holat' <> 'qabul' then raise exception 'ACC_FAIL B6e: %', r; end if;
    r := t2_texnika_akt_amal_v1(ux, x, ik, 'qabul', null);
    if not coalesce((r->>'qayta')::boolean, false) then raise exception 'ACC_FAIL B6f: %', r; end if;
    -- ko'rinish: egasi ham, ijarachi ham ko'radi; begona kompaniya ko'rmaydi
    r := t2_texnika_ijara_royxat_v1(ue, e, ij);
    if not (r->>'ok')::boolean or jsonb_array_length(r->'aktlar') <> 1 or jsonb_array_length(r->'kunlar') <> 2 then raise exception 'ACC_FAIL B7a: %', r; end if;
    r := t2_texnika_ijara_royxat_v1(uy, y, ij);
    if (r->>'ok')::boolean then raise exception 'ACC_FAIL B7b: begona kompaniya ko''rdi'; end if;
  end if;
  r := t2_texnika_ijara_royxat_v1(ux, x, null);
  if jsonb_array_length(r->'ijaralar') <> 2 then raise exception 'ACC_FAIL B7c: %', r; end if;
end
$acc$;

rollback;
