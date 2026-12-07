import { MAX_JARVIS_MCP_TOOLS, SMETA_MCP_READS } from '../../../src/lib/jarvis/mcp-contract';
import { tekshir } from '../auth';
import { JARVIS_BELGI_SARLAVHA, jarvisBelgiYasa, jarvisKalitBormi } from './mcp-belgi';

export type McpService = { fetch(request: Request): Promise<Response> };
export type McpAccessOptions = { companyRead?: boolean };
type Tool = { name: string; description: string; inputSchema: Record<string, unknown> };
type RecordValue = Record<string, unknown>;
type CachedDiscovery = { epoch: number; expiresAt: number; value: { tools: Tool[]; rules: string } };
const record = (v: unknown): v is RecordValue => !!v && typeof v === 'object' && !Array.isArray(v);
const names: readonly string[] = SMETA_MCP_READS;
const maxBytes = 220_000;
const DISCOVERY_TTL_MS = 5 * 60_000;
const MAX_PARAGRAPH_CHARS = 1600;
const forbidden = new Set(['actor', 'actor_id', 'p_actor_id', 'aktor', 'kompaniya_id', 'p_kompaniya_id', 'tasdiq', 'dry_run', 'narx_override']);
const discoveryCache = new WeakMap<McpService, Map<string, CachedDiscovery>>();
let cacheEpoch = 0;

/** Clears cached MCP discoveries (used between isolated unit tests). */
export function clearMcpDiscoveryCache() { cacheEpoch += 1; }

function simplifyProp(raw: unknown): RecordValue {
  if (!record(raw)) return { type: 'string' };
  if (Array.isArray(raw.anyOf)) {
    const nonNull = raw.anyOf.filter(branch => !(record(branch) && branch.type === 'null'));
    if (nonNull.length === 1) return simplifyProp(nonNull[0]);
    if (nonNull.length > 1) return simplifyProp(nonNull[0]);
  }
  const out: RecordValue = {};
  for (const key of ['type', 'enum', 'minimum', 'maximum', 'minLength', 'maxLength', 'pattern', 'format', 'minItems', 'maxItems'] as const) {
    if (raw[key] !== undefined) out[key] = raw[key];
  }
  if (raw.type === 'array' && raw.items !== undefined) out.items = simplifyProp(raw.items);
  if (raw.type === 'object') {
    out.additionalProperties = typeof raw.additionalProperties === 'boolean' ? raw.additionalProperties : false;
    if (record(raw.properties)) {
      out.properties = Object.fromEntries(Object.entries(raw.properties).map(([k, v]) => [k, simplifyProp(v)]));
      if (Array.isArray(raw.required)) out.required = raw.required;
    }
  }
  return Object.keys(out).length ? out : { type: 'string' };
}

function simplifyInputSchema(raw: RecordValue, toolName: string): RecordValue {
  const properties = record(raw.properties)
    ? Object.fromEntries(Object.entries(raw.properties).filter(([key]) => !forbidden.has(key)).map(([key, value]) => [key, simplifyProp(value)]))
    : {};
  const required = Array.isArray(raw.required)
    ? raw.required.filter((key): key is string => typeof key === 'string' && !(toolName === 'f2_jami' && key === 'kompaniya_id'))
    : [];
  if (required.some(key => forbidden.has(key))) throw new Error('MCP_TOOL_SCHEMA');
  return {
    type: 'object',
    additionalProperties: typeof raw.additionalProperties === 'boolean' ? raw.additionalProperties : false,
    required,
    properties,
  };
}

/** Splits oversized multi-line MCP output across line boundaries so toolEvidence paragraphs stay within 1800 chars without truncating values. */
function formatMcpEvidence(text: string): string {
  if (!text || text.length <= MAX_PARAGRAPH_CHARS) return text;
  const blocks = text.split(/\r?\n[\t ]*\r?\n/);
  if (blocks.every(block => block.length <= MAX_PARAGRAPH_CHARS)) return text;
  const out: string[] = [];
  for (const block of blocks) {
    if (!block.trim()) continue;
    if (block.length <= MAX_PARAGRAPH_CHARS) { out.push(block); continue; }
    let chunk = '';
    for (const line of block.split(/\r?\n/)) {
      const next = chunk ? `${chunk}\n${line}` : line;
      if (chunk && next.length > MAX_PARAGRAPH_CHARS) {
        out.push(chunk);
        chunk = line;
      } else {
        chunk = next;
      }
    }
    if (chunk) out.push(chunk);
  }
  return out.join('\n\n');
}

/** Worker kalitlari: `jarvis` (JARVIS_MCP_KALIT) bo'lsa sayt cookie'ni `sessiya` (SESSIYA_KALIT) bilan o'zi tekshirib,
 *  Worker'ga qisqa muddatli belgi yuboradi — Worker'ga bosh sessiya kaliti kerak bo'lmaydi. */
export type McpKalitlar = { sessiya?: string; jarvis?: string };

/** Request-scoped client of the EXISTING stateless Smeta MCP. Never connects to a caller URL. */
export function smetaMcpClient(service: McpService | undefined, request: Request, company: number, deadline = Date.now() + 45000,
  kalitlar: McpKalitlar = {}) {
  const cookie = request.headers.get('Cookie');
  if (!service || !cookie || !Number.isSafeInteger(company) || company <= 0) return undefined;
  let sequence = 0;
  let belgiVada: Promise<string | null> | undefined;
  const belgi = () => {
    if (!jarvisKalitBormi(kalitlar.jarvis) || !kalitlar.sessiya) return Promise.resolve(null);
    belgiVada ??= tekshir(cookie, kalitlar.sessiya).then(s => jarvisBelgiYasa(s, kalitlar.jarvis)).catch(() => null);
    return belgiVada;
  };
  async function exchange(method: string, params: RecordValue, signal: AbortSignal): Promise<RecordValue> {
    const id = method.startsWith('notifications/') ? undefined : ++sequence;
    const b = await belgi();
    const response = await service!.fetch(new Request('https://smeta-mcp.internal/jarvis/mcp', {
      method: 'POST', signal, headers: { Cookie: cookie!, 'X-Jarvis-Company': String(company),
        ...(b ? { [JARVIS_BELGI_SARLAVHA]: b } : {}),
        'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-06-18' },
      body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
    }));
    if (signal.aborted) { void response.body?.cancel().catch(() => undefined); throw new Error('MCP_DEADLINE'); }
    if (id === undefined && response.status === 202) { await response.body?.cancel(); return {}; }
    if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json') || !response.body) throw new Error('MCP_UNAVAILABLE');
    const reader = response.body.getReader(); const chunks: Uint8Array[] = []; let size = 0;
    const cancel = () => { void reader.cancel().catch(() => undefined); };
    signal.addEventListener('abort', cancel, { once: true });
    try {
      for (;;) {
        const part = await reader.read(); if (part.done) break;
        size += part.value.byteLength;
        if (size > maxBytes) throw new Error('MCP_RESULT_LIMIT');
        chunks.push(part.value);
      }
    } finally { signal.removeEventListener('abort', cancel); await reader.cancel().catch(() => undefined); }
    const bytes = new Uint8Array(size); let offset = 0;
    for (const part of chunks) { bytes.set(part, offset); offset += part.byteLength; }
    const body: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!record(body) || body.jsonrpc !== '2.0' || body.id !== id || body.error || !record(body.result)) throw new Error('MCP_PROTOCOL_ERROR');
    return body.result;
  }
  async function rpc(method: string, params: RecordValue = {}): Promise<RecordValue> {
    const remaining = Math.min(6000, deadline - Date.now());
    if (remaining <= 0) throw new Error('MCP_DEADLINE');
    const controller = new AbortController(); let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([exchange(method, params, controller.signal), new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => { controller.abort(); reject(new Error('MCP_DEADLINE')); }, remaining);
      })]);
    } finally { if (timer !== undefined) clearTimeout(timer); }
  }
  const loaded = new Map<string, Promise<{ tools: Tool[]; rules: string }>>();
  const open = (options?: McpAccessOptions) => {
    const companyRead = options?.companyRead !== false;
    const cacheKey = `${company}:${companyRead ? 'r' : 'x'}`;
    let perService = discoveryCache.get(service!);
    const cached = perService?.get(cacheKey);
    if (cached && cached.epoch === cacheEpoch && cached.expiresAt > Date.now()) {
      return Promise.resolve(cached.value);
    }
    const existing = loaded.get(cacheKey);
    if (existing) return existing;
    const promise = (async () => {
      const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'qurai-jarvis', version: '1' } });
      if (init.protocolVersion !== '2025-06-18' || !record(init.capabilities) || !record(init.capabilities.tools)) throw new Error('MCP_VERSION_ERROR');
      await rpc('notifications/initialized');
      const [list, resource] = await Promise.all([rpc('tools/list'), rpc('resources/read', { uri: 'smeta://qoidalar' })]);
      if (!Array.isArray(list.tools) || list.nextCursor != null || !Array.isArray(resource.contents)) throw new Error('MCP_DISCOVERY_ERROR');
      const tools: Tool[] = [];
      for (const t of list.tools) {
        if (!record(t) || typeof t.name !== 'string' || !names.includes(t.name)) continue;
        if (!companyRead && t.name === 'normativ_qidir') continue;
        if (tools.some(old => old.name === t.name) || !record(t.inputSchema) || t.inputSchema.type !== 'object' ||
            !record(t.annotations) || t.annotations.readOnlyHint !== true) throw new Error('MCP_TOOL_SCHEMA');
        tools.push({
          name: t.name,
          description: typeof t.description === 'string' ? t.description.slice(0, 1800) : t.name,
          inputSchema: simplifyInputSchema(t.inputSchema, t.name),
        });
      }
      tools.sort((a, b) => names.indexOf(a.name) - names.indexOf(b.name));
      const limitedTools = tools.slice(0, MAX_JARVIS_MCP_TOOLS);
      const rules = resource.contents.filter(record).filter(r => r.uri === 'smeta://qoidalar' && typeof r.text === 'string')
        .map(r => r.text as string).join('\n');
      if (!limitedTools.length || !rules || rules.length > 18000) throw new Error('MCP_DISCOVERY_ERROR');
      const value = { tools: limitedTools, rules };
      if (!perService) { perService = new Map(); discoveryCache.set(service!, perService); }
      perService.set(cacheKey, { epoch: cacheEpoch, expiresAt: Date.now() + DISCOVERY_TTL_MS, value });
      return value;
    })();
    loaded.set(cacheKey, promise);
    promise.catch(() => { if (loaded.get(cacheKey) === promise) loaded.delete(cacheKey); });
    return promise;
  };
  return { open, async call(name: string, args: unknown, options?: McpAccessOptions) {
    const companyRead = options?.companyRead !== false;
    if (!companyRead && name === 'normativ_qidir') throw new Error('MCP_CALL_DENIED');
    const { tools } = await open({ companyRead });
    if (!names.includes(name) || !tools.some(t => t.name === name) || !record(args) ||
        Object.keys(args).some(key => forbidden.has(key))) throw new Error('MCP_CALL_DENIED');
    const result = await rpc('tools/call', { name, arguments: name === 'f2_jami' ? { ...args, kompaniya_id: company } : args });
    if (result.isError === true || !Array.isArray(result.content)) throw new Error('MCP_TOOL_ERROR');
    const content = result.content;
    if (content.some(item => !record(item) || item.type !== 'text' || typeof item.text !== 'string')) throw new Error('MCP_CONTENT_ERROR');
    const rawText = content.map(item => (item as { text: string }).text).join('\n\n');
    // Never cut a number or JSON record midway and turn a partial value into evidence.
    if (!rawText || rawText.length > 24000) throw new Error('MCP_NARROW_QUERY');
    return { javob: formatMcpEvidence(rawText), dalil: { tur: 'smeta-mcp', vosita: name, kompaniya_id: company } };
  } };
}
export type JarvisMcpClient = NonNullable<ReturnType<typeof smetaMcpClient>>;
