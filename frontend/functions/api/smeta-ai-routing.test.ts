import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const m=vi.hoisted(()=>({auth:vi.fn(),ai:vi.fn(),Xato:class extends Error{}}));
vi.mock('../_shared/auth',()=>({tekshir:m.auth}));
vi.mock('../_shared/ai-hisobli',()=>({aiHisobli:m.ai,AiByudjetXatosi:m.Xato}));
import { onRequestPost, narxSorovlariniTayyorla, ishonchliChaqir, TANLOV_FIKR } from './smeta-ai';
import type { NarxSorovi } from '../../src/lib/smeta-ai/protokol';
type Result = { tanlovlar: Array<{id:string;tanlov:string|null}>; routing:{local:number;utility:number;primary:number;escalated:number} };
const body = async (r: Response) => await r.json() as Result;
const row=(id='r1'):NarxSorovi=>({id,nom:'Бетон B15',birlik:'м3',kat:'МАТ',nomzodlar:[{id:'n1',nom:'Бетон B15',birlik:'м3',narx:0,manba:'Katalog 2026'}]});
const run=(rows:unknown,kid=17,extra:Record<string,unknown>={},env:Record<string,string>={})=>onRequestPost({request:new Request('https://test/api/smeta-ai',{method:'POST',body:JSON.stringify({amal:'narx_tanla',kompaniya_id:kid,sorovlar:rows,...extra})}),env:{SESSIYA_KALIT:'test',...env}} as never);
const answer=(id:string,confidence='yuqori')=>({provider:'openrouter',model:'test-model',text:JSON.stringify({tanlovlar:[{id,tanlov:'n1',ishonch:confidence,sabab:'x'}]})});
beforeEach(()=>{m.auth.mockResolvedValue({foydalanuvchi_id:7,kompaniyalar:[{kompaniya_id:17}]});m.ai.mockReset();});
afterEach(()=>vi.unstubAllGlobals());
describe('Price route integration',()=>{
 it('exact reference requires no model, even zero; browser cannot force model',async()=>{
  const r=await run([row()],17,{model:'attacker/expensive',workload:'primary'});const j=await r.json();
  expect(j).toMatchObject({ok:true,model:'local',routing:{local:1,utility:0,primary:0},tanlovlar:[{id:'r1',tanlov:'n1'}]});expect(m.ai).not.toHaveBeenCalled();
 });
 it('different grade goes directly to primary, not cheap then expert',async()=>{
  const q=row();q.nomzodlar[0].nom='Бетон B25';m.ai.mockResolvedValue(answer('r1'));
  await run([q]);expect(m.ai).toHaveBeenCalledTimes(1);expect(m.ai.mock.calls[0][5].workload).toBe('primary');
 });
 it('helper medium confidence escalates only that subset and preserves input order',async()=>{
  const local=row('local'),help=row('helper');help.nomzodlar.push({...help.nomzodlar[0],id:'n2'});
  m.ai.mockResolvedValueOnce(answer('helper','orta')).mockResolvedValueOnce(answer('helper'));
  const j=await body(await run([help,local]));expect(m.ai.mock.calls.map(x=>x[5].workload)).toEqual(['utility','primary']);
  expect(m.ai.mock.calls[1][5].text).not.toContain('"local"');
  expect(j.tanlovlar.map((x:{id:string})=>x.id)).toEqual(['helper','local']);expect(j.routing).toMatchObject({local:1,utility:1,primary:1,escalated:1});
 });
 it('helper high confidence on all-exact references avoids primary call',async()=>{
  const q=row();q.nomzodlar.push({...q.nomzodlar[0],id:'n2'});m.ai.mockResolvedValue(answer('r1'));
  const j=await body(await run([q]));expect(m.ai).toHaveBeenCalledTimes(1);expect(j.routing.primary).toBe(0);
 });
 it('missing/forged candidate is not silently accepted, even high confidence',async()=>{
  const q=row();q.nomzodlar.push({...q.nomzodlar[0],id:'n2'});
  m.ai.mockResolvedValueOnce({...answer('r1'),text:'{"tanlovlar":[{"id":"r1","tanlov":"forged","ishonch":"yuqori"}]}'}).mockResolvedValueOnce(answer('r1'));
  const j=await body(await run([q]));expect(j.routing.escalated).toBe(1);expect(j.tanlovlar[0].tanlov).toBe('n1');
 });
 it('helper may propose search terms when the catalogue is empty, not a price',async()=>{
  const q=row();q.nomzodlar=[];m.ai.mockResolvedValue({...answer('r1'),text:'{"tanlovlar":[{"id":"r1","tanlov":null,"qidiruv":["Бетон B15"]}]}'});
  const j=await body(await run([q]));expect(j.routing.primary).toBe(0);expect(j.tanlovlar[0].tanlov).toBeNull();
 });
 it('company isolation is checked before local bypass too',async()=>{expect((await run([row()],99)).status).toBe(403);expect(m.ai).not.toHaveBeenCalled();});
 it('kill switch restores expert-only path',async()=>{m.ai.mockResolvedValue(answer('r1'));const j=await body(await run([row()],17,{}, {SMETA_AI_UTILITY_ENABLED:'0'}));expect(j.routing.local).toBe(0);expect(m.ai.mock.calls[0][5].workload).toBe('primary');});
 it('duplicate source and candidate IDs are rejected before a model call',async()=>{
  expect((await run([null])).status).toBe(400);
  expect((await run([row(),row()])).status).toBe(400);const q=row();q.nomzodlar.push({...q.nomzodlar[0]});expect((await run([q])).status).toBe(400);expect(m.ai).not.toHaveBeenCalled();
 });
 it.each([null,'',false])('unknown price %s is not a free zero-priced match',async price=>{
  const q=row();(q.nomzodlar[0] as unknown as {narx:unknown}).narx=price;m.ai.mockResolvedValue({...answer('r1'),text:'{"tanlovlar":[{"id":"r1","tanlov":null,"qidiruv":["Бетон"]}]}'});
  const j=await body(await run([q]));expect(j.routing.local).toBe(0);expect(j.tanlovlar[0].tanlov).toBeNull();
 });
 it.each(['truncated','malformed','unavailable'])('one failed helper (%s) goes directly to expert, no helper repair loop',async kind=>{
  const q=row();q.nomzodlar.push({...q.nomzodlar[0],id:'n2'});
  if(kind==='unavailable')m.ai.mockRejectedValueOnce(new Error('provider unavailable'));
  else m.ai.mockResolvedValueOnce({...answer('r1'),...(kind==='truncated'?{finishReason:'length'}:{text:'not-json'})});
  m.ai.mockResolvedValueOnce(answer('r1'));
  const j=await body(await run([q]));expect(m.ai.mock.calls.map(x=>x[5].workload)).toEqual(['utility','primary']);expect(j.routing.escalated).toBe(1);
 });
 it('oversized source cannot become an apparently exact local match after clipping',async()=>{
  const q=row();q.nom='A'.repeat(300);q.nomzodlar[0].nom=q.nom+' B25';m.ai.mockResolvedValue(answer('r1'));
  const j=await body(await run([q]));expect(j.routing.local).toBe(0);expect(j.routing.primary).toBe(1);
 });
 it('more than 15 candidates do not become a falsely unique local source after slicing',()=>{
  const q=row();q.nomzodlar=Array.from({length:16},(_,i)=>({...q.nomzodlar[0],id:'n'+i}));expect(narxSorovlariniTayyorla([q])?.[0].sourceComplete).toBe(false);
 });
 it('helper budget denial stops before expert, no escape through escalation',async()=>{
  const q=row();q.nomzodlar.push({...q.nomzodlar[0],id:'n2'});m.ai.mockRejectedValueOnce(new m.Xato('wallet denied'));
  expect((await run([q])).status).not.toBe(200);expect(m.ai).toHaveBeenCalledTimes(1);
 });
 it('40 exact references cost zero model calls, responses remain one-to-one',async()=>{
  const rows=Array.from({length:40},(_,i)=>row('r'+i));const j=await body(await run(rows));expect(j.routing.local).toBe(40);expect(j.tanlovlar).toHaveLength(40);expect(m.ai).not.toHaveBeenCalled();
 });
});

describe('tanlash chaqiruvlarida fikrlash cheklovi (OpenRouter 2026-10-19: chiqishning ~80% reasoning edi)',()=>{
 it('tanlash so‘rovi past reasoning bilan modelga yetib boradi',async()=>{
  const sent:unknown[]=[];
  await ishonchliChaqir(async req=>{sent.push(req);return {provider:'openrouter',model:'x',text:'{"tanlovlar":[]}'} as never;},
   {text:'x',tier:'fast',temperature:0,reasoning:TANLOV_FIKR,maxOutputTokens:3000},['tanlovlar']);
  expect(TANLOV_FIKR).toEqual({effort:'low'});expect(sent[0]).toMatchObject({reasoning:{effort:'low'}});
 });
});

it('uses no provider or history lookups for an exact Studio work, but rejects ambiguous and scaled-unit shortcuts', async () => {
  const work = { id: 'w1', tavsif: 'Устройство бетонной подготовки', birlik: 'm3', material: null,
    nomzodlar: [{ id: 'n1', kod: 'E06-01-001-1', nom: 'УСТРОЙСТВО БЕТОННОЙ ПОДГОТОВКИ', birlik: 'м³' }] };
  const fetchMock = vi.fn(async () => Response.json({ ok: true }));
  vi.stubGlobal('fetch', fetchMock);
  const exact = await run([work], 17, { amal: 'tanla' }, { SUPABASE_URL: 'https://test.supabase.co' });
  expect(await exact.json()).toMatchObject({ model: 'local', tanlovlar: [{ id: 'w1', ishId: 'n1' }] });
  expect(m.ai).not.toHaveBeenCalled();
  expect(fetchMock).not.toHaveBeenCalled();
  m.ai.mockResolvedValue({ model: 'test-model', text: '{"tanlovlar":[{"id":"w1","ishId":null}]}' });
  const ambiguous = { ...work, id: 'w2', nomzodlar: [...work.nomzodlar, { ...work.nomzodlar[0], id: 'n2' }] };
  const scaled = { ...work, id: 'w3', nomzodlar: [{ ...work.nomzodlar[0], birlik: '100 м³' }] };
  const mixed = await run([ambiguous, work, scaled], 17, { amal: 'tanla' }, { SUPABASE_URL: 'https://test.supabase.co' });
  expect(await mixed.json()).toMatchObject({ tanlovlar: [{ id: 'w2', ishId: null }, { id: 'w1', ishId: 'n1' }, { id: 'w3', ishId: null }] });
  expect(m.ai).toHaveBeenCalledTimes(1);
  expect(m.ai.mock.calls[0][5].text).not.toContain('"w1"');
  expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/t2_studio_ish_amaliyot_qidir_v1'), expect.anything());
  expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining('/t2_ish_tajriba_qidir_v1'), expect.anything());
  expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining('/t2_norma_tajriba_v1'), expect.anything());
});

it('returns the exact match while recording only aggregate learning counters in the background', async () => {
  const tasks: Promise<unknown>[] = [];
  let release!: (r: Response) => void;
  const db = vi.fn((_url: string, _init?: RequestInit) => new Promise<Response>(resolve => { release = resolve; }));
  vi.stubGlobal('fetch', db);
  const response = await onRequestPost({
    request: new Request('https://test/api/smeta-ai', { method: 'POST', body: JSON.stringify({
      amal: 'tanla', kompaniya_id: 17, sorovlar: [{ id: 'private-work', tavsif: 'Устройство бетонной подготовки',
        birlik: 'm3', nomzodlar: [{ id: 'test-catalogue', kod: 'E06-01-001-1', nom: 'Устройство бетонной подготовки', birlik: 'м³' }] }],
    }) }),
    env: { SESSIYA_KALIT: 'test', SUPABASE_URL: 'https://test.supabase.co' },
    waitUntil: (p: Promise<unknown>) => tasks.push(p),
  } as never);
  expect(await response.json()).toMatchObject({ ok: true, model: 'local' });
  expect(tasks).toHaveLength(1);
  const [url, init] = db.mock.calls[0];
  expect(url).toContain('/t2_osuvchi_yoz_v1');
  expect(JSON.parse(String(init?.body))).toMatchObject({ p_kompaniya_id: 17, p_actor_id: 7, p_amal: 'friksiya_yubor',
    p_yuk: { qatorlar: [{ h: 'boshlandi', n: 1, o: 0 }, { h: 'tugadi', n: 1, o: 0 }] } });
  // p_operation_id — tasodifiy UUID (hex); unda «e06» tasodifan uchrashi mumkin. Maxfiylik tekshiruvi qolgan butun tanaga.
  const { p_operation_id: _op, ...yozuv } = JSON.parse(String(init?.body));
  expect(typeof _op).toBe('string');
  expect(JSON.stringify(yozuv)).not.toMatch(/private-work|test-catalogue|E06|бетон/i);
  release(Response.json({ ok: true }));
  await Promise.all(tasks);
});

it('reads selected norm usage without AI, preserves null shared counts, and rejects another company', async () => {
  const amaliyot = { kompaniya_ishlari: 3, tizim_ishlari: null, resurslar: [{ kod: 'R-01', kompaniya: 2, tizim: null }] };
  const db = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ ok: true, normalar: { 'E6-1-1-1': amaliyot } }));
  vi.stubGlobal('fetch', db);
  const env = { SUPABASE_URL: 'https://test.supabase.co' };
  const request = { amal: 'resurs_amaliyoti', kod: 'Е06-01-001-1' };

  expect((await run([], 99, request, env)).status).toBe(403);
  expect(db).not.toHaveBeenCalled();

  const response = await run([], 17, request, env);
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(await response.json()).toEqual({ ok: true, amaliyot });
  expect(db).toHaveBeenCalledTimes(1);
  expect(db.mock.calls[0][0]).toContain('/t2_studio_resurs_tajriba_v1');
  expect(JSON.parse(String(db.mock.calls[0][1].body))).toEqual({ p_actor_id: 7, p_kompaniya_id: 17, p_kodlar: ['E6-1-1-1'] });
  expect(m.ai).not.toHaveBeenCalled();
});

it.each(['suhbat', 'sahifa_suhbat'])('bounds optional context before %s without losing the provider answer', async amal => {
  const db = vi.fn((_url: string, init?: RequestInit) => new Promise<Response>((_, reject) => {
    const signal = init?.signal;
    if (!signal) return reject(new Error('missing deadline'));
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  }));
  vi.stubGlobal('fetch', db);
  m.ai.mockResolvedValue({ model: 'test-model', text: '{"javob":"Qaysi ish?","savollar":[],"ishlar":[],"oqish":[],"amallar":[]}' });

  const r = await run([], 17, { amal, sahifa: 'fakt', xabarlar: [{ rol: 'user', matn: 'Beton tayyorlov' }] },
    { SUPABASE_URL: 'https://test.supabase.co' });

  expect(await r.json()).toMatchObject({ ok: true, tushunildi: true, javob: 'Qaysi ish?' });
  expect(m.ai).toHaveBeenCalledTimes(1);
  const requests = db.mock.calls;
  expect(requests.map(([url]) => url.split('/').at(-1))).toEqual(
    amal === 'suhbat' ? ['t2_smeta_xotira_v1'] : ['t2_smeta_xotira_v1', 't2_men_v1']);
  expect(requests[0][1]?.signal?.aborted).toBe(true);
  expect(requests.every(([, init]) => init?.signal === requests[0][1]?.signal)).toBe(true);
});
