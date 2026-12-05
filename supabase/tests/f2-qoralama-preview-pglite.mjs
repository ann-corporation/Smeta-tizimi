/** Lokal PGlite: saqlanmagan F-2 qoralama preview == saqlangandan keyingi jami (bitta yadro). Tarmoq/prodga ulanmaydi.
 *  1) ESKI yadro (wrapper'dan oldingi matn) bilan fixture akt jami; 2) yangi migratsiya; 3) eski natija o'zgarmagan;
 *  4) preview(saqlanmagan qatorlar) == saqlangan aktning paketi (ustamasiz/ustamali/QQS/ustama kaskadi/narxsiz). */
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../../',import.meta.url));
const runtime=process.env.PGLITE_DIR;
if(!runtime)throw new Error('PGLITE_DIR local runtime path required');
const {PGlite}=await import(pathToFileURL(join(resolve(runtime),'dist/index.js')).href);
const mig=(n)=>readFile(join(root,'supabase/migrations',n),'utf8');
const lines=(s,a,b)=>s.split('\n').slice(a-1,b).join('\n');
const between=(s,from,to)=>{const i=s.indexOf(from);assert(i>=0,from);const j=s.indexOf(to,i);assert(j>i,to);return s.slice(i,j);};
const db=new PGlite();
await db.exec('create role service_role; create role anon; create role authenticated;');
await db.exec(`create table t2_obyekt(id bigint primary key,kompaniya_id bigint);
create table t2_qator(id bigint primary key,obyekt_id bigint,ota_id bigint,tur text,kat text,nom text,birlik text,transport_usul text,versiya_holat text default 'faol',change_type text,qoshimcha boolean default false,zamena boolean default false,summa numeric,hajm numeric);
create table t2_svod_yaxlit(id bigint primary key,obyekt_id bigint,qator_id bigint,turi text,kontragent_nom text,svod_summa numeric,qqs_stavka numeric,faol boolean default true);
create table t2_akt(id bigint primary key,obyekt_id bigint,kompaniya_id bigint,tur text,holat text,oy date);
create table t2_akt_qator(id bigserial primary key,akt_id bigint,qator_id bigint,hajm numeric,narx numeric,summa numeric generated always as (hajm*narx) stored,certified_quantity numeric,certified_unit_price numeric,certified_amount numeric,raw_snapshot jsonb);
create table t2_akt_podval(akt_id bigint,blok text default '',nk jsonb);
create table t2_qator_holat(qator_id bigint,obyekt_id bigint,fakt_summa numeric,fakt_hajm numeric,f2_hajm numeric,smeta_hajm numeric,smeta_narx numeric);
create function t2_qator_asl_v1(a text,b boolean,c boolean) returns boolean language sql immutable as 'select a is null and not coalesce(b,false) and not coalesce(c,false)';
create function _t2_smeta_qatlam_qator_v1(bigint[]) returns table(qator_id bigint,joriy_summa numeric,joriy_hajm numeric) language sql stable as 'select null::bigint,null::numeric,null::numeric where false';
create function t2_actor_kompaniya_azo_tekshir(bigint,bigint) returns void language sql as 'select';
create function t2_require_permission_v2(bigint,bigint,text) returns void language sql as 'select';`);
const hy=await mig('20261116000000_t2_hisob_yadro_sql_moslash_v1.sql');
await db.exec(lines(hy,35,177));
const nk=await mig('20261014090000_t2_nakrutka_v1.sql');
await db.exec(between(nk,'create or replace function public.t2_nakrutka_default_v1()','$$;')+'$$;');
await db.exec(`create function _t2_obyekt_nk_v1(p bigint) returns jsonb language sql stable as $$ select jsonb_build_object('nk', t2_nakrutka_default_v1(),'nk_manba','sukut','podval_id',null,'shartnoma_id',null) $$;`);
const t=await mig('20270120200000_t2_transport_turi_v1.sql');
await db.exec(between(t,'CREATE OR REPLACE FUNCTION public._t2_summa_paket_hisob_v1','$function$;')+'$function$;');
const rp=await mig('20261114600000_t2_rahbar_panel_v1.sql');
await db.exec(between(rp,'create or replace function public._t2_summa_paket_jam_v1','revoke all'));
// ESKI yadro: 7 arg agg + 5 arg paket (+ 5 arg agg wrapper)
await db.exec(await mig('20270123000101_t2_summa_transport_yagona.sql'));
const ap=await mig('20261121000000_t2_akt_podval_v1.sql');
await db.exec(between(ap,'create or replace function public._t2_summa_paket_v1(','revoke all on function public._t2_summa_paket_v1'));
// fixture: obyekt 1 (komp 7); smeta qatorlari (barglar) turli kat
await db.exec(`insert into t2_obyekt values(1,7);
insert into t2_qator(id,obyekt_id,ota_id,tur,kat,nom,birlik) values
(10,1,null,'rz',null,'Bo''lim',null),(11,1,10,'bl',null,'Ish A','m3'),
(12,1,11,'rs','ЧЕЛ','Mehnat','ЧЕЛ-ч'),(13,1,11,'mat','МАТ','Beton','m3'),(14,1,11,'rs','МАШ','Texnika','МАШ-ч'),
(15,1,11,'mat','М/К','Armatura','t'),(16,1,11,'ob','ОБ','Uskuna','dona'),(17,1,11,'mat','КАБ','Kabel','m'),(18,1,11,'mat',null,'Kat noma''lum','dona');
insert into t2_akt values(500,1,7,'f2','qoralama','2026-12-01');`);
const qs=[ // saqlash payloadi shaklida (f2Yuk)
 {qator_id:11,certified_quantity:10,price_intentionally_absent:true,raw_snapshot:{source:'t'}},
 {qator_id:12,certified_quantity:8.5,certified_unit_price:12000.5,certified_amount:102004.25},
 {qator_id:13,certified_quantity:3.333,certified_unit_price:750000,certified_amount:2499750},
 {qator_id:14,certified_quantity:2,certified_unit_price:185000.25,certified_amount:370000.5},
 {qator_id:15,certified_quantity:0.4,certified_unit_price:9100000,certified_amount:3640000},
 {qator_id:16,certified_quantity:1,certified_unit_price:55000000,certified_amount:55000000},
 {qator_id:17,certified_quantity:120,certified_unit_price:4500,certified_amount:540000},
 {qator_id:18,certified_quantity:5,price_intentionally_absent:true,raw_snapshot:{narxsizSabab:'avto_qoralama'}}];
const saqla=async(aktId,rows)=>{await db.query('delete from t2_akt_qator where akt_id=$1',[aktId]);
 for(const r of rows){const nx=r.price_intentionally_absent===true;
  await db.query('insert into t2_akt_qator(akt_id,qator_id,hajm,narx,certified_quantity,certified_unit_price,certified_amount,raw_snapshot) values($1,$2,$3,$4,$5,$6,$7,$8)',
   [aktId,r.qator_id,r.certified_quantity,nx?null:r.certified_unit_price,r.certified_quantity,nx?null:r.certified_unit_price,nx?null:r.certified_amount,JSON.stringify(r.raw_snapshot??{})]);}};
const paket=async(aktId)=>(await db.query(`select paket from _t2_summa_paket_v1(array[1::bigint],'aktlar',array[$1::bigint])`,[aktId])).rows[0].paket;
await saqla(500,qs);
const eski=await paket(500);
assert.ok(eski.ustamali>eski.ustamasiz,'ustamali > ustamasiz');
assert.equal(eski.narxsiz_soni,1,'narxsiz qator NULL, 0 emas');
// Prodda paket (siz qismi) 20261221620000 dan beri _t2_summa_paket_tashqari_v1 ni qo'shadi: fixture'da bo'sh jsonb (hisob o'zgarmaydi), migratsiya uni saqlashi kerak.
await db.exec(`create function _t2_summa_paket_tashqari_v1(a jsonb, nk jsonb) returns jsonb language sql stable as $$ select '{}'::jsonb $$`);
// YANGI migratsiya
await db.exec(await mig('20270203000300_t2_f2_qoralama_preview_v1.sql'));
const yangi=await paket(500);
assert.deepEqual(yangi,eski,'eski yadro natijasi o\'zgarmadi (saqlangan akt, wrapper)');
const prev=async(aktId,rows)=>(await db.query('select t2_f2_qoralama_preview_v1(1,$1,5,$2::jsonb) r',[aktId,JSON.stringify(rows)])).rows[0].r;
// (a) YANGI qoralama (akt yo'q): preview == shu qatorlar bilan saqlangandan keyingi akt jami
const pYangi=await prev(null,qs);
assert.equal(pYangi.ok,true);assert.equal(pYangi.saqlanmagan,true);
await db.exec(`insert into t2_akt values(501,1,7,'f2','qoralama','2026-12-01')`);
await saqla(501,qs);
const {olchov:_o,...pk501}=await paket(501);const {olchov:_p,...pkY}=pYangi.paket;assert.deepEqual(pkY,pk501,'yangi qoralama preview == saqlangan');
// (b) MAVJUD qoralamani tahrirlash: hajm o'zgartirildi (saqlanmagan) -> preview; so'ng saqlash -> bir xil
const tahrir=qs.map(r=>r.qator_id===13?{...r,certified_quantity:7,certified_amount:5250000}:r.qator_id===18?{...r,price_intentionally_absent:true}:r);
const before=await paket(500);
const pEdit=await prev(500,tahrir);
assert.equal(pEdit.ok,true);
assert.deepEqual(await paket(500),before,'preview bazani O\'ZGARTIRMADI');
assert.notDeepEqual(pEdit.paket.ustamasiz,before.ustamasiz);
await saqla(500,tahrir);
assert.deepEqual(pEdit.paket,await paket(500),'tahrir preview == saqlangan');
// ustamasiz / ustamali / QQS alohida, kaskad satrlari bor
for(const k of ['ustamasiz','ustamali','qqs','qqs_bilan','ustama','narxsiz_soni'])assert.ok(k in pEdit.paket,k);
assert.equal(pEdit.paket.narxsiz_soni,1);
// narxsiz qator summasi NULL (0 emas)
assert.equal(pEdit.qatorlar.find(x=>x.qator_id===18).summa,null);
assert.equal(pEdit.qatorlar.find(x=>x.qator_id===13).summa,5250000);
// xatolar
assert.equal((await prev(null,[{qator_id:999,certified_quantity:1}])).code,'QATOR_YOQ');
assert.equal((await prev(null,[{qator_id:13,certified_quantity:1},{qator_id:13,certified_quantity:2}])).code,'QATOR_TAKROR');
assert.equal((await prev(null,[{qator_id:13}])).code,'QATOR_MIQDOR_YOQ');
await db.exec(`insert into t2_akt values(502,1,7,'f2','tasdiqlangan','2026-11-01')`);
assert.equal((await prev(502,qs)).code,'AKT_QORALAMA_EMAS');
assert.equal((await prev(null,[])).paket.qator_soni??0,0);
console.log(JSON.stringify({status:'PASS',scope:'disposable actual SQL; preview==saved (new+edit), old wrapper unchanged, NULL narxsiz, read-only'}));
await db.close();
