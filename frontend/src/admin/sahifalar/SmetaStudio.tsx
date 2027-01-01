/**
 * Smeta studiyasi — ikki yoki uch panelli professional smeta ish joyi.
 * Chap: platforma normativ katalogi (nomli daraxt, qidiruv, ish va resurslar).
 * Markaz: smeta jadvali. O'ng: tanlangan ish, koeffitsient, resurs, AI va kalkulyator.
 * Barcha o'zgarish yagona buyruq qatlami (lib/smeta-studio/commands) orqali; chat ham shuni ishlatadi.
 * Hozircha qoralama: brauzerda tiklanadi, canonical saqlash alohida server buyrug'i bilan.
 */
import { useHotkeys } from '../../lib/hotkeys/useHotkeys';
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { t } from '../../i18n/til';
import { RemoteNormCatalog } from '../../lib/catalog-extraction/norm-remote';
import { NormLibraryCatalog, type StudioNormCatalog } from '../../lib/catalog-extraction/norm-library';
import type { NormWork } from '../../lib/catalog-extraction/norm-catalog';
import type { NormDetail } from '../../lib/catalog-extraction/norm-remote';
import { emptyDoc } from '../../lib/smeta-studio/model';
import { dispatch, historyOf, redo, undo, type History, type StudioCommand } from '../../lib/smeta-studio/commands';
import { calcDoc } from '../../lib/smeta-studio/calc';
import { bepulNarxNusxa } from '../../lib/smeta-studio/narx-rejim';
import { snapshotWork, catalogueBasis } from '../../lib/smeta-studio/catalog-bridge';
import { loadLastDraft, saveDraft } from '../../lib/smeta-studio/draft-store';
import { WorkspaceReview } from '../../components/smeta-studio-workspace/WorkspaceReview';
import { WorkSheet } from '../../components/smeta-studio-workspace/WorkSheet';
import { QuantityWorkbench } from '../../components/smeta-studio-workspace/QuantityWorkbench';
import { StudioInspector, type InspectorTab } from '../../components/smeta-studio-workspace/StudioInspector';
import { StudioCommandMenu, studioAmallar, type DeskAction } from '../../components/smeta-studio-workspace/StudioCommandMenu';
import { useYordamchiSahifaAmallari } from '../../lib/yordamchi/sahifa-amal-store';
import { StudioSections } from '../../components/smeta-studio-workspace/StudioSections';
import '../../components/smeta-studio-workspace/studio-desk.css';
import { CloudDrafts } from '../../components/smeta-studio-workspace/CloudDrafts';
import { DocumentCenter } from '../../components/smeta-studio-workspace/DocumentCenter';
import { ObjectBinding } from '../../components/smeta-studio-workspace/ObjectBinding';
import { ObyektTanlovKartasi } from '../../components/smeta-studio-workspace/ObyektTanlovKartasi';
import { listLibraryDrafts, readLibraryDraft, writeLibraryDraft, type DraftSummary, type DraftAction } from '../../lib/smeta-studio/draft-library';
import type { EstimateDoc } from '../../lib/smeta-studio/model';
import { saveToServer } from '../../lib/smeta-studio/server-save';
import { SmetaDocumentPanel } from '../../components/smeta-studio-pro/SmetaDocumentPanel';
import { studioPanelLabels } from '../../components/smeta-studio-pro/studioPanelLabels';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { withPriceMemory } from '../../lib/smeta-studio/price-memory';
import { narxKatalogi, type PriceCatalog } from '../../lib/narx-katalog/price-remote';
import { indeksniTayyorla } from '../../lib/smeta-studio/resource-match';
import { HUDUD_KALIT, hududTanlovKalit, lsGet, lsSet, obyektHududiStandart, unitTextOf } from './studio-sozlama';
import { obyektHududOl } from '../../api/t2-narx-dalil';
import { KoeffitsientlarPaneli, NarxlashBosqichi, ResBosqichi } from './StudioBosqichlar';
import { MateriallarPaneli } from './StudioMateriallar';
import { SmetaAiChat } from './SmetaAiChat';
import { ShnkQidiruv } from './ShnkQidiruv';
import { KatalogPanel } from './NormKatalogPanel';
import { useStudioKontekst } from '../../lib/jarvis/useStudioKontekst';
import { Undo2, Redo2, Search, TriangleAlert, CircleCheck, Plus } from 'lucide-react';
import { SummaJuft } from '../../umumiy/ui/SummaJuft';
import { FmtN } from '../../lib/format';
import { DraftAnatomy } from '../../components/smeta-studio-workspace/DraftAnatomy';
import { qoralamaKesimi } from '../../components/smeta-studio-workspace/draft-kesim';

/** Faqat ochilganda yuklanadi: Excel / Word / PDF o‘quvchi asosiy paketni og‘irlashtirmaydi. */
const IshlarRoyxati = lazy(() => import('../../components/smeta-studio-workspace/IshlarRoyxati'));
const BOSQICH_KALIT = 'smeta-studio:bosqich';
const ACTIVE_DRAFT_KEY = 'smeta-studio:active-draft-v2';
type Bosqich = 'lrv' | 'narx' | 'res';

const uid = () => crypto.randomUUID();

const XATOLAR: Record<string, string> = {
  QUANTITY_INVALID: 'Hajm noto‘g‘ri: musbat son kiriting (masalan 4 yoki 4,5).',
  BASIS_INVALID: 'Normaning hisob asosi noto‘g‘ri.',
  BASIS_EVIDENCE_REQUIRED: 'Hisob asosi uchun dalil (hujjat/band) kiriting.',
  PRICE_INVALID: 'Narx noto‘g‘ri: musbat son kiriting.',
  PRICE_EVIDENCE_REQUIRED: 'Narx manbasini (hujjat, sana) kiriting.',
  SECTION_NAME_REQUIRED: 'Bo‘lim nomini kiriting.',
  SECTION_NOT_EMPTY: 'Bo‘limda ish yoki podrazdel bor — avval ularni ko‘chiring yoki o‘chiring.',
  SECTION_DEPTH_LIMIT: 'Bo‘limlar 12 darajadan chuqur bo‘lmaydi.',
  SECTION_CYCLE: 'Bo‘limni o‘z ichidagi podrazdelga ko‘chirib bo‘lmaydi.',
  WORK_AMBIGUOUS: 'Bir shifrga ikki ish yozuvi mos keladi — bu ish hisobga qo‘shilmaydi.',
  RECIPE_LIMIT_REVIEW_REQUIRED: 'Ishda 1000 dan ortiq resurs — alohida ko‘rib chiqish kerak.',
  CONVERSION_EVIDENCE_REQUIRED: 'Birlik o‘tkazish koeffitsienti uchun dalil kiriting.',
  SUBSTITUTION_REASON_REQUIRED: 'Almashtirish sababini kiriting.',
  TARGET_REQUIRED: 'O‘ng tomonda ish qo‘shiladigan bo‘limni tanlang yoki yarating.',
};
const xatoMatni = (e: unknown) => { const c = e instanceof Error ? e.message : String(e); return t(XATOLAR[c] ?? 'Amal bajarilmadi. Kiritilgan qiymatlarni tekshiring.'); };
export default function SmetaStudio() {
  const [katalog, setKatalog] = useState<StudioNormCatalog | null>(null);
  const [catalogSource, setCatalogSource] = useState<'legacy' | 'library'>(() => lsGet('studio:catalog-source') === 'legacy' ? 'legacy' : 'library');
  const catalogSession = useRef(0);
  const aiSession = catalogSession.current;
  const [katalogHolat, setKatalogHolat] = useState<'yuklanmoqda' | 'tayyor' | 'yoq' | 'xato'>('yuklanmoqda');
  const [hist, setHist] = useState<History>(() => historyOf(emptyDoc(uid())));
  const [tiklandi, setTiklandi] = useState(false);
  const [xato, setXato] = useState('');
  const [lastAction,setLastAction]=useState('');
  const [nishon, setNishon] = useState<string | null>(null);
  const restored = useRef(false);
  const [yuklandi, setYuklandi] = useState(false);
  const { joriyId } = useKompaniya();
  const currentCompany=useRef(joriyId); currentCompany.current=joriyId;
  const [serverVersiya, setServerVersiya] = useState(0);
  const [panels,setPanels]=useState<2|3>(()=>lsGet('studio:panels')==='2' ? 2 : 3);
  const [commandOpen,setCommandOpen]=useState(false);
  const [advanced,setAdvanced]=useState(()=>lsGet('studio:advanced')==='1');
  const [inspectorOpen,setInspectorOpen]=useState(false);
  const [catalogOpen,setCatalogOpen]=useState(false);
  const [royxat,setRoyxat]=useState<{fayl:File|null}|null>(null);
  const aiPanel=useRef<HTMLElement>(null);
  function focusAi(){aiPanel.current?.querySelector('textarea')?.focus();}
  function toggleAdvanced(){const next=!advanced;setAdvanced(next);lsSet('studio:advanced',next ? '1' : '0');}

  const [leftWidth,setLeftWidth]=useState(()=>Math.max(210,Math.min(340,Number(lsGet('studio:left-width')) || 250))),[rightWidth,setRightWidth]=useState(()=>Math.max(310,Math.min(470,Number(lsGet('studio:right-width')) || 350)));
  useEffect(()=>{lsSet('studio:panels',String(panels));lsSet('studio:left-width',String(leftWidth));lsSet('studio:right-width',String(rightWidth));},[panels,leftWidth,rightWidth]);
  const [inspectorTab,setInspectorTab]=useState<InspectorTab>('work');
  const [reviewOpen, setReviewOpen] = useState(false);
  const [workspaceView,setWorkspaceView]=useState<'overview'|'editor'|'calculator'|'normativ'>('editor');
  const [worksheet,setWorksheet]=useState(true);
  const [cloudOpen,setCloudOpen]=useState(false);
  const [autoSave,setAutoSave]=useState<{company:number;draft:string}|null>(null);
  const serverBusy=useRef(false);
  const lastServerSave=useRef<{company:number;draft:string;snapshot:EstimateDoc}|null>(null);
  const [focusWorkId, setFocusWorkId] = useState<string | null>(null);
  const [revealToken,setRevealToken]=useState(0);
  const draftActionLock=useRef(false);
  const [draftBusy,setDraftBusy]=useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [drafts, setDrafts] = useState<DraftSummary[]>([]);
  const [localStatus, setLocalStatus] = useState<'saving' | 'saved' | 'error' | 'conflict' | ''>('');
  const localVersions = useRef(new Map<string, number>());
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const currentDraft = useRef<{id:string;edits:number;snapshot:EstimateDoc|null}>({ id: '', edits: 0, snapshot:null });
  const [saqlash, setSaqlash] = useState<{ holat: 'tayyor' | 'saqlanmoqda' | 'saqlandi' | 'xato'; matn: string; edits: number | null }>({ holat: 'tayyor', matn: '', edits: null });
  const pendingOp = useRef<{ id: string; edits: number; draftId: string; snapshot:EstimateDoc } | null>(null);
  const doc = hist.present;
  const saveAction=useRef(serverga);saveAction.current=serverga;
  currentDraft.current = { id: doc.draftId, edits: doc.edits, snapshot:doc };
  const hisob = useMemo(() => calcDoc(doc), [doc]);  const [narxKat, setNarxKat] = useState<PriceCatalog | null>(null);
  // The AI estimator is the default entry: describe the work in words; the catalogue stays one click away.
  const [hudud, setHududState] = useState<string>(() => lsGet(HUDUD_KALIT) ?? '');
  const [hududObyektdan, setHududObyektdan] = useState(false);
 /* Foydalanuvchi tanlovi (yoki AI agent) shu qoralama uchun eslab qolinadi; obyekt hududi esa faqat standart qiymat. */
 const setHudud = (v: string) => { setHududState(v); lsSet(HUDUD_KALIT, v); lsSet(hududTanlovKalit(doc.draftId), '1'); setHududObyektdan(false); };
 const docNow = useRef(doc); docNow.current = doc;
 const hududNomi = useMemo(() => { if (!hudud || !narxKat) return null; const i = narxKat.dict.hududKalit.indexOf(hudud); return i >= 0 ? narxKat.dict.hudud[i] : null; }, [hudud, narxKat]);
 useEffect(() => {
  const objectId = doc.context.objectId; setHududObyektdan(false);
  if (!objectId || !narxKat || lsGet(hududTanlovKalit(doc.draftId))) return undefined;
  let alive = true;
  void obyektHududOl(objectId).then(r => {
   if (!alive) return;
   const known = new Set(narxKat.dict.hududKalit.filter((k): k is string => !!k));
   const hasPrices = Object.values(docNow.current.occurrences).some(o => Object.values(o.overrides).some(ov => ov?.price));
   const pick = obyektHududiStandart({ objectHudud: r?.hudud, known, chosenForDraft: !!lsGet(hududTanlovKalit(doc.draftId)), hasPrices });
   if (pick) { setHududState(pick); setHududObyektdan(true); }
  }).catch(() => {});
  return () => { alive = false; };
 }, [doc.context.objectId, doc.draftId, narxKat]);
  const unitText = useMemo(() => unitTextOf(katalog), [katalog]);
  const qKesim = useMemo(() => qoralamaKesimi(doc, hisob, unitText), [doc, hisob, unitText]);
  useStudioKontekst(doc, hisob, unitText, joriyId ?? null);
  // Owner workflow (2026-10-13): build the LRV first, then go to pricing (rates + sourced prices), then the RES.
  const [bosqich, setBosqichState] = useState<Bosqich>('lrv');
  const [openedViews,setOpenedViews]=useState<Bosqich[]>([]);
  const setBosqich = (b: Bosqich) => { setWorkspaceView('editor'); setOpenedViews(old=>old.includes(b) ? old : [...old,b]); setReviewOpen(false); setBosqichState(b); lsSet(BOSQICH_KALIT, b); };
  const ishlarSoni = Object.keys(doc.occurrences).length;
  const hajmsiz = Object.values(doc.occurrences).filter(o => o.quantity == null).length;
  // Warm the price matcher index in the background while the user works on the LRV — pricing then starts at once.
  useEffect(() => { let alive = true; narxKatalogi().then(c => { if (alive) setNarxKat(c); void indeksniTayyorla(c.matchView()); }).catch(() => {}); return () => { alive = false; }; }, []);
  // One local draft per browser: a second open studio tab would overwrite it (seen in a real run) — say so plainly.
  const [boshqaTab, setBoshqaTab] = useState(false);
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel('smeta-studio-tab');
    const men = Math.random().toString(36).slice(2);
    ch.onmessage = (e: MessageEvent<{ tur: string; kim: string }>) => {
      if (!e.data || e.data.kim === men) return;
      setBoshqaTab(true);
      if (e.data.tur === 'salom') ch.postMessage({ tur: 'shu-yerda', kim: men });
    };
    ch.postMessage({ tur: 'salom', kim: men });
    return () => ch.close();
  }, []);

  function activeDraft(companyId:number | null,draftId:string) {
    try { sessionStorage.setItem(ACTIVE_DRAFT_KEY,JSON.stringify({companyId,draftId})); } catch { /* library remains recoverable if session storage is unavailable */ }
  }
  async function restoreForTab() {
    try {
      const pointer=JSON.parse(sessionStorage.getItem(ACTIVE_DRAFT_KEY) ?? 'null');
      if (pointer && typeof pointer.draftId==='string' && (pointer.companyId===null || Number.isSafeInteger(pointer.companyId))) {
        const saved=await readLibraryDraft(pointer.companyId,pointer.draftId);
        if (saved) return {doc:saved.doc,serverVersion:saved.serverVersion};
      }
    } catch { /* fall back to the legacy recovery pointer */ }
    return loadLastDraft();
  }
  useEffect(() => {
    let alive = true;
    setKatalog(null);
    setKatalogHolat('yuklanmoqda');
    (catalogSource === 'legacy' ? RemoteNormCatalog.open() : NormLibraryCatalog.open()).then(c => { if (alive) { setKatalog(c); setKatalogHolat('tayyor'); } })
      .catch(e => { if (alive) setKatalogHolat(e instanceof Error && e.message === 'NORM_CATALOG_NOT_FOUND' ? 'yoq' : 'xato'); });
    return () => { alive = false; };
  }, [catalogSource]);
  useEffect(() => {
    let alive = true;
    restoreForTab().then(async d => {
      if (!alive || restored.current) return;
      restored.current = true;
      // An empty draft is restored too: its id keys the AI conversation, which must survive a reload before the first work.
      if (d) {
        const scope = d.doc.context.companyId ?? joriyId ?? null;
        try { const saved=await readLibraryDraft(scope,d.doc.draftId); localVersions.current.set(`${scope}:${d.doc.draftId}`,saved?.revision ?? 0); if (saved) d={doc:saved.doc,serverVersion:saved.serverVersion}; } catch { /* legacy recovery remains available */ }
        if (!alive) return;
        const bor = !!(d.doc.rootOrder.length || Object.keys(d.doc.occurrences).length);
        const restoredDoc=d.doc;
        setHist(historyOf(restoredDoc)); setTiklandi(bor); setServerVersiya(d.serverVersion);
        setNishon(restoredDoc.rootOrder.find(id => restoredDoc.sections[id]) ?? null);
      }
      setYuklandi(true);
    });
    return () => { alive = false; };
  }, []);
  // Saved as soon as the stored draft is read — a brand-new draft too (its id keys the AI conversation across reloads).
  useEffect(() => {
    if (!yuklandi) return;
    setLocalStatus('saving');
    const timer = setTimeout(() => { void persistDraft(doc, serverVersiya); }, 600);
    return () => clearTimeout(timer);
  }, [doc, serverVersiya, yuklandi]);
  useEffect(()=>{
    if(!autoSave || autoSave.company!==joriyId || autoSave.draft!==doc.draftId || (!doc.rootOrder.length && serverVersiya===0) || (doc.context.companyId!=null && doc.context.companyId!==joriyId))return;
    const saved=lastServerSave.current;
    if(saved?.company===joriyId && saved.draft===doc.draftId && saved.snapshot===doc)return;
    let stopped=false;
    let timer:ReturnType<typeof setTimeout>;
    const flush=()=>{
      if(stopped)return;
      // Keep the queued edit until the in-flight request settles; do not drop it
      // merely because its debounce expired while a request was pending.
      if(serverBusy.current){timer=setTimeout(flush,250);return;}
      void saveAction.current();
    };
    timer=setTimeout(flush,4000);
    return()=>{stopped=true;clearTimeout(timer);};
  },[autoSave,doc,joriyId,serverVersiya]);
  // Yagona klaviatura moduli (lib/hotkeys, «?» yordam): buyruqlar paneli, bekor qilish / qaytarish.
  useHotkeys('studio', t('Smeta Studio'), [
    { id: 'studio.undo', keys: 'ctrl+z', nom: t('Bekor qilish'), run: () => { setHist(h => undo(h)); } },
    { id: 'studio.redo', keys: ['ctrl+shift+z', 'ctrl+y'], nom: t('Qaytarish'), run: () => { setHist(h => redo(h)); } },
  ]);
  /* Ctrl+K — yagona yordamchi (Jarvis). Studio buyruqlari unga reestr orqali beriladi: «katalogdan ish qo'sh», «smetani tekshir», «serverga saqla»… */
  useYordamchiSahifaAmallari([
    ...studioAmallar().map((a) => ({ id: `studio.${a.id}`, nom: a.label, tasdiq: a.id === 'save', run: () => deskAction(a.id) })),
    { id: 'studio.panel', nom: t('Tez amallar va ishlar'), kalitlar: [t('ish qidirish')], run: () => setCommandOpen(true) },
  ]);
  function run(cmd: StudioCommand): boolean {
    try { setHist(h => dispatch(h, cmd)); setXato(''); return true; }
    catch (e) { setXato(xatoMatni(e)); return false; }
  }
  /** Validate synchronously against the current document so errors surface immediately. */
  function amal(cmd: StudioCommand): boolean {
    try { dispatch(hist, cmd); } catch (e) { setXato(xatoMatni(e)); return false; }
    const ok=run(cmd);
    if(ok) {
      const titles:Partial<Record<StudioCommand['type'],string>>={SET_QUANTITY:'Hajm yangilandi',ADD_OCCURRENCE:'Ish qo‘shildi',REMOVE_OCCURRENCE:'Ish olib tashlandi',ADD_SECTION:'Bo‘lim yaratildi',SET_PRICE:'Narx yangilandi',BATCH:'Guruh amali bajarildi',SET_CONTEXT:'Smeta ma’lumoti yangilandi'};
      setLastAction(t(titles[cmd.type] ?? 'O‘zgarish qo‘llandi'));
    }
    return ok;
  }
  function persistDraft(snapshot: EstimateDoc, version: number): Promise<boolean> {
    const companyId=snapshot.context.companyId ?? joriyId ?? null;
    const versionKey=`${companyId}:${snapshot.draftId}`;
    const result=saveQueue.current.then(async()=>{
      if (currentDraft.current.id===snapshot.draftId) setLocalStatus('saving');
      if (!localVersions.current.has(versionKey)) {
        const old=await readLibraryDraft(companyId,snapshot.draftId);
        if (old && JSON.stringify(old.doc)!==JSON.stringify(snapshot)) throw new Error('LOCAL_VERSION_CONFLICT');
        localVersions.current.set(versionKey,old?.revision ?? 0);
      }
      const saved=await writeLibraryDraft(companyId,snapshot,version,localVersions.current.get(versionKey)!);
      localVersions.current.set(versionKey,saved.revision);
      const isCurrent=currentDraft.current.id===snapshot.draftId;
      if (isCurrent) activeDraft(companyId,snapshot.draftId);
      const last=isCurrent ? await saveDraft(snapshot,version) : true;
      if (currentDraft.current.id===snapshot.draftId && currentDraft.current.snapshot===snapshot) setLocalStatus(saved.indexed!==false && last ? 'saved' : 'error');
      return saved.indexed!==false && last;
    }).catch(e=>{
      if (currentDraft.current.id===snapshot.draftId) setLocalStatus(e instanceof Error && e.message==='LOCAL_VERSION_CONFLICT' ? 'conflict' : 'error');
      return false;
    });
    saveQueue.current=result.then(()=>undefined);
    return result;
  }
  async function draftAction(action: DraftAction) {
    if (draftActionLock.current || saqlash.holat==='saqlanmoqda') return;
    draftActionLock.current=true;setDraftBusy(true);
    try { await action(); } finally { draftActionLock.current=false;setDraftBusy(false); }
  }
  function yangiQoralama() { return draftAction(async()=>{
    if (!await persistDraft(doc,serverVersiya)) return;
    const fresh=emptyDoc(uid()); fresh.context.companyId=joriyId ?? null;
    if (!await persistDraft(fresh,0)) {setLocalStatus('error');return;}
    activeDraft(fresh.context.companyId,fresh.draftId);
    setHist(historyOf(fresh)); setNishon(null); setTiklandi(false); setServerVersiya(0); pendingOp.current=null;
    setFocusWorkId(null); setLibraryOpen(false); setOpenedViews(['lrv']); setBosqich('lrv'); setLocalStatus('');
    setSaqlash({holat:'tayyor',matn:'',edits:null});
  }); }
  function kutubxona() { return draftAction(async()=>{
    await persistDraft(doc,serverVersiya);
    try { setDrafts(await listLibraryDrafts(joriyId ?? null)); setLibraryOpen(true); }
    catch { setLocalStatus('error'); }
  }); }
  function qoralamaOch(id: string) { return draftAction(async()=>{
    if (!await persistDraft(doc,serverVersiya)) return;
    try {
      const saved=await readLibraryDraft(joriyId ?? null,id);
      if (!saved) { setLocalStatus('error'); return; }
      localVersions.current.set(`${saved.companyId}:${id}`,saved.revision);
      activeDraft(saved.companyId,id);
      setHist(historyOf(saved.doc)); setServerVersiya(saved.serverVersion); pendingOp.current=null;
      setNishon(saved.doc.rootOrder.find(id=>saved.doc.sections[id]) ?? null); setFocusWorkId(null); setLibraryOpen(false); setTiklandi(true); setOpenedViews(['lrv']); setBosqich('lrv');
      setSaqlash({holat:'tayyor',matn:'',edits:null}); setLocalStatus('saved');
    } catch { setLocalStatus('error'); }
  }); }
  function qoralamaNusxa() { return draftAction(async()=>{
    const snapshot={...doc,draftId:uid()};
    if (!await persistDraft(snapshot,0)) {setLocalStatus('error');return;}
    bepulNarxNusxa(doc.draftId,snapshot.draftId);
    activeDraft(snapshot.context.companyId ?? joriyId ?? null,snapshot.draftId);
    setHist(historyOf(snapshot)); setServerVersiya(0); pendingOp.current=null; setLocalStatus('saved');
  }); }
  async function serverga() {
    if(serverBusy.current)return;
    if (joriyId == null) { setSaqlash({ holat: 'xato', matn: t('Avval yuqorida kompaniyani tanlang.'), edits: null }); return; }
    if(doc.context.companyId!=null && doc.context.companyId!==joriyId){setSaqlash({holat:'xato',matn:t('Bu qoralama boshqa kompaniyaga bog‘langan. Avval o‘sha kompaniyani tanlang.'),edits:null});return;}
    serverBusy.current=true;
    // Same logical save (same draft + same edit state) keeps its operation_id across retries.
    if (!pendingOp.current || pendingOp.current.snapshot !== doc || pendingOp.current.draftId !== doc.draftId) pendingOp.current = { id: uid(), edits: doc.edits, draftId: doc.draftId, snapshot:doc };
    setSaqlash({ holat: 'saqlanmoqda', matn: t('Saqlanmoqda...'), edits: null });
    const r = await saveToServer({ kompaniyaId: joriyId, obyektId: doc.context.objectId, doc, expectedVersion: serverVersiya, operationId: pendingOp.current.id });
    serverBusy.current=false;
    if (currentDraft.current.id!==doc.draftId || currentCompany.current!==joriyId) { setSaqlash({holat:'xato',matn:t('Saqlash davomida kompaniya yoki qoralama almashdi. Joriy versiya o‘zgartirilmadi.'),edits:null}); return; }
    if (r.ok) { pendingOp.current = null; lastServerSave.current={company:joriyId,draft:doc.draftId,snapshot:doc}; setServerVersiya(r.versiya); setSaqlash({ holat: 'saqlandi', matn: t('Serverga saqlandi (versiya {v}).', { v: r.versiya }), edits: doc.edits }); return; }
    if (r.code !== 'NETWORK') pendingOp.current = null;
    if(r.code==='VERSION_CONFLICT')setAutoSave(null);
    const matn = r.code === 'VERSION_CONFLICT' ? t('Bu qoralamani boshqa oyna yoki foydalanuvchi o‘zgartirgan (server versiyasi {v}). Ustidan yozilmadi.', { v: 'versiya' in r ? r.versiya ?? '—' : '—' })
      : r.code === 'NETWORK' ? t('Tarmoq xatosi — qayta bosing, saqlash takrorlanmaydi.')
      : r.code === 'FORBIDDEN' ? t('Bu kompaniyaga yozish huquqi yo‘q.')
      : r.code === 'AUTH_REQUIRED' ? t('Sessiya tugagan — qayta kiring.')
      : t('Server saqlash hali faollashtirilmagan yoki xato berdi. Qoralama brauzerda saqlanib turibdi.');
    setSaqlash({ holat: 'xato', matn, edits: null });
  }

  function openWork(id:string) {setCatalogOpen(false);setInspectorTab('work');setInspectorOpen(true);setFocusWorkId(id);setRevealToken(v=>v+1);}
  /** Klaviatura bilan qatorlar orasida yurish: faqat tanlaydi, katalogni yopmaydi va inspektorni ochmaydi. */
  function selectWork(id:string) {setFocusWorkId(id);}
  /** Katalog ishini smetaga qo‘shishning YAGONA yo‘li (KatalogPanel va tezkor kiritish): yangi qator id si yoki null. */
  function addCatalogWork(work:NormWork,detail:NormDetail,quantity:string):string|null {
    if(!katalog)return null;
    try {
              if (!detail.recipeCount) throw new Error('Resurs retsepti yo‘q — ishni smetaga qo‘shib bo‘lmaydi.');
              const tableLabel = katalog.tableLabel(work.id);
              const snap = snapshotWork(katalog, detail.work.id, katalog.manifest.revision, tableLabel);
              const target=nishon && doc.sections[nishon] ? nishon : doc.rootOrder.find(id=>doc.sections[id]) ?? null;
              const sectionId=target ?? uid();
              const newId=uid();
              const add:StudioCommand={ type: 'ADD_OCCURRENCE', occurrenceId: newId, sectionId, source: snap.source, recipe: snap.recipe,
                quantity: quantity.trim() || null, basis: catalogueBasis(katalog, work.unitCode) };
              const plain:StudioCommand=target ? add : {type:'BATCH',label:t('Birinchi ishni qo‘shish'),commands:[{type:'ADD_SECTION',sectionId,parentId:null,name:t('Asosiy ishlar')},add]};
              /* Narx xotirasi: shu smetada bir xil resursga allaqachon tanlangan narx bir qadamda qo‘yiladi. */
              const mem=withPriceMemory(doc,plain,[newId],t('Ish qo‘shildi'));
              const ok=amal(mem.command);
              if(ok && mem.applied) setLastAction(t('Narx: shu smetadan — {n} ta resurs',{n:mem.applied}));
              else if(ok && mem.conflicts) setLastAction(t('Ba’zi resurslarda ikki xil narx bor — Narxlash bo‘limida tanlang.'));
              if(ok) {setNishon(sectionId);setBosqich('lrv');}
              return ok ? newId : null;
    } catch (e) { setXato(xatoMatni(e)); return null; }
  }
  const addWorkRef=useRef(addCatalogWork);addWorkRef.current=addCatalogWork;
  /** Tezkor kiritish: resurslarni yuklab, so‘ng eng yangi holat bilan qo‘shadi (await oralig‘ida holat eskirmasin). */
  async function quickAdd(work:NormWork) {
    if(!katalog)return null;
    await katalog.load(work.id);
    return addWorkRef.current(work,katalog.detail(work.id,0),'');
  }
  const selectedWorkId=focusWorkId && doc.occurrences[focusWorkId] ? focusWorkId : Object.values(doc.occurrences)[0]?.id ?? null;
  function deskAction(action:DeskAction) {
    if(action==='save'){void serverga();return;}
    if(action==='catalog'){setCatalogOpen(true);setInspectorOpen(false);setPanels(3);setBosqich('lrv');return;}
    if(action==='royxat'){setRoyxat({fayl:null});return;}
    if(action==='review'){setReviewOpen(true);setWorkspaceView('editor');return;}
    if(action==='ai'){focusAi();return;}
    setInspectorOpen(true);setInspectorTab(action);
  }
  async function openCloud(docFromServer:EstimateDoc,version:number) {
    const requestedCompany=joriyId;
    const sameDraft=()=>currentDraft.current.id===doc.draftId && currentDraft.current.snapshot===doc;
    if(requestedCompany==null || currentCompany.current!==requestedCompany || !sameDraft()) return;
    await draftAction(async()=>{
      if(!await persistDraft(doc,serverVersiya)) return;
      if(currentCompany.current!==requestedCompany || !sameDraft()) return;
      const local=await readLibraryDraft(requestedCompany,docFromServer.draftId);
      if(local && JSON.stringify(local.doc)!==JSON.stringify(docFromServer)) {
        const backup={...local.doc,draftId:uid()};
        if(!await persistDraft(backup,0)) return;
        bepulNarxNusxa(local.doc.draftId,backup.draftId);
      }
      if(currentCompany.current!==requestedCompany || !sameDraft())return;
      localVersions.current.set(`${requestedCompany}:${docFromServer.draftId}`,local?.revision ?? 0);
      const restoredDoc={...docFromServer,context:{...docFromServer.context,companyId:requestedCompany}};
      if(!await persistDraft(restoredDoc,version))return;
      if(currentCompany.current!==requestedCompany || !sameDraft())return;
      activeDraft(requestedCompany,restoredDoc.draftId);
      lastServerSave.current={company:requestedCompany,draft:restoredDoc.draftId,snapshot:restoredDoc};
      setHist(historyOf(restoredDoc));setServerVersiya(version);pendingOp.current=null;setNishon(restoredDoc.rootOrder[0] ?? null);setFocusWorkId(null);setCloudOpen(false);setWorkspaceView('editor');setSaqlash({holat:'tayyor',matn:'',edits:null});
    });
  }
  const jamiSon = ishlarSoni ? Number(hisob.total.amount ?? hisob.total.knownAmount) : null;
  const jamiBlok = doc.context.objectId ? <SummaJuft obyektId={doc.context.objectId} ustamasiz={jamiSon} katKesim={qKesim.kesim} kompaniyaId={joriyId ?? null} />
    : <span className="studio-total__plain"><span><b>{jamiSon == null ? '—' : <FmtN val={jamiSon} />}</b><em>{doc.currency}</em></span><small>{t('ustama: obyekt bog‘lanmagan')}</small></span>;
  const serverText = serverVersiya === 0 ? { tur: 'fz-stamp--draft', matn: t('Serverga saqlanmagan') }
    : lastServerSave.current?.snapshot === doc ? { tur: 'fz-stamp--ok', matn: t('Serverda: v{n}', { n: serverVersiya }) } : { tur: 'fz-stamp--info', matn: t('Server versiyasi: v{n}', { n: serverVersiya }) };
  return <div className="studio-desk" data-simple={!advanced} data-inspecting={inspectorOpen}>
    <KoeffitsientlarPaneli doc={doc} command={amal} kompaniyaId={joriyId ?? null} agentOnly/>
    <header className="studio-desk-header">
      <div className="studio-brand"><span className="studio-brand-icon" aria-hidden="true" />
        <div><h1 className="fz-pagehead__title">{t('Smeta Studio')}</h1><p className="studio-doc-title"><strong>{doc.context.title || t('Yangi smeta')}</strong><span className="fz-stamp fz-stamp--draft">{t('Qoralama')}</span>{hududNomi && <button type="button" className="fz-stamp" title={t('Narx hududi — o‘zgartirish uchun bosing')} onClick={()=>setBosqich('narx')}>{t('Hudud')}: {hududNomi}{hududObyektdan ? ` · ${t('obyektdan')}` : ''}</button>}</p></div></div>
      <div className="studio-desk-actions">
        <button className="fz-btn fz-btn--sm" aria-label={t('Bekor qilish')} disabled={!hist.past.length} onClick={()=>setHist(undo)} title={t('Ctrl+Z')}><Undo2 aria-hidden="true"/> {t('Bekor qilish')}</button>
        <button className="fz-btn fz-btn--sm" aria-label={t('Qaytarish')} disabled={!hist.future.length} onClick={()=>setHist(redo)} title={t('Ctrl+Y')}><Redo2 aria-hidden="true"/> {t('Qaytarish')}</button>
        <button className="fz-btn fz-btn--sm" onClick={focusAi}>{t('Smetachi AI')}</button>
        <details className="studio-popover"><summary className="fz-btn fz-btn--sm">{t('Fayl')} ▾</summary><div>
          <button className="fz-btn fz-btn--sm" disabled={draftBusy || saqlash.holat==='saqlanmoqda'} onClick={()=>void yangiQoralama()}>{t('Yangi qoralama')}</button>
          <button className="fz-btn fz-btn--sm" disabled={draftBusy} onClick={()=>void kutubxona()}>{t('Saqlangan qoralamalar')}</button>
          <button className="fz-btn fz-btn--sm" onClick={()=>setCloudOpen(v=>!v)}>{t('Serverdagi smetalar')}</button>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" disabled={!joriyId || (doc.context.companyId!=null && doc.context.companyId!==joriyId)} checked={autoSave?.draft===doc.draftId && autoSave.company===joriyId} onChange={e=>setAutoSave(e.target.checked && joriyId ? {company:joriyId,draft:doc.draftId} : null)}/>{t('Serverga avtomatik saqlash')}</label>
        </div></details>
        <button className="fz-btn fz-btn--sm fz-btn--primary" disabled={draftBusy || saqlash.holat==='saqlanmoqda' || (!doc.rootOrder.length && serverVersiya===0)} onClick={()=>void serverga()}>{saqlash.holat==='saqlanmoqda' ? t('Saqlanmoqda…') : t('Serverga saqlash')}</button>
      </div>
    </header>
    <div className="studio-notices">
    {saqlash.matn && <p role={saqlash.holat === 'xato' ? 'alert' : 'status'} className={`fz-note ${saqlash.holat === 'xato' ? 'fz-note--danger' : 'fz-note--info'}`}>{saqlash.holat === 'xato' ? <TriangleAlert aria-hidden="true"/> : <CircleCheck aria-hidden="true"/>}<span>{saqlash.matn}{saqlash.holat === 'saqlandi' && lastServerSave.current?.snapshot !== doc ? ' ' + t('Keyin o‘zgarishlar bor — qayta saqlang.') : ''}</span></p>}
    {tiklandi && <p role="status" className="sr-only">{t('Oxirgi qoralama tiklandi.')}</p>}
    {boshqaTab && <p role="alert" className="fz-note fz-note--warn"><TriangleAlert aria-hidden="true"/><span>{t('Smeta studiyasi boshqa tabda ham ochilgan. Bir qoralama bo‘yicha konflikt chiqsa, o‘zgarishlarni nusxa sifatida saqlang.')}</span></p>}
    {xato && <p role="alert" className="fz-note fz-note--danger"><TriangleAlert aria-hidden="true"/><span>{xato}</span></p>}

    {(localStatus==='error' || localStatus==='conflict') && <p role="alert" className="fz-note fz-note--danger"><TriangleAlert aria-hidden="true"/><span>{localStatus==='conflict' ? t('Qoralama boshqa tabda o‘zgargan. Ustidan yozilmadi; o‘zgarishlarni nusxa sifatida saqlang.') : t('Qoralama qurilmada saqlanmadi. Hozirgi oynani yopmang; qayta urinib ko‘ring.')}</span></p>}
    {localStatus==='error' && <button type="button" className="fz-btn fz-btn--sm" disabled={draftBusy} onClick={()=>void persistDraft(doc,serverVersiya)}>{t('Qayta urinish')}</button>}
    {localStatus==='conflict' && <button type="button" className="fz-btn fz-btn--sm" onClick={()=>void qoralamaNusxa()}>{t('Qoralamani nusxa sifatida saqlash')}</button>}
    </div>

    {cloudOpen && <CloudDrafts key={joriyId} company={joriyId ?? null} onOpen={openCloud} onClose={()=>setCloudOpen(false)}/>}
    {libraryOpen && <section className="fz-card studio-library-card" aria-label={t('Saqlangan qoralamalar')}>
      <div className="fz-card__head"><h2 className="fz-card__title">{t('Saqlangan qoralamalar')}</h2><button type="button" className="fz-btn fz-btn--sm fz-btn--ghost" onClick={()=>setLibraryOpen(false)}>{t('Yopish')}</button></div>
      <p className="text-xs text-text-dim studio-card-note">{t('Bu qurilmadagi nusxalar. Serverga saqlash alohida bajariladi.')}</p>
      <ul className="max-h-64 overflow-auto studio-draft-list">{drafts.map(d=><li key={d.draftId} className="border-b border-border py-2 text-sm"><button type="button" className="text-left underline" disabled={draftBusy || saqlash.holat==='saqlanmoqda'} onClick={()=>void qoralamaOch(d.draftId)}>{d.title || d.objectLabel || t('Nomsiz smeta')}</button><span className="ml-2 text-xs text-text-dim">{t('{n} ta ish',{n:d.works})} · {new Date(d.savedAt).toLocaleString()}</span></li>)}</ul>
    </section>}

    {!doc.context.objectId && !ishlarSoni && joriyId != null && <ObyektTanlovKartasi kompaniyaId={joriyId}/>}
    <div className="studio-guided-bar">
      <div><strong>{t(!ishlarSoni ? 'Birinchi ishni qo‘shing' : hajmsiz ? 'Ishlarning hajmini kiriting' : 'Narxlarni tekshiring va hujjatni oling')}</strong>
      <p>{t(!ishlarSoni ? 'AI yordamchiga maqsadingizni yozing yoki katalogdan ish qo‘shing.' : hajmsiz ? 'Jadvaldagi Hajm kataklariga miqdor yoki formula yozing.' : 'Hajmlar kiritilgan. Narxlar bo‘limida yetishmayotgan narxlarni to‘ldiring, keyin Hujjatlarga o‘ting.')}</p>
      {!ishlarSoni && <p>{t('Tayyor ishlar ro‘yxatingiz (Excel, Word, PDF) bo‘lsa, uni AI’siz bir yo‘la smetaga aylantiring.')}</p>}</div>
      <button className="fz-btn fz-btn--sm" aria-pressed={advanced} onClick={toggleAdvanced}>{t(advanced ? 'Sodda ish joyi' : 'Batafsil ish joyi')}</button>
      <button className="fz-btn fz-btn--sm" onClick={()=>{setCatalogOpen(true);setPanels(3);setBosqich('lrv');}}>{t('Katalogdan ish qo‘shish')}</button>
      <button className="fz-btn fz-btn--sm" onClick={()=>setRoyxat({fayl:null})}>{t('Ishlar ro‘yxatini yuklash')}</button>
    </div>
    {advanced && <div className="studio-commandbar">
      <div className="studio-mode-buttons" aria-label={t('Panel tartibi')}><button aria-pressed={panels===2} onClick={()=>setPanels(2)}>{t('Katalogsiz')}</button><button aria-pressed={panels===3} onClick={()=>setPanels(3)}>{t('Katalog bilan')}</button></div>
      <button className="studio-quick-open" onClick={()=>setCommandOpen(true)}><Search aria-hidden="true"/>{t('Amal yoki ishni topish…')}<kbd className="fz-kbd">{t('Ctrl K')}</kbd></button>
      <div className="studio-hints" aria-label={t('Klaviatura yordami')}><span><kbd className="fz-kbd">{'Ctrl'}</kbd> <kbd className="fz-kbd">Z</kbd> {t('bekor')}</span><span><kbd className="fz-kbd">↑</kbd> <kbd className="fz-kbd">↓</kbd> {t('ish tanlash')}</span><span><kbd className="fz-kbd">↵</kbd> {t('hajmni saqlash')}</span></div>
      <div className="studio-resize"><label>{t('Katalog')} <input aria-label={t('Katalog paneli kengligi')} type="range" min="210" max="340" value={leftWidth} onChange={e=>setLeftWidth(Number(e.target.value))}/></label><label>{t('Nazoratchi')} <input aria-label={t('Nazorat paneli kengligi')} type="range" min="310" max="470" value={rightWidth} onChange={e=>setRightWidth(Number(e.target.value))}/></label></div>
    </div>}
    <div className="studio-columns" data-panels={panels} style={{'--studio-left':`${leftWidth}px`,'--studio-right':`${rightWidth}px`} as CSSProperties}>
      <section hidden={advanced ? panels===2 : !catalogOpen} aria-label={t('Normativ katalog')} className="studio-library studio-pane">
        <div className="studio-pane-title"><span className="studio-step">01</span><strong>{t('Katalog va bo‘limlar')}</strong>{!advanced && <button type="button" className="fz-btn fz-btn--sm" onClick={()=>setCatalogOpen(false)}>{t('Yopish')}</button>}<span className="studio-count">{(katalog?.manifest.counts.basis ?? katalog?.manifest.counts.works)?.toLocaleString('ru') ?? '…'}</span></div>
        <details className="studio-library-settings" open={advanced}><summary>{t('Kutubxona va bo‘lim sozlamalari')}</summary><label className="studio-source">{t('Kutubxona manbasi')}
          <select className="studio-select" aria-label={t('Kutubxona manbasi')} value={catalogSource} onChange={e => {
            lsSet('studio:catalog-source', e.target.value);
            catalogSession.current++;
            setKatalog(null); setKatalogHolat('yuklanmoqda');
            setCatalogSource(e.target.value as 'legacy' | 'library');
          }}>
            <option value="legacy">{t('Amaldagi kutubxona')}</option>
            <option value="library">{t('Nomlangan kutubxona · 2.8.1')}</option>
          </select>
        </label>
        <StudioSections doc={doc} target={nishon} onTarget={setNishon} command={amal}/></details>
        <div className="studio-pane-scroll">
          <details className="studio-context"><summary>{t('Smeta va obyekt sozlamalari')}</summary><ObjectBinding doc={doc} company={joriyId ?? null} command={amal}/></details>
        {katalogHolat === 'yuklanmoqda' && <p className="text-text-dim">{t('Normativ katalog yuklanmoqda...')}</p>}
        {katalogHolat === 'yoq' && <p className="text-warn">{t('Platforma normativ katalogi hali yuklanmagan.')}</p>}
        {katalogHolat === 'xato' && <p className="text-danger">{t('Katalog ochilmadi. Sahifani yangilab qayta urinib ko‘ring.')}</p>}
        {katalog && <KatalogPanel key={`${catalogSource}:${katalog.manifest.revision}`} katalog={katalog} commandError={xato} nishon={nishon ? doc.sections[nishon]?.name ?? null : null}
          onAdd={(work, detail, quantity) => addCatalogWork(work, detail, quantity) != null} />}

        </div>
      </section>
      <main className="studio-workarea studio-pane" aria-label={t('Smeta jadvali')}>
        <div className="studio-pane-title"><span className="studio-step">02</span><strong>{t('Smeta')}</strong><nav aria-label={t('Smeta ish joyi')} className="studio-center-tabs">
          {([['lrv','Ishlar'],['narx','Narxlar'],['review','Tekshiruv'],['res','Hujjatlar']] as const).map(([key,label])=><button key={key} aria-current={workspaceView==='editor' && (key==='review' ? reviewOpen : !reviewOpen && bosqich===key) ? 'page' : undefined} onClick={()=>{setWorkspaceView('editor');if(key==='review')setReviewOpen(true);else setBosqich(key);}}>{t(label)}</button>)}
          {joriyId != null && <button type="button" aria-current={workspaceView==='normativ' ? 'page' : undefined}
            onClick={() => setWorkspaceView('normativ')}>{t('Normativlar')}</button>}
        </nav></div>
        <div className="studio-center-content">
        {workspaceView==='normativ' && joriyId != null && <div className="p-4">
          <h2 className="mb-3 font-medium">{t('ShNK normativlari')}</h2>
          <ShnkQidiruv key={joriyId} kompaniyaId={joriyId}/>
        </div>}
        {workspaceView==='editor' && reviewOpen && <WorkspaceReview doc={doc} calculation={hisob} onPrices={()=>setBosqich('narx')} onWork={openWork} />}
        {openedViews.includes('narx') && <div hidden={workspaceView!=='editor' || reviewOpen || bosqich!=='narx'}><NarxlashBosqichi key={`${joriyId}:${doc.draftId}`}  doc={doc} hisob={hisob} command={amal} kompaniyaId={joriyId ?? null} hudud={hudud} setHudud={setHudud} unitText={unitText} onNext={() => setBosqich('res')} /></div>}
        {openedViews.includes('res') && <div hidden={workspaceView!=='editor' || reviewOpen || bosqich!=='res'}><DocumentCenter doc={doc} calculation={hisob} onReview={()=>{setWorkspaceView('editor');setReviewOpen(true);}}><ResBosqichi key={`${joriyId}:${doc.draftId}`} doc={doc} hisob={hisob} unitText={unitText} katalog={katalog} kompaniyaId={joriyId ?? null} onBack={() => setBosqich('narx')} /></DocumentCenter></div>}

          <div hidden={workspaceView!=='editor' || reviewOpen || bosqich!=='lrv'}>
            {advanced && <DraftAnatomy doc={doc} calculation={hisob} unitText={unitText}/>}
            <div className="studio-lrv-bar"><div className="studio-seg"><button aria-pressed={worksheet} onClick={()=>setWorksheet(true)}>{t('Jadval')}</button><button aria-pressed={!worksheet} onClick={()=>setWorksheet(false)}>{t('Tarkib va bo‘limlar')}</button></div><button className="fz-btn fz-btn--sm" style={{marginLeft:'auto'}} onClick={()=>{setCatalogOpen(true);setInspectorOpen(false);setPanels(3);setBosqich('lrv');}}><Plus aria-hidden="true"/>{t('Ish qo‘shish')}</button></div>
            {worksheet && <WorkSheet docked unitText={unitText} activeWorkId={selectedWorkId} revealToken={revealToken} doc={doc} calculation={hisob} command={amal} onWork={openWork} onSelect={selectWork} renderDetails={()=>null} quickCatalog={katalog} onQuickAdd={quickAdd} clipboardCompany={joriyId ?? null}/>}
        <div hidden={worksheet} className="studio-docview">
        <SmetaDocumentPanel focusWorkId={focusWorkId} renderWorkDetails={id => {
          const shifr = doc.occurrences[id]?.source.code;
          return <>{joriyId != null && shifr && <ShnkQidiruv key={joriyId + ":" + shifr} kompaniyaId={joriyId} shifr={shifr}/>}
            <KoeffitsientlarPaneli doc={doc} command={amal} kompaniyaId={joriyId ?? null} workId={id} /></>;
        }} doc={doc} total={hisob.total} calculation={hisob} targetSectionId={nishon}
          setTargetSection={setNishon} command={amal} labels={studioPanelLabels()}
          pricing={{ source: narxKat, unitText, region: hudud || null }} />
        </div>

            <details className="px-3 py-2 text-xs"><summary>{t('Loyiha materiallari')}</summary><MateriallarPaneli doc={doc} command={amal}/></details>
          </div>
        </div>
      <div className="studio-inspector-host" hidden={!inspectorOpen}><button className="fz-btn fz-btn--sm" onClick={()=>setInspectorOpen(false)}>{t('Tafsilotlarni yopish')}</button><StudioInspector unitText={unitText} doc={doc} calculation={hisob} workId={selectedWorkId} onWork={openWork} command={amal} pricing={{source:narxKat,unitText,region:hudud || null}} tab={inspectorTab} onTab={setInspectorTab}
        coefficients={selectedWorkId ? <KoeffitsientlarPaneli key={`${joriyId}:${doc.draftId}:${selectedWorkId}`} doc={doc} command={amal} kompaniyaId={joriyId ?? null} workId={selectedWorkId}/> : null}
        ai={null}
        calculator={<QuantityWorkbench key={doc.draftId} doc={doc} command={amal} onWork={openWork}/>}/></div>
      </main>
      <aside ref={aiPanel} className="studio-ai-permanent studio-pane" aria-label={t('Doimiy AI yordamchi')}>
        <div className="studio-pane-title"><strong>{t('Smetachi AI')}</strong><span>{t('Smeta bilan birga ishlaydi')}</span></div>
        <div className="studio-ai-body"><SmetaAiChat key={catalogSource} selectedWorkId={selectedWorkId} doc={doc} katalog={katalog} kompaniyaId={joriyId ?? null} command={c => aiSession === catalogSession.current && !!katalog ? amal(c) : false} newId={uid} onBosqich={b => { if (aiSession === catalogSession.current) setBosqich(b); }} onRoyxat={fayl => setRoyxat({ fayl })}/></div>
      </aside>
    </div>
    {commandOpen && <StudioCommandMenu doc={doc} onAction={deskAction} onClose={()=>setCommandOpen(false)} onWork={id=>{openWork(id);setBosqich('lrv');setWorksheet(true);}}/>}
    {royxat && <Suspense fallback={<p role="status" className="sr-only">{t('Yuklanmoqda…')}</p>}><IshlarRoyxati doc={doc} katalog={katalog} kompaniyaId={joriyId ?? null} fayl={royxat.fayl} newId={uid} onClose={()=>setRoyxat(null)}
      command={c => aiSession === catalogSession.current && !!katalog ? amal(c) : false}/></Suspense>}
    <footer className="studio-footer">
      <span className="studio-live-dot" aria-hidden="true"/>
      <span className={`fz-stamp ${localStatus==='saved' ? 'fz-stamp--ok' : localStatus==='error' || localStatus==='conflict' ? 'fz-stamp--danger' : 'fz-stamp--draft'}`}><span role="status">{localStatus==='saved' ? t('Shu qurilmada saqlandi') : localStatus==='saving' ? t('Qurilmada saqlanmoqda...') : t('Qoralama')}</span></span>
      {serverText && <span className={`fz-stamp ${serverText.tur}`}>{serverText.matn}</span>}
      <span role="status" className="text-accent">{lastAction}</span>
      <span><strong>{ishlarSoni}</strong> {t('ish')} · <strong>{hajmsiz}</strong> {t('hajmsiz')}</span>
      <span>{t('Ochiq masalalar')}: <strong>{hisob.total.unresolved}</strong></span>
      <span className="studio-total"><span className="studio-total__label">{t(hisob.total.amount==null ? 'Ma’lum qism' : 'Jami')}</span>{jamiBlok}</span>
    </footer>
  </div>;
}
