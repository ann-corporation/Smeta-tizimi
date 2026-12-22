/**
 * Smetachi AI — chat worker inside the studio. The user describes the work in plain words (or by voice):
 * "fundament qilindi: podbetonka, armatura to'qildi, beton quyildi". The model decomposes it into normative
 * works and asks for the missing dimensions; the browser grounds every work in the real normative catalogue
 * (the model only chooses among found candidates), the CODE computes quantities from the formula, and the
 * user adds the ready works to the estimate in one undoable step.
 */
import { aslFaylSaqla } from '../../api/t2-asl-fayl';
import { DiskdanTanlashTugma } from '../../hujjat-maydoni/DiskdanTanlash';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../../i18n/til';
import type { StudioCommand } from '../../lib/smeta-studio/commands';
import type { EstimateDoc } from '../../lib/smeta-studio/model';
import { coefficientCandidateSummary } from '../../lib/smeta-studio/coefficient-agent';
import { koefKatalogi, type KoefKatalog } from '../../lib/smeta-studio/koef-katalog';
import { coefficientCatalogsForDoc, isLibrarySource, libraryCoefficientKey, COEFFICIENT_SOURCE_REVISION } from '../../lib/smeta-studio/norm-library-coefficients';
import { smetaXulosasi, ishHavolalari } from '../../lib/smeta-studio/ai-kontekst';
import { calcDoc } from '../../lib/smeta-studio/calc';
import { loyihaBoyicha, talabMateriali } from '../../lib/smeta-studio/loyiha-material';
import type { AgentAmal } from '../../lib/smeta-ai/protokol';
import { AMAL_BOSQICH, agentChaqir, amalBuyruqlari, materialManbadami, jarayonTingla, type Qadam } from './studioAgent';
import { readXlsxFonda } from '../../lib/f2-import-parse/xlsxFonda';
import { docxMatni } from '../../lib/narx-dalil/docx-matn';

type Ilova = { nom: string; mimeType?: string; data?: string; matn?: string };
/** Project document for the chat: image/PDF as base64 (the model reads it), Excel/Word as text. */
async function ilovaTayyorla(f: File): Promise<Ilova> {
  const nom = f.name.toLowerCase();
  if (f.size > 7 * 1024 * 1024) throw new Error('FAYL_KATTA');
  if (/\.(xlsx|xls|xlsm)$/.test(nom)) {
    const wb = await readXlsxFonda(await f.arrayBuffer());
    const matn = wb.sheets.map(s => `# ${s.name}\n` + s.rows.slice(0, 600).map(r => r.map(c => (c == null ? '' : String(c).trim())).filter(Boolean).join(' | ')).filter(Boolean).join('\n')).join('\n\n');
    return { nom: f.name, matn: matn.slice(0, 110_000) };
  }
  if (nom.endsWith('.docx')) return { nom: f.name, matn: docxMatni(new Uint8Array(await f.arrayBuffer())).slice(0, 110_000) };
  const mimeType = nom.endsWith('.pdf') ? 'application/pdf' : nom.endsWith('.png') ? 'image/png' : nom.endsWith('.webp') ? 'image/webp' : /\.(jpe?g)$/.test(nom) ? 'image/jpeg' : '';
  if (!mimeType) throw new Error('FAYL_TURI');
  const b = new Uint8Array(await f.arrayBuffer());
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return { nom: f.name, mimeType, data: btoa(s) };
}
import { manbaMaterialiniTekshir, suhbatJavobiniTekshir, type SuhbatXabari, type TanlovNomzodi, type TanlovSorovi } from '../../lib/smeta-ai/protokol';
import { xotiraOl, xotiraSaqla, xotiraYoz } from '../../lib/smeta-ai/norm-xotira';
import { StudioMoslashFonda } from '../../lib/smeta-ai/studio-moslash-fonda';
import { friksiyaBoshla } from '../../lib/osuvchi/friksiya';
import { birlashtir, katalogSahifasi, kichikNomzodlar, nomzodlarTopEski, smetagaQoshish, xotiraMatni, tanlovSorovi, tanlovDalili, tanlovZidmi, tasdiqKerak, type AiIsh, type AiKatalog, type IshMoslashSorovi } from '../../lib/smeta-ai/worker';
import { ifodaHisobla } from '../../lib/smeta-ai/ifoda';
import { tezNiyat } from '../../lib/smeta-ai/tez-niyat';
import { foundationReference } from '../../lib/smeta-ai/normative-reference';
import { shnqNomzodlar } from '../../lib/smeta-ai/shnq-moslash';
import { includedWorkReviews } from '../../lib/smeta-ai/included-work';
import { smetachiSuhbat, smetachiTanla, smetaResursAmaliyoti, smetaTajribaYoz, smetaXotirasi, smetaXotiraYoz, type XotiraDaraja, type XotiraYozuv } from '../../api/smeta-ai';
import { ModelChip } from '../../umumiy/ui/ModelChip';
import { AiOchiqXabar } from '../../umumiy/ui/AiOchiqXabar';
import { AgentAmallar, AgentQadamlar, AgentXabarlar } from '../../umumiy/ui/ai-yordamchi/AgentQismlar';

const XATO: Record<string, string> = {
  AI_NOT_CONFIGURED: 'AI hali sozlanmagan (Cloudflare’da AI kaliti yo‘q).',
  BYUDJET_YOQ: 'AI uchun oylik limit belgilanmagan — Boshqaruv → AI markazi → Xarajat bo‘limida limit qo‘ying.',
  BYUDJET_TUGADI: 'AI oylik limiti tugadi.', TOKEN_YETMAYDI: 'Tokenlar yetarli emas — hisobni to‘ldiring.', LIMIT_TUGADI: 'Obuna limiti tugadi — keyinroq tiklanadi. Ortiqcha uchun balansdan yechishni yoqing yoki token sotib oling.',
  KOMPANIYA_AI_OCHIQ: 'Kompaniya administratori AI ni o‘chirgan. Yoqish uchun administratorga murojaat qiling (Sozlamalar → AI).', PLATFORMA_AI_OCHIQ: 'AI vaqtincha o‘chirilgan. Uni platforma administratori yoqadi.', FORBIDDEN: 'Bu kompaniyaga ruxsat yo‘q.', AUTH_REQUIRED: 'Sessiya tugagan — qayta kiring.',
};
const xato = (code: string, message?: string) => t(XATO[code] ?? message ?? 'AI hozir javob bermadi. Keyinroq qayta urinib ko‘ring.');
const HOLAT_RANG: Record<AiIsh['holat'], string> = { TAYYOR: 'text-ok', HAJM_KERAK: 'text-warn', ANIQLASH_KERAK: 'text-warn' };
const saqlashKalit = (draftId: string) => `smeta-ai:${draftId}`;

type SpeechRec = { lang: string; interimResults: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; start(): void; stop(): void };
const SpeechCtor = (): (new () => SpeechRec) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

const AMAL_NOMI: Record<AgentAmal['tur'], string> = { material: 'Loyiha materiali', hajm: 'Hajm', ochir: 'Ishni o‘chirish', kochir: 'Bo‘limga ko‘chirish',
  bolim: 'Yangi bo‘lim', bolim_tartib: 'Bo‘lim tartibi', koef_tanla: 'Koeffitsient tanlash', koef_qolla: 'Normativ koeffitsientni qo‘llash', hudud: 'Obyekt hududi', narxla: 'Barcha narxlarni topish',
  narx: 'Narx qo‘yish', stavka_tasdiq: 'Stavkalarni tasdiqlash', stavka: 'Foiz stavkasi', resurs_kat: 'Nakrutka kategoriyasi', bosqich: 'Bosqichga o‘tish', hujjat: 'Hujjat yuklash',
  qosh: 'Ishlarni smetaga qo‘shish', takror_tasdiq: 'Alohida hisoblashni tasdiqlash', narx_tasdiq: 'AI narxlarini tasdiqlash' };

type DraftRef = { current: { scope: string; matn: string } };

/** Katalog tayyor bo‘lganda (revision o‘zgarib) ichki holat qayta tiklanadi (suhbat tarixi revision bo‘yicha); yuborilmagan matn esa saqlanib qoladi. */
export function SmetaAiChat(props: Omit<Parameters<typeof SmetaAiChatCore>[0], 'draft'>) {
  const draft = useRef({ scope: '', matn: '' });
  const scope = `${props.kompaniyaId}:${props.doc.draftId}`;
  if (draft.current.scope !== scope) draft.current = { scope, matn: '' };
  return <SmetaAiChatCore key={`${scope}:${props.katalog?.manifest.revision ?? 'loading'}`} {...props} draft={draft} />;
}

function SmetaAiChatCore({ doc, katalog, kompaniyaId, command, newId, onBosqich, selectedWorkId, draft }: {
  draft: DraftRef;
  doc: EstimateDoc; katalog: AiKatalog | null; kompaniyaId: number | null; command: (c: StudioCommand) => boolean; newId: () => string;
  /** Opens a studio step (pricing / documents) so the agent can run that step's action. */
  onBosqich?: (b: 'lrv' | 'narx' | 'res') => void;
  selectedWorkId?: string | null;
}) {
  // Studio agent: actions the model proposed for this turn; the user runs them (one undo step for document edits).
  const [koefCatalog,setKoefCatalog]=useState<readonly KoefKatalog[] | null>(null);
  const coefficientSources = Object.values(doc.occurrences).map(o => o.source);
  const needsLegacy = coefficientSources.some(s => !isLibrarySource(s));
  const needsLibrary = coefficientSources.some(s => libraryCoefficientKey(s) !== null);
  useEffect(()=>{let alive=true;setKoefCatalog(null);coefficientCatalogsForDoc(doc,koefKatalogi).then(k=>{if(alive)setKoefCatalog(k);}).catch(()=>{});return()=>{alive=false;};},[needsLegacy,needsLibrary]);
  const [ilova, setIlova] = useState<Ilova | null>(null);
  // Company memory: lessons the model proposes after a correction; the user decides what is remembered.
  const [eslash, setEslash] = useState<string[]>([]);
  const [xotira, setXotira] = useState<XotiraYozuv[] | null>(null);
  const [superadmin, setSuperadmin] = useState(false);
  // Where a new lesson goes: this user (default — personal style), the company, or the whole platform (superadmin only).
  const [daraja, setDaraja] = useState<XotiraDaraja>('foydalanuvchi');
  const [xotiraOchiq, setXotiraOchiq] = useState(false);
  const xotiraYangila = useCallback((kid: number) => smetaXotirasi(kid).then(x => { if (tirik.current) { setXotira(x.yozuvlar); setSuperadmin(x.superadmin); } }), []);
  useEffect(() => { if (kompaniyaId != null) void xotiraYangila(kompaniyaId); }, [kompaniyaId, xotiraYangila]);
  const matcher = useRef<StudioMoslashFonda | null>(null);
  useEffect(() => () => { matcher.current?.yop(); matcher.current = null; }, [katalog, kompaniyaId]);
  const [amallar, setAmallar] = useState<Array<AgentAmal & { tanlangan: boolean; ogoh: string | null }>>([]);
  const sourceScope = katalog?.manifest.revision === COEFFICIENT_SOURCE_REVISION ? `:norm-library:${COEFFICIENT_SOURCE_REVISION}` : '';
  const kalit = saqlashKalit(`${kompaniyaId}:${doc.draftId}${sourceScope}`);
  // The project document stays attached to the conversation and goes with every turn (production run: on the second turn
  // the model had lost the bill of quantities). Text documents survive a reload; images/PDF stay for this session.
  const hujjatKalit = `${kalit}:hujjat`;
  const [doimiy, setDoimiy] = useState<Ilova | null>(() => { try { return JSON.parse(localStorage.getItem(hujjatKalit) ?? 'null') as Ilova | null; } catch { return null; } });
  useEffect(() => { try { if (doimiy?.matn) localStorage.setItem(hujjatKalit, JSON.stringify(doimiy)); else if (!doimiy) localStorage.removeItem(hujjatKalit); } catch { /* storage off */ } }, [doimiy, hujjatKalit]);
  const [saqlangan] = useState(() => {
    try { return JSON.parse(localStorage.getItem(kalit) ?? 'null') as { xabarlar?: SuhbatXabari[]; ishlar?: AiIsh[] } | null; }
    catch { return null; }
  });
  const [xabarlar, setXabarlar] = useState<SuhbatXabari[]>(Array.isArray(saqlangan?.xabarlar) ? saqlangan.xabarlar : []);
  const [ishlar, setIshlar] = useState<AiIsh[]>(() => {
    if (!Array.isArray(saqlangan?.ishlar)) return [];
    const source = (saqlangan?.xabarlar ?? []).filter(x => x.rol === 'user').map(x => x.matn).join('\n');
    const validated = manbaMaterialiniTekshir(suhbatJavobiniTekshir({ ishlar: saqlangan.ishlar }), source);
    return birlashtir(saqlangan.ishlar, validated.ishlar);
  });
  const [matn, setMatn] = useState(draft.current.matn);
  useEffect(() => { draft.current.matn = matn; }, [matn, draft]);
  const [band, setBand] = useState<'' | 'suhbat' | 'tanlash' | 'qoshish' | 'amal'>('');
  // What the estimator is doing, step by step (owner 2026-10-16: "shunchaki «o'ylayapti» emas — Claude Code'dagidek izohlab borsin").
  const [qadamlar, setQadamlar] = useState<Qadam[]>([]);
  const qadam = useCallback((matn: string, holat: Qadam['holat'] = 'ishda') => setQadamlar(l => [...l.map(x => (x.holat === 'ishda' ? { ...x, holat: 'ok' as const } : x)), { matn, holat }].slice(-40)), []);
  useEffect(() => jarayonTingla(q => qadam(q.matn, q.holat)), [qadam]);
  const [holat, setHolat] = useState('');
  /** Diskdan tanlangan fayl: kompyuterdan yuklangan fayl bilan bir xil yo'l (asl nusxa + AI ilovasi). */
  const diskFaylQabul = (f: File) => {
    void ilovaTayyorla(f).then(setIlova).catch((err) => setHolat(err instanceof Error && err.message === 'FAYL_KATTA' ? t('Fayl juda katta (7 MB gacha).') : t('Bu fayl turini o‘qib bo‘lmaydi (rasm, PDF, Excel, Word).')));
  };
  const [tinglash, setTinglash] = useState(false);
  const rec = useRef<SpeechRec | null>(null);
  const oxir = useRef<HTMLDivElement>(null);
  const tirik = useRef(true);
  useEffect(() => { tirik.current = true; return () => { tirik.current = false; rec.current?.stop(); }; }, []);

  // Per-draft conversation memory (convenience only; the estimate itself lives in the studio draft).
  useEffect(() => { try { localStorage.setItem(kalit, JSON.stringify({ xabarlar: xabarlar.slice(-30), ishlar })); } catch { /* storage off */ } }, [xabarlar, ishlar, kalit]);
  useEffect(() => { oxir.current?.scrollIntoView?.({ block: 'nearest' }); }, [xabarlar.length, band]);

  function moslashniBoshlash() {
    if (!matcher.current && katalog && kompaniyaId != null) matcher.current = new StudioMoslashFonda(katalog, kompaniyaId);
    return matcher.current;
  }

  /** Ground intents in the catalogue: candidates by search, then the cheap model picks among them. */
  async function asosla(list: AiIsh[]): Promise<AiIsh[]> {
    if (!katalog || kompaniyaId == null) return list;
    // 1) Local matching pipeline (BM25 + strict unit filter + evidence + calibrated confidence): a confident line is marked at once,
    //    the model only reranks the shortlist of lines the pipeline is unsure about.
    const xotira = xotiraOl(kompaniyaId);   // company memory: codes confirmed here before for similar text come first
    const client = moslashniBoshlash();
    const run = async (items: IshMoslashSorovi[], context: AiIsh[]) => {
      // hajmIfoda lets the matcher drop the quantity's own numbers («20 m²» is not «толщиной 20 мм») and check volume bands.
      const results = await client?.mosla(items.map(({ id, bolim, tavsif, birlik, qidiruv, toplam, hajmIfoda }) => ({ id, bolim, tavsif, birlik, qidiruv, toplam, hajmIfoda })),
        context.map(({ id, bolim, tanlangan }) => ({ id, bolim, tanlangan: tanlangan ? { kod: tanlangan.kod } : null })), xotira);
      return new Map(items.map((item, index) => [item.id, results?.[index] ?? null]));
    };
    const results = await run(list.filter(i => !i.tanlangan), list);
    if (!tirik.current || matcher.current !== client) return list;
    const kodTekshirish = new Set<string>();
    let next = list.map(i => {
      if (i.tanlangan) return i;
      const r = results.get(i.id);
      if (r?.kodTekshirish || r?.holat === 'KOD') kodTekshirish.add(i.id);
      if (i.nomzodlar.length && !r?.kodTekshirish && r?.holat !== 'KOD') return i;
      if (!r) return { ...i, nomzodlar: nomzodlarTopEski(katalog, i) };
      return { ...i, nomzodlar: r.nomzodlar, tanlangan: !i.tanlangan && r.avto ? r.avto : i.tanlangan };
    });
    for (const i of next.filter(x => !x.tanlangan)) qadam(t('Katalogdan qidiryapman «{q}» — {n} ta nomzod', { q: i.qidiruv[0] ?? i.tavsif, n: i.nomzodlar.length }));
    for (const i of next.filter(x => x.tanlangan && !x.tanlangan.qolda && !list.find(o => o.id === x.id)?.tanlangan)) qadam(t('«{i}» → {k} {n} — tizim tanlovi', { i: i.tavsif, k: i.tanlangan!.kod, n: i.tanlangan!.nom.slice(0, 70) }), i.tanlangan!.taxmin ? 'savol' : 'ok');
    next = next.map(i => i.tanlangan && !i.tanlangan.qolda && tanlovZidmi(i, { ...i.tanlangan, id: i.tanlangan.workId }, next) ? { ...i, tanlangan: null } : i);
    if (tirik.current) setIshlar(next);
    const shnqDalilKesh = new Map<string, Promise<unknown[]>>();
    const shnqBilan = async (rows: AiIsh[], context: AiIsh[]) => {
      const grounded = new Map<string, Awaited<ReturnType<typeof shnqNomzodlar>>>();
      const pending = rows.sort((a, b) => a.nomzodlar.length - b.nomzodlar.length).slice(0, 16);
      const deadline = AbortSignal.timeout(5500);
      for (let offset = 0; offset < pending.length && !deadline.aborted && tirik.current; offset += 4) {
        await Promise.all(pending.slice(offset, offset + 4).map(async i => {
          const hits = await shnqNomzodlar(katalog, kompaniyaId, i, context, deadline, shnqDalilKesh);
          if (hits.length) grounded.set(i.id, hits);
        }));
      }
      return grounded;
    };
    const shnqBirlashtir = (i: AiIsh, hits: Awaited<ReturnType<typeof shnqNomzodlar>>) =>
      ({ ...i, nomzodlar: [...hits, ...i.nomzodlar.filter(n => !hits.some(h => h.id === n.id))].slice(0, 20) });
    const grounded = await shnqBilan(next.filter(i => !i.tanlangan && !kodTekshirish.has(i.id)), next);
    if (!tirik.current) return list;
    next = next.map(i => {
      const hits = grounded.get(i.id);
      return hits ? shnqBirlashtir(i, hits) : i;
    });
    // Up to two rounds: when no candidate fits, the model rephrases in normative wording and the catalogue is searched again.
    let qaytaIds: Set<string> | null = null;
    for (let round = 0; round < 2; round++) {
      const sor = next.filter(i => !i.tanlangan && !kodTekshirish.has(i.id) && (i.nomzodlar.length || round === 0) && (!qaytaIds || qaytaIds.has(i.id))).map(i => tanlovSorovi(i, next));
      if (!sor.length) break;
      setBand('tanlash');
      // Only the lines the pipeline could not settle reach the model (it reranks ≤ 20 candidates each). Batches of 8 sent eight at a time:
      // a 100-line smeta is ≈ 60 unsure lines = ONE wave of model calls (it was 34 batches of 3 in 9 sequential waves, capped at 40 lines).
      // A failed batch does not stop the others.
      const tanlovlar: Array<{ id: string; ishId: string | null; sabab: string; qidiruv?: string[] }> = [];
      let xatoBor = false;
      const SOROV_CHEGARA = 120, TOP_HAJMI = 8, PARALLEL = 8;
      const toplar: TanlovSorovi[][] = [];
      for (let b = 0; b < Math.min(sor.length, SOROV_CHEGARA); b += TOP_HAJMI) toplar.push(sor.slice(b, Math.min(b + TOP_HAJMI, SOROV_CHEGARA)));
      qadam(t('AI {n} ta ish uchun nomzodlarni solishtirmoqda (tizim tajribasi va yuklangan smetalar amaliyoti bilan)…', { n: sor.length }));
      for (let b = 0; b < toplar.length; b += PARALLEL) {
        const javoblar = await Promise.all(toplar.slice(b, b + PARALLEL).map(t => smetachiTanla(kompaniyaId, t)));
        if (!tirik.current) return list;
        for (const r of javoblar) { if (r.ok) tanlovlar.push(...r.tanlovlar); else { setHolat(xato(r.code, r.message)); xatoBor = true; } }
      }
      if (xatoBor && !tanlovlar.length) break;
      const by = new Map(tanlovlar.map(x => [x.id, x]));
      const retries = round === 0 ? await run(next.flatMap(i => {
        const c = by.get(i.id);
        return !c?.ishId && c?.qidiruv?.length ? [{ ...i, qidiruv: c.qidiruv }] : [];
      }), next) : null;
      if (!tirik.current || matcher.current !== client) return list;
      const qayta = new Set<string>();
      const shnqQayta: AiIsh[] = [];
      next = next.map(i => {
        if (kodTekshirish.has(i.id)) return i;
        const c = by.get(i.id), n = c?.ishId ? i.nomzodlar.find(x => x.id === c.ishId) : null;
        if (n && !tanlovZidmi(i, n, next)) {
          const taxmin = !!n.shnq || /TAXMIN|taxmin|предполож|assum/.test(c!.sabab);
          qadam(t('«{i}» → {k} {n} — {s}', { i: i.tavsif, k: n.kod, n: n.nom.slice(0, 70), s: c!.sabab }), taxmin ? 'savol' : 'ok');
          return { ...i, ...(n.shnq ? { tasdiqlandi: false } : {}), tanlangan: { workId: n.id, kod: n.kod, nom: n.nom, birlik: n.birlik, sabab: c!.sabab, ...(taxmin ? { taxmin: true } : {}) } };
        }
        if (c && !c.ishId) qadam(t('«{i}»: mos norma topilmadi{q}', { i: i.tavsif, q: c.qidiruv?.length ? t(' — qayta qidiraman: {q}', { q: c.qidiruv.join('; ') }) : '' }), c.qidiruv?.length ? 'ishda' : 'savol');
        if (round === 0 && c?.qidiruv?.length) {
          const r = retries?.get(i.id);
          if (r?.kodTekshirish) return { ...i, nomzodlar: r.nomzodlar };
          const alternate = c.qidiruv.filter(query => !i.qidiruv.some(original => original.trim().toLowerCase() === query.trim().toLowerCase()));
          if (alternate.length) shnqQayta.push({ ...i, qidiruv: alternate });
          const extra = r?.nomzodlar ?? nomzodlarTopEski(katalog, { ...i, qidiruv: c.qidiruv });
          const fresh = extra.filter(x => !i.nomzodlar.some(o => o.id === x.id));
          if (fresh.length) { qayta.add(i.id); return { ...i, nomzodlar: [...fresh, ...i.nomzodlar].slice(0, 20) }; }
        }
        return i;
      });
      if (shnqQayta.length) {
        const retryHits = await shnqBilan(shnqQayta, next);
        if (!tirik.current) return list;
        next = next.map(i => {
          const hits = retryHits.get(i.id);
          if (!hits?.some(h => !i.nomzodlar.some(n => n.id === h.id && n.shnq))) return i;
          qayta.add(i.id);
          return shnqBirlashtir(i, hits);
        });
      }
      if (tirik.current) setIshlar(next);
      if (!qayta.size) break;
      qaytaIds = qayta;
    }
    // A declined or ambiguous choice stays unresolved until the user clarifies it. The user sees at most 3 candidates (the chosen one
    // first, each with its confidence); «katalogda topilmadi» when nothing fits — the manual search still reaches the whole catalogue.
    return next.map(i => ({ ...i, nomzodlar: kichikNomzodlar(i) }));
  }

  async function yubor(txt?: string) {
    const m = (txt ?? matn).trim() || (ilova ? t('Ushbu loyiha hujjati bo‘yicha smeta ishlarini tuzing.') : '');
    if (!m || band || executionLock.current) return;
    const yuborilganIlova = ilova ?? doimiy;
    if (ilova) setDoimiy(ilova);
    setIlova(null);
    if (kompaniyaId == null) { setHolat(t('Avval yuqorida kompaniyani tanlang.')); return; }
    const kuzatuv = friksiyaBoshla('smeta-studio', 'suhbat-qidiruv', Date.now, kompaniyaId);
    const yangi = [...xabarlar, { rol: 'user' as const, matn: ilova ? `📎 ${ilova.nom}\n${m}` : m }];
    setXabarlar(yangi); setMatn(''); setHolat(''); setBand('suhbat'); setQadamlar([]);
    moslashniBoshlash();
    qadam(t('Xabaringizni o‘qiyapman; smetadagi {n} ish{h} bilan solishtiraman', { n: Object.keys(doc.occurrences).length, h: yuborilganIlova ? t(' va biriktirilgan «{f}»', { f: yuborilganIlova.nom }) : '' }));
    try {
      // One clearly stated work with its quantity («20 m² kafel teraman») needs no model: the glossary gives the intent at once,
      // the catalogue decides the norm and a decided work is added (one «Bekor qilish» undoes it). Anything else goes to the model.
      const tez = yuborilganIlova ? null : tezNiyat(m, `tz${Date.now().toString(36)}`);
      if (tez) {
        qadam(t('Tushundim: «{i}», {h} {b} — modelsiz, katalogdan o‘zim tanlayman', { i: tez.ish.tavsif, h: tez.ish.hajmIfoda ?? '', b: tez.ish.birlik }), 'ok');
        const asoslangan = await asosla(birlashtir(ishlar, [...ishlar, tez.ish]));
        if (!tirik.current) return;
        const yangiIsh = asoslangan.find(i => i.id === tez.ish.id);
        setXabarlar(x => [...x, { rol: 'assistant', matn: yangiIsh?.tanlangan?.taxmin
          ? t('«{i}» → {k} {n}, {h} {b}. Ish turi aniq, lekin variant (qalinlik, diametr va h.k.) aytilmagan — eng yaqinini oldim: «Ha, to‘g‘ri» ni bosing yoki ro‘yxatdan almashtiring.', { i: tez.ish.tavsif, k: yangiIsh.tanlangan.kod, n: yangiIsh.tanlangan.nom, h: tez.ish.hajmIfoda ?? '', b: tez.ish.birlik })
          : yangiIsh?.tanlangan
          ? t('«{i}» → {k} {n}, {h} {b}.', { i: tez.ish.tavsif, k: yangiIsh.tanlangan.kod, n: yangiIsh.tanlangan.nom, h: tez.ish.hajmIfoda ?? '', b: tez.ish.birlik })
          : t('«{i}» uchun bir nechta norma mos keladi — quyidagi variantlardan birini tanlang.', { i: tez.ish.tavsif }) }]);
        if (yangiIsh?.tanlangan && yangiIsh.hajm && !tasdiqKerak(yangiIsh)) avtoQosh.current = yangiIsh.id;
        setIshlar(asoslangan);
        return;
      }
      const focused=[...ishHavolalari(doc)].find(([,id])=>id===selectedWorkId);
      const selection=focused ? `\nINTERFEYSDA TANLANGAN ISH: [${focused[0]}]. Foydalanuvchi "shu ish" desa shu havola nazarda tutiladi. Tanlashning o‘zi hech qanday o‘zgartirish yoki koeffitsient sharoitini tasdiqlamaydi.` : '';
      const r = await smetachiSuhbat(kompaniyaId, yangi, ishlar, doc.context.objectLabel || doc.context.title,
        smetaXulosasi(doc, calcDoc(doc), c => (c && katalog ? katalog.unit(c)?.text ?? null : null)) + selection + (koefCatalog ? '\n' + coefficientCandidateSummary(doc,koefCatalog) : ''), yuborilganIlova);
      if (!tirik.current) return;
      if (!r.ok) { kuzatuv.xato('AI_SOROV_XATO'); setHolat(xato(r.code, r.message)); return; }
      // A reply the server could not read (raw output attached) must never wipe the works agreed so far.
      // Faqat javob haqiqatan o'qilmaganda (savol/izoh bilan javob — bu tushunilgan javob, xato emas).
      if (r.tushunildi === false || ('xom' in r && r.xom && r.tushunildi == null && !r.ishlar.length)) {
        kuzatuv.xato('MODEL_FORMAT');
        setXabarlar(x => [...x, { rol: 'assistant', matn: t('Javobni to‘liq tushunib bo‘lmadi — ishlar ro‘yxati o‘zgarmadi. Iltimos, aniqroq yozing yoki qayta yuboring.') }]);
        return;
      }
      qadam(t('Tushundim: {i} ta ish, {s} ta savol, {a} ta amal taklifi', { i: r.ishlar.length, s: r.savollar.length, a: (r.amallar ?? []).length }), 'ok');
      for (const ish of r.ishlar.filter(x => x.taxmin)) qadam(t('TAXMIN — «{i}»: {x}. Tasdiqlamaguningizcha smetaga qo‘shilmaydi.', { i: ish.tavsif, x: ish.taxmin! }), 'savol');
      const javob = [r.javob, ...r.savollar.map(s => '• ' + s)].join('\n');
      setXabarlar(x => [...x, { rol: 'assistant', matn: javob }]);
      const userText = yangi.filter(x => x.rol === 'user').map(x => x.matn).join('\n');
      // A rule the company already keeps is not proposed again (production: the same backfill rule came back next turn).
      const bor = new Set((xotira ?? []).map(x => x.mazmun.trim().toLowerCase()));
      setEslash((r.xotira ?? []).filter(x => !bor.has(x.trim().toLowerCase())));
      setAmallar((r.amallar ?? []).map(a => {
        // A class/mark the user never stated is not written silently (the model must ask).
        const ogoh = a.tur === 'material' && a.qiymat && !materialManbadami(a.qiymat, userText) ? t('Bu material sinfi/markasi suhbatda aytilmagan — tekshiring') : null;
        return { ...a, tanlangan: !ogoh, ogoh };
      }));
      if (r.ogohlantirish) setHolat(r.ogohlantirish);
      // A conversational-only response must not erase the user's existing proposals.
      const asoslangan = r.ishlar.length ? await asosla(birlashtir(ishlar, r.ishlar)) : ishlar;
      if (tirik.current) {
        if (r.ishlar.length && asoslangan.some(i => !i.tanlangan && !i.nomzodlar.length)) {
          kuzatuv.xato(katalog ? 'NO_COMPATIBLE_MATCH' : 'KATALOG_YOQ');
        }
        setIshlar(asoslangan);
      }
    } finally {
      if (tirik.current) { kuzatuv.tugadi(); setBand(''); }
      else kuzatuv.tashlandi();
    }
  }

  const overlaps = useMemo(() => includedWorkReviews(ishlar, doc), [ishlar, doc]);
  const tayyor = useMemo(() => ishlar.filter(i => i.tanlangan && i.hajm && !overlaps.has(i.id) && !tasdiqKerak(i)), [ishlar, overlaps]);
  const tasdiqKutadi = ishlar.filter(i => tasdiqKerak(i));
  // A work the system itself decided from a single clear sentence is added without another click (owner 2026-12-03:
  // «o'zi aniq bir ishni belgilamasdan faqat variant beradi»). It waits until the reply is finished and the line is really ready.
  const avtoQosh = useRef<string | null>(null);
  useEffect(() => {
    const id = avtoQosh.current;
    if (!id || band) return;
    avtoQosh.current = null;
    if (tayyor.some(i => i.id === id)) void qosh();
  });
  async function qosh(): Promise<boolean> {
    let applied = false;
    if (tasdiqKutadi.length) qadam(t('{n} ta ishda AI taxmini tasdiqlanmagan — ular qo‘shilmaydi: {l}', { n: tasdiqKutadi.length, l: tasdiqKutadi.map(i => i.tavsif).join('; ') }), 'savol');
    if (!katalog || !tayyor.length) return false;
    qadam(t('Smetaga qo‘shyapman: {n} ta ish', { n: tayyor.length }));
    setBand('qoshish');
    try {
      const r = await smetagaQoshish(doc, ishlar, katalog, newId);
      if (!tirik.current) return false;
      if (r.commands.length && command({ type: 'BATCH', label: 'Smetachi AI', commands: r.commands })) {
        applied = true;
        setIshlar(list => list.filter(i => !r.qoshildi.includes(i.id)));
        // The platform learns from every estimator: which norm was put for which described work (AI's pick or the person's own).
        if (kompaniyaId != null) {
          const tanlovlar = ishlar.filter(i => r.qoshildi.includes(i.id) && i.tanlangan).map(i => ({ kod: i.tanlangan!.kod, tavsif: i.tavsif.slice(0, 400), birlik: i.birlik, manba: i.tanlangan!.qolda ? 'qolda' as const : 'ai' as const }));
          if (tanlovlar.length) void smetaTajribaYoz(kompaniyaId, tanlovlar);
          // Company memory: the confirmed line teaches the matcher (counters only, no raw text).
          const xotira = xotiraOl(kompaniyaId);
          for (const i of ishlar) if (r.qoshildi.includes(i.id) && i.tanlangan) xotiraYoz(xotira, xotiraMatni(i), i.tanlangan.kod);
          xotiraSaqla(kompaniyaId, xotira);
        }
        setXabarlar(x => [...x, { rol: 'assistant', matn: t('{n} ta ish smetaga qo‘shildi (bitta “Bekor qilish” bilan qaytariladi).', { n: r.qoshildi.length }) }]);
        const minuslar = r.commands.filter(c => c.type === 'ADD_OCCURRENCE' && c.minus).length;
        if (minuslar) setXabarlar(x => [...x, { rol: 'assistant', matn: t('{n} ta «исключать» pozitsiya manfiy hisoblanadi.', { n: minuslar }) }]);
        // «… ПО ПРОЕКТУ» resources of the added works without a material → ask right here (owner 2026-10-16).
        const savol = r.commands.flatMap(c => c.type === 'ADD_OCCURRENCE' ? c.recipe.filter(x => x.resource && loyihaBoyicha(x.resource.name) && !talabMateriali(c.material, x.resource.name))
          .map(x => `${c.source.code}: ${x.resource!.name}`) : []);
        if (savol.length) setXabarlar(x => [...x, { rol: 'assistant', matn: [t('Normada loyiha bo‘yicha belgilanadigan resurslar bor. Loyihadagi aniq materialni yozing (sinf/marka/diametr):'), ...[...new Set(savol)].map(s => '• ' + s)].join('\n') }]);
      }
      if (r.otkazildi.length) setHolat(r.otkazildi.map(o => `${ishlar.find(i => i.id === o.id)?.tavsif ?? o.id}: ${o.sabab}`).join(' · '));
      return applied && r.otkazildi.length === 0;
    } finally { setBand(''); }
  }
  const executionLock = useRef(false);
  const currentDoc = useRef(doc); currentDoc.current = doc;
  async function documentUpdated(previous: EstimateDoc) {
    for(let n=0;n<80 && tirik.current;n++) {
      if(currentDoc.current !== previous) return;
      await new Promise(resolve=>setTimeout(resolve,25));
    }
    throw new Error(t('Smeta yangilanishi tasdiqlanmadi. Keyingi amallar bajarilmadi.'));
  }
  /** Failure stops dependent steps; already completed actions cannot be blindly replayed. */
  async function bajar() {
    if(executionLock.current || band || !tirik.current) return;
    executionLock.current=true; setBand('amal');
    const selected=amallar.filter(a=>a.tanlangan);
    const completed=new Set<AgentAmal>();const uncertain=new Set<AgentAmal>();const result:string[]=[];
    try {
      if(selected.some(a=>a.ogoh)) throw new Error(t('Avval amal ogohlantirishlarini hal qiling.'));
      // Confirmation changes proposal state; continue explicitly on the next render, not an arbitrary delay.
      const confirm=selected.find(a=>a.tur==='takror_tasdiq');
      if(confirm){const ids=new Set(overlaps.keys());setIshlar(list=>list.map(i=>ids.has(i.id)?{...i,takrorTasdiq:true}:i));completed.add(confirm);setHolat(t('Alohida hisoblash tasdiqlandi. Qolgan amallarni davom ettiring.'));return;}
      const add=selected.find(a=>a.tur==='qosh');
      if(add){const before=currentDoc.current;uncertain.add(add);if(!await qosh())throw new Error(t('Ishlar to‘liq qo‘shilmadi. Keyingi amallar bajarilmadi.'));completed.add(add);await documentUpdated(before);}
      const commands:StudioCommand[]=[];const edits:AgentAmal[]=[];const steps:AgentAmal[]=[];
      for(const a of selected){if(a.tur==='qosh'||a.tur==='takror_tasdiq')continue;if(a.tur==='bosqich'){steps.push(a);continue;}const c=amalBuyruqlari(currentDoc.current,a,newId);if(c){commands.push(...c);edits.push(a);}else steps.push(a);}
      if(!tirik.current)return;
      if(commands.length){const before=currentDoc.current;edits.forEach(a=>uncertain.add(a));if(!command({type:'BATCH',label:t('Smetachi AI: amallar'),commands}))throw new Error(t('Smeta o‘zgarmadi — qiymatlarni tekshiring'));edits.forEach(a=>completed.add(a));result.push('✓ '+t('Smeta o‘zgartirildi: {n} amal',{n:commands.length}));if(steps.length)await documentUpdated(before);}
      else edits.forEach(a=>completed.add(a));
      for(const a of steps){
        if(!tirik.current)return;
        if(a.tur==='bosqich'){if(a.qiymat==='lrv'||a.qiymat==='narx'||a.qiymat==='res')onBosqich?.(a.qiymat);completed.add(a);continue;}
        uncertain.add(a);qadam(t('Bajaryapman: {a}',{a:t(AMAL_NOMI[a.tur])}));
        const message=await agentChaqir(a.tur,a,()=>{const b=AMAL_BOSQICH[a.tur];if(b)onBosqich?.(b);},()=>tirik.current);
        completed.add(a);result.push('✓ '+message);
      }
    } catch(e){if(tirik.current){const message=e instanceof Error?e.message:t('Amal bajarilmadi');setHolat(message);result.push('✗ '+message);}}
    finally{
      executionLock.current=false;
      if(tirik.current){setBand('');setAmallar(list=>list.filter(a=>!completed.has(a)).map(a=>uncertain.has(a)?{...a,tanlangan:false}:a));if(result.length)setXabarlar(xs=>[...xs,{rol:'assistant',matn:result.join('\n')}]);}
    }
  }
  function ishniYangila(id: string, o: Partial<AiIsh>) { setIshlar(list => list.map(i => (i.id === id ? { ...i, ...o } : i))); }
  function formula(id: string, v: string) {
    let hajm: AiIsh['hajm'] = null, hajmXato: string | null = null;
    if (v.trim()) { try { hajm = ifodaHisobla(v); } catch { hajmXato = 'IFODA_NOTOGRI'; } }
    const aniqlashKerak = ishlar.find(i => i.id === id)?.holat === 'ANIQLASH_KERAK';
    ishniYangila(id, { hajmIfoda: v || null, hajm, hajmXato, holat: aniqlashKerak ? 'ANIQLASH_KERAK' : hajm ? 'TAYYOR' : 'HAJM_KERAK' });
  }
  function ovoz() {
    const C = SpeechCtor();
    if (!C) { setHolat(t('Bu brauzer ovozli kiritishni qo‘llamaydi (Chrome’da ishlaydi).')); return; }
    if (tinglash) { rec.current?.stop(); return; }
    const r = new C(); r.lang = 'uz-UZ'; r.interimResults = false;
    r.onresult = e => { const s = Array.from(e.results).map(x => x[0]?.transcript ?? '').join(' '); setMatn(old => (old ? old + ' ' : '') + s); };
    r.onend = () => setTinglash(false);
    rec.current = r; setTinglash(true); r.start();
  }

  return <section aria-label={t('Smetachi AI')} className="flex min-h-[220px] xl:min-h-[520px] flex-col gap-2 text-sm">
    <AiOchiqXabar kompaniyaId={kompaniyaId} />
    <ModelChip profil="smeta_ai" kompaniyaId={kompaniyaId} />
    <div className="fz-card max-h-72 min-h-[140px] flex-1 space-y-2 overflow-auto p-2" role="log" aria-live="polite">
      {!xabarlar.length && <div className="space-y-1 text-[12.5px] text-text-dim">
        <p className="font-medium text-text">{t('Bajarilgan ishni oddiy so‘z bilan yozing — tizim normativ ishlarga ajratib, hajmni siz bilan aniqlaydi.')}</p>
        <p>{t('Masalan:')} <button type="button" className="underline" onClick={() => setMatn(t('Lentali fundament qilindi: kotlovan qazildi, podbetonka quyildi, armatura to‘qildi, beton B20 quyildi. Uzunligi 48 m, kengligi 0,6 m, balandligi 1,2 m.'))}>
          {t('Lentali fundament qilindi: kotlovan qazildi, podbetonka quyildi, armatura to‘qildi, beton B20 quyildi. Uzunligi 48 m, kengligi 0,6 m, balandligi 1,2 m.')}</button></p>
      </div>}
      <AgentXabarlar xabarlar={xabarlar} />
      <AgentQadamlar qadamlar={qadamlar} band={!!band} sarlavha={(n, ishda) => ishda ? t('Smetachi ishlayapti — {n} qadam', { n }) : t('Smetachi nima qildi ({n} qadam)', { n })} />
      <div ref={oxir} />
    </div>
    <form className="flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); void yubor(); }}>
      <textarea aria-label={t('Smetachiga xabar')} className="input min-h-[96px] w-full min-w-0 basis-full resize-y py-2 text-[13px]" rows={3} value={matn} disabled={!!band}
        placeholder={t('Masalan: plita quyildi 12×8 m, qalinligi 0,2 m, beton B25...')} onChange={e => setMatn(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void yubor(); } }} />
      <button type="button" aria-label={tinglash ? t('Ovozni to‘xtatish') : t('Ovoz bilan aytish')} className={`fz-btn ${tinglash ? 'fz-btn--primary' : ''}`} onClick={ovoz}>🎤</button>
      <label className="fz-btn fz-btn--sm cursor-pointer" title={t('Loyiha, spetsifikatsiya yoki hajmlar jadvali (rasm, PDF, Excel, Word)')}>📎
        <input aria-label={t('Loyiha hujjati')} type="file" className="hidden" accept=".png,.jpg,.jpeg,.webp,.pdf,.xlsx,.xls,.xlsm,.docx"
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void aslFaylSaqla(f, { kompaniyaId, turi: 'asl_boshqa' });
          if (f) void ilovaTayyorla(f).then(setIlova).catch(err => setHolat(err instanceof Error && err.message === 'FAYL_KATTA' ? t('Fayl juda katta (7 MB gacha).') : t('Bu fayl turini o‘qib bo‘lmaydi (rasm, PDF, Excel, Word).'))); }} /></label>
      <DiskdanTanlashTugma accept=".png,.jpg,.jpeg,.webp,.pdf,.xlsx,.xls,.xlsm,.docx" onFayllar={(fl) => { if (fl[0]) diskFaylQabul(fl[0]); }} onXato={setHolat} />
      <button type="submit" className="fz-btn fz-btn--sm fz-btn--primary ml-auto" disabled={!!band || (!matn.trim() && !ilova)}>{t('Yuborish')}</button>
    </form>
    {holat && <p role="status" className="text-xs text-warn">{holat}</p>}
    {eslash.length > 0 && kompaniyaId != null && <div className="fz-card space-y-1 p-2 text-[12px]">
      <div className="flex flex-wrap items-center gap-2">
        <strong className="fz-panel__h">{t('AI eslab qolishni taklif qiladi')}</strong>
        <select aria-label={t('Xotira darajasi')} className="input h-7 py-0 text-[11px]" value={daraja} onChange={e => setDaraja(e.target.value as XotiraDaraja)}>
          <option value="foydalanuvchi">{t('Faqat men uchun')}</option>
          <option value="kompaniya">{t('Butun kompaniya uchun')}</option>
          {superadmin && <option value="tizim">{t('Butun tizim uchun')}</option>}
        </select>
      </div>
      {eslash.map((x, i) => <div key={i} className="flex items-start gap-2">
        <span className="flex-1">{x}</span>
        <button type="button" className="fz-btn fz-btn--sm" onClick={() => void smetaXotiraYoz(kompaniyaId, x, daraja).then(ok => {
          setEslash(l => l.filter((_, j) => j !== i));
          setHolat(ok ? t('Eslab qolindi — keyingi suhbatlarda AI shunga amal qiladi.') : t('Xotiraga yozilmadi (ruxsat yoki limit).'));
          if (ok) void xotiraYangila(kompaniyaId);
        })}>{t('Eslab qolish')}</button>
        <button type="button" className="text-[11px] text-text-mute underline" onClick={() => setEslash(l => l.filter((_, j) => j !== i))}>{t('Kerak emas')}</button>
      </div>)}
    </div>}
    {kompaniyaId != null && <div className="text-[11.5px]">
      <button type="button" className="underline text-text-dim" onClick={() => setXotiraOchiq(!xotiraOchiq)}>{t('AI xotirasi ({n})', { n: xotira?.length ?? 0 })}</button>
      {xotiraOchiq && <ul className="mt-1 space-y-1">{(xotira ?? []).map(x => <li key={x.daraja + x.kalit} className="flex items-start gap-2">
        <span className="shrink-0 rounded bg-surface-2 px-1 text-[10px] text-text-mute">{x.daraja === 'tizim' ? t('tizim') : x.daraja === 'kompaniya' ? t('kompaniya') : t('men')}</span>
        <span className="flex-1">{x.mazmun}</span>
        <button type="button" aria-label={t('Xotiradan o‘chirish')} className="text-text-mute hover:text-danger" onClick={() => void smetaXotiraYoz(kompaniyaId, '-', x.daraja, x.kalit).then(() => xotiraYangila(kompaniyaId))}>✕</button>
      </li>)}
        {!xotira?.length && <li className="text-text-mute">{t('Hozircha bo‘sh. AI ni tuzatsangiz, u qoidani eslab qolishni taklif qiladi.')}</li>}</ul>}
    </div>}
    {!ilova && doimiy && <p className="text-xs text-text-dim">📎 {doimiy.nom} — {t('suhbatga biriktirilgan, har xabarda AI ga beriladi')}
      <button type="button" className="ml-1 underline text-text-mute" onClick={() => setDoimiy(null)}>{t('olib tashlash')}</button></p>}
    {ilova && <p className="text-xs text-accent">📎 {ilova.nom} <button type="button" className="ml-1 underline text-text-mute" onClick={() => setIlova(null)}>{t('olib tashlash')}</button></p>}
    <AgentAmallar band={!!band} onBajar={() => void bajar()} onBekor={() => setAmallar([])}
      onTanla={(i, v) => setAmallar(l => l.map((x, j) => (j === i ? { ...x, tanlangan: v } : x)))}
      amallar={amallar.map(a => ({ nom: t(AMAL_NOMI[a.tur]), tafsilot: `${a.ish ? ` · ${a.ish}` : ''}${a.qiymat ? ` · ${a.qiymat}` : ''}${a.manba ? ` · ${a.manba}` : ''}`, izoh: a.izoh, ogoh: a.ogoh, tanlangan: a.tanlangan }))} />

    {ishlar.length > 0 && <div className="fz-card overflow-hidden p-0">
      <div className="flex items-center gap-2 border-b border-border bg-surface-2 px-2 py-1.5">
        <strong className="fz-panel__h">{t('Taklif qilingan ishlar')}</strong>
        <span className="text-xs text-text-mute">{t('{a} / {b} tayyor', { a: tayyor.length, b: ishlar.length })}</span>
        <span className="flex-1" />
        {tasdiqKutadi.length > 0 && <button type="button" className="fz-btn fz-btn--sm" onClick={() => setIshlar(l => l.map(x => (tasdiqKerak(x) ? { ...x, tasdiqlandi: true } : x)))}>
          {t('Barcha taxminlarni tasdiqlash ({n})', { n: tasdiqKutadi.length })}</button>}
        <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" disabled={!tayyor.length || !!band} onClick={() => void qosh()}>
          {t('Tayyorlarini smetaga qo‘shish ({n})', { n: tayyor.length })}</button>
      </div>
      <ul className="divide-y divide-border/60">
        {ishlar.map(i => <li key={i.id} className="space-y-1 px-2 py-1.5 text-[12.5px]">
          <div className="flex items-start gap-2">
            <span className={`shrink-0 text-[10.5px] font-semibold ${HOLAT_RANG[i.holat]}`}>{tayyor.includes(i) ? '✓' : '•'}</span>
            <div className="min-w-0 flex-1">
              <p className="font-medium text-text">{i.minus && <span className="text-danger">(−) {t('исключать')} </span>}{i.tavsif}{i.material && <span className="text-text-mute"> · {i.material}</span>}</p>
              <p className="text-[11px] text-text-mute">{t('Bo‘lim')}: {i.bolim}</p>
              {i.koeffitsientlar?.map(k => <p key={k.nom} className="text-[11px] text-warn">{t('Koeffitsient taklifi')}: {k.nom} × {k.qiymat.replace('.', ',')} ({k.qollanish}) — {k.asos}</p>)}
            </div>
            <button type="button" aria-label={t('Ishni olib tashlash')} className="text-xs text-text-mute hover:text-danger" onClick={() => setIshlar(l => l.filter(x => x.id !== i.id))}>✕</button>
          </div>
          <label className="block text-[11px] text-text-dim">{t('Normativ ish')}
            <select className="input mt-0.5 h-7 w-full text-[11.5px]" value={i.tanlangan?.workId ?? ''}
              onChange={e => { const n = i.nomzodlar.find(x => x.id === e.target.value); ishniYangila(i.id, { tanlangan: n ? { workId: n.id, kod: n.kod, nom: n.nom, birlik: n.birlik, sabab: t('qo‘lda tanlandi'), qolda: true } : null }); }}>
              <option value="">{i.nomzodlar.length ? t('— tanlang ({n} nomzod) —', { n: i.nomzodlar.length }) : t('— katalogda topilmadi —')}</option>
              {i.nomzodlar.map(n => <option key={n.id} value={n.id}>{n.kod} · {n.nom}{n.birlik ? ` (${n.birlik})` : ''}{n.toplam ? ` — ${n.toplam}` : ''}{n.ishonch != null ? ` · ${Math.round(n.ishonch * 100)}%` : ''}</option>)}
            </select></label>
          {katalog && <KatalogQidiruv katalog={katalog} onPick={n => ishniYangila(i.id, {
            nomzodlar: [...i.nomzodlar.filter(x => x.id !== n.id), n],
            tanlangan: { workId: n.id, kod: n.kod, nom: n.nom, birlik: n.birlik, sabab: t('qo‘lda tanlandi'), qolda: true },
          })} />}
          {i.tanlangan && katalog && <p className="whitespace-pre-line text-[11px] text-text-mute">{tanlovDalili(i, katalog)}</p>}
          {i.tanlangan && <NormaTarkibi code={i.tanlangan.kod} />}
          {i.tanlangan && kompaniyaId != null && <NormaAmaliyoti key={i.tanlangan.kod} code={i.tanlangan.kod} company={kompaniyaId} />}
          {overlaps.has(i.id) && <p role="status" className="text-[11px] text-warn">
            {t('Norma tarkibi bilan takrorlanish xavfi — alohida ish hajmi va qo‘llanishini tekshiring.')}{' '}
            <a className="underline" href={`${overlaps.get(i.id)!.url}#page=${overlaps.get(i.id)!.page}`} target="_blank" rel="noreferrer">{overlaps.get(i.id)!.code} · {overlaps.get(i.id)!.document} · {overlaps.get(i.id)!.page}</a>
            <br />{t('Murakkab normada (masalan temirbeton poydevor) armatura va qolip resurslari bor. Ikki yo‘l: alohida o‘rnatish ishini olib tashlang (✕) va armatura miqdorini LRV da normadagi «АРМАТУРА» qatoriga kiriting, yoki norma tarkibini tekshirib, alohida hisoblanishini tasdiqlang.')}
            {/(?:armatur|арматур|qolip|opalub|опалуб)/i.test(`${i.tavsif} ${i.tanlangan?.nom ?? ''}`) && <button type="button" className="ml-1 underline" onClick={() => ishniYangila(i.id, { takrorTasdiq: true })}>{t('Alohida hisoblashni tasdiqlayman')}</button>}
          </p>}
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1 text-[11px] text-text-dim">{t('Hajm formulasi')}
              <input className="input h-7 w-40 text-[12px]" value={i.hajmIfoda ?? ''} placeholder="12*0,6*0,1" onChange={e => formula(i.id, e.target.value)} /></label>
            <span className="tabular-nums font-medium">{i.hajm ? `= ${i.hajm.qiymat.replace('.', ',')} ${i.birlik}` : <span className="text-warn">{i.hajmXato ? t('formula noto‘g‘ri') : t('hajm kerak')}</span>}</span>
          </div>
          {i.hajmIzoh && <p className="text-[11px] text-text-mute">{i.hajmIzoh}</p>}
          {tasdiqKerak(i) && <div role="status" className="rounded border border-warn/40 bg-warn-soft px-2 py-1 text-[11.5px]">
            <p><b>{t('AI taxmini — to‘g‘rimi?')}</b> {[i.taxmin, i.tanlangan?.taxmin && !i.tanlangan.qolda ? t('Norma varianti: {s}', { s: i.tanlangan.sabab }) : null].filter(Boolean).join(' · ')}</p>
            <div className="mt-1 flex gap-2">
              <button type="button" className="fz-btn fz-btn--sm" onClick={() => ishniYangila(i.id, { tasdiqlandi: true })}>{t('Ha, to‘g‘ri')}</button>
              <button type="button" className="fz-btn fz-btn--sm" onClick={() => setMatn(`«${i.tavsif}»: `)}>{t('Yo‘q, to‘g‘risini yozaman')}</button>
            </div></div>}
        </li>)}
      </ul>
    </div>}
  </section>;
}

function NormaAmaliyoti({ code, company }: { code: string; company: number }) {
  const [result, setResult] = useState<Awaited<ReturnType<typeof smetaResursAmaliyoti>>>();
  const [loading, setLoading] = useState(false);
  const evidence = result?.ok ? result.amaliyot : null;
  const counts = (local: number, total: number | null) =>
    total == null ? t('Kompaniya: {n} ta ish qatori', { n: local })
      : t('Kompaniya: {n} ta · Tizim bo‘yicha: {total} ta ish qatori', { n: local, total });

  return <details className="text-[11px] text-text-dim" onToggle={event => {
    if (!event.currentTarget.open || loading || result?.ok) return;
    setLoading(true);
    void smetaResursAmaliyoti(company, code).then(value => { setResult(value); setLoading(false); });
  }}>
    <summary>{t('Smetalarda qo‘llanishi')}</summary>
    {loading && <p role="status">{t('Yuklanmoqda…')}</p>}
    {result && !result.ok && <p role="status">{t('Qo‘llanish ma’lumotini hozir olib bo‘lmadi.')}</p>}
    {result?.ok && !evidence && <p>{t('Bu norma bo‘yicha qo‘llanish ma’lumoti topilmadi.')}</p>}
    {evidence && <>
      <p>{code} · {counts(evidence.kompaniya_ishlari, evidence.tizim_ishlari)}</p>
      <ul className="ml-4 list-disc">
        {evidence.resurslar.map(resource => <li key={resource.kod}>{resource.kod} · {counts(resource.kompaniya, resource.tizim)}</li>)}
      </ul>
      {!!evidence.koeflar?.length && <>
        <p>{t('Koeffitsientlar')}</p>
        <ul className="ml-4 list-disc">
          {evidence.koeflar.map(item => <li key={item.koef}>{item.koef} · {counts(item.kompaniya, item.tizim)}</li>)}
        </ul>
      </>}
      <p>{t('Sonlar faol smetalardan olingan. Tizim soniga ma’lumot ulashishga rozilik bergan kompaniyalar kiradi.')}</p>
    </>}
  </details>;
}

function NormaTarkibi({ code }: { code: string }) {
  const ref = foundationReference(code);
  if (!ref) return null;
  return <details className="text-[11px] text-text-dim">
    <summary>{t('Normaning ish tarkibi (manba bo‘yicha)')}</summary>
    <ol className="ml-4 list-decimal">{ref.operations.map(op => <li key={op}>{t(op)}</li>)}</ol>
    <a className="text-accent underline" href={`${ref.url}#page=${ref.pdfPage}`} target="_blank" rel="noreferrer">{ref.document} · {ref.table} · {ref.printedPage}</a>
    <p className="text-warn">{t(ref.caution)}</p>
  </details>;
}

function KatalogQidiruv({ katalog, onPick }: { katalog: AiKatalog; onPick: (n: TanlovNomzodi) => void }) {
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<{ query: string; page: number; rows: TanlovNomzodi[]; total: number; hasNext: boolean; manoBoyicha?: boolean } | null>(null);
  const search = (q: string, page: number) => setResult({ query: q, page, ...katalogSahifasi(katalog, q, page) });
  return <details className="text-[11px] text-text-dim">
    <summary>{t('Boshqa normani katalogdan qidirish')}</summary>
    <div className="mt-1 flex gap-1">
      <input aria-label={t('Norma kodi yoki nomi')} className="input h-7 flex-1" value={query} onChange={e => setQuery(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); search(query, 0); } }} />
      <button type="button" className="fz-btn fz-btn--sm" onClick={() => search(query, 0)}>{t('Qidirish')}</button>
    </div>
    {result && <div className="space-y-1">
      <p>{result.manoBoyicha ? t('Aynan mos yozuv yo‘q — ma’no bo‘yicha eng yaqin ishlar') : <>{t('Topildi')}: {result.total}</>} · {t('Sahifa')}: {result.page + 1}</p>
      {result.rows.map(n => <button key={n.id} type="button" className="block w-full rounded border border-border p-1 text-left" onClick={() => onPick(n)}>
        {n.kod} · {n.nom} · {n.birlik ?? '—'}
      </button>)}
      <div className="flex gap-1">
        <button type="button" className="fz-btn fz-btn--sm" disabled={result.page === 0} onClick={() => search(result.query, result.page - 1)}>{t('Oldingi')}</button>
        <button type="button" className="fz-btn fz-btn--sm" disabled={!result.hasNext} onClick={() => search(result.query, result.page + 1)}>{t('Keyingi')}</button>
      </div>
    </div>}
  </details>;
}
