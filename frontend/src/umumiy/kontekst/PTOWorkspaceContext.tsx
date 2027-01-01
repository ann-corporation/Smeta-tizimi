import { t } from '../../i18n/til';
import { IyerarxiyaTanlagich } from '../ui/IyerarxiyaTanlagich';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useKompaniya } from './KompaniyaKontekst';
import { oxirgiObyektOl, oxirgiObyektYoz } from './oxirgiObyekt';
import { sbT2AktReestrOl, type T2AktReestr, type T2Obyekt } from '../../api/supabase';
import { obyektlarKeshdan, useIxtiyoriyQueryClient } from '../../api/t2-obyektlar-kesh';
import { sbT2LoyihalarOl, type Loyiha } from '../../api/t2-loyiha';
import { hujjatRoyxatOl, type DocRegistry } from '../../api/t2-hujjat-canonical';
import type { CenterDocument } from '../../components/document-center';
import { useQaytaUlanish } from '../../desktop/qayta-ulanish';
import { SlidersHorizontal } from 'lucide-react';
import { useMobilEkran } from '../../lib/mobil/useMobilEkran';

/**
 * PTO uchun yagona tenant scope.
 *
 * Company konteksti yetarli emas: bir kompaniyada bir nechta loyiha, obyekt,
 * davr va hujjat revision'lari bo'lishi mumkin. Shu provider barcha PTO
 * route'larida bir xil scope'ni beradi va scope URL'da saqlangani uchun deep
 * link/refresh paytida ham qayta tiklanadi.
 */
export type PtoScope = {
  projectId: number | null;
  objectId: number | null;
  periodId: string | null;
  sourceDocumentId: string | null;
  revisionId: string | null;
};

export type PtoPeriod = {
  id: string;
  label: string;
  aktId: number;
  objectId: number;
  status: string | null;
  sourceDocumentId: string | null;
  createdAt: string | null;
};

export type PtoRevision = {
  id: string;
  documentId: string;
  sequence: number;
  label: string;
};

type LoadingState = {
  hierarchy: boolean;
  periods: boolean;
  documents: boolean;
};

type PtoWorkspaceValue = {
  isProvider: boolean;
  companyId: number | null;
  scope: PtoScope;
  projects: Loyiha[];
  objects: T2Obyekt[];
  periods: PtoPeriod[];
  sourceDocuments: CenterDocument[];
  revisions: PtoRevision[];
  loading: LoadingState;
  error: string | null;
  setProjectId: (id: number | null) => void;
  setObjectId: (id: number | null) => void;
  setPeriodId: (id: string | null) => void;
  setSourceDocumentId: (id: string | null) => void;
  setRevisionId: (id: string | null) => void;
  clearScope: () => void;
  refresh: () => void;
  /** Query string for another route: current scope with the given object (and that object's project). */
  scopeSearch: (objectId: number | null) => string;
};

const SCOPE_PARAMS = {
  projectId: ['loyiha', 'loyiha_id'],
  objectId: ['obyekt', 'obyekt_id'],
  periodId: ['davr', 'oy', 'period'],
  sourceDocumentId: ['hujjat', 'source_document', 'source_document_id'],
  revisionId: ['revision', 'rev'],
} as const;

const EMPTY_SCOPE: PtoScope = {
  projectId: null,
  objectId: null,
  periodId: null,
  sourceDocumentId: null,
  revisionId: null,
};

const PTO_ROUTE_PREFIXES = [
  '/admin/holat',
  '/admin/f2',
  '/admin/f2-tayyorlash',
  '/admin/f2-tarix',
  '/admin/fakt',
  '/admin/hujjat-nazorat',
  '/admin/nakopitelniy',
  '/admin/narxlar',
  '/admin/smeta-narxlash',
  '/admin/documents',
  '/admin/smeta',
  /* Navigatsiya oqimi (2026-11-11): obyekt bo'yicha ishlaydigan qolgan sahifalar ham BITTA yuqori tanlovdan foydalanadi
   * (avval aosr/m29/nakrutka/logistika/... har biri o'z tanlovi bilan «10 kV liniya» dan boshlanardi). */
  '/admin/m29',
  '/admin/aosr',
  '/admin/nakrutka',
  '/admin/narx-dalil',
  '/admin/narx-tekshiruv',
  '/admin/naryad',
  '/admin/foto',
  '/admin/logistika',
];

export function isPtoRoute(pathname: string): boolean {
  return PTO_ROUTE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix + '/'));
}

export function parsePtoPositiveId(value: string | null): number | null {
  if (value == null || !/^\d+$/.test(value)) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function firstParam(params: URLSearchParams, names: readonly string[]): string | null {
  for (const name of names) {
    const value = params.get(name);
    if (value != null && value !== '') return value;
  }
  return null;
}

export function readPtoScope(params: URLSearchParams): PtoScope {
  return {
    projectId: parsePtoPositiveId(firstParam(params, SCOPE_PARAMS.projectId)),
    objectId: parsePtoPositiveId(firstParam(params, SCOPE_PARAMS.objectId)),
    periodId: firstParam(params, SCOPE_PARAMS.periodId),
    sourceDocumentId: firstParam(params, SCOPE_PARAMS.sourceDocumentId),
    revisionId: firstParam(params, SCOPE_PARAMS.revisionId),
  };
}

export function periodKey(oy: string | null | undefined): string | null {
  if (oy == null || oy.trim() === '') return null;
  const value = oy.trim();
  // Keep unknown/non-standard values visible rather than coercing them to a
  // fabricated month or zero. Standard date/month values get a stable key.
  const match = /^(\d{4}-\d{2})(?:-\d{2})?/.exec(value);
  return match ? match[1] : value;
}

export function periodsFromAktRows(rows: T2AktReestr[], objectId: number): PtoPeriod[] {
  const unique = new Map<string, PtoPeriod>();
  for (const row of rows) {
    if (row.obyekt_id !== objectId) continue;
    const id = periodKey(row.oy);
    if (!id || unique.has(id)) continue;
    unique.set(id, {
      id,
      label: id,
      aktId: row.id,
      objectId: row.obyekt_id,
      status: row.holat ?? null,
      sourceDocumentId: row.fayl_id ?? null,
      createdAt: row.yaratildi ?? null,
    });
  }
  return [...unique.values()].sort((a, b) => b.id.localeCompare(a.id));
}

export function revisionsFromDocuments(documents: CenterDocument[]): PtoRevision[] {
  return documents
    .map((document) => ({
      id: `${document.id}:r${document.revision}`,
      documentId: document.id,
      sequence: document.revision,
      label: `r${document.revision} · ${document.filename}`,
    }))
    .sort((a, b) => b.sequence - a.sequence || a.documentId.localeCompare(b.documentId));
}

const PTO_FALLBACK: PtoWorkspaceValue = {
  isProvider: false,
  companyId: null,
  scope: EMPTY_SCOPE,
  projects: [],
  objects: [],
  periods: [],
  sourceDocuments: [],
  revisions: [],
  loading: { hierarchy: false, periods: false, documents: false },
  error: null,
  setProjectId: () => undefined,
  setObjectId: () => undefined,
  setPeriodId: () => undefined,
  setSourceDocumentId: () => undefined,
  setRevisionId: () => undefined,
  clearScope: () => undefined,
  refresh: () => undefined,
  scopeSearch: () => '',
};

const PtoWorkspaceContext = createContext<PtoWorkspaceValue>(PTO_FALLBACK);

function withoutScopeAliases(params: URLSearchParams) {
  Object.values(SCOPE_PARAMS).flat().forEach((name) => params.delete(name));
}

/** True when the URL carries any PTO scope parameter (canonical or legacy alias). */
export function hasScopeParams(params: URLSearchParams): boolean {
  return Object.values(SCOPE_PARAMS).some((names) => names.some((name) => params.has(name)));
}

/** Canonical URL for a scope; every non-scope parameter (panel, tab, …) is preserved. */
export function scopeToParams(base: URLSearchParams, next: PtoScope): URLSearchParams {
  const params = new URLSearchParams(base);
  if (readPtoScope(base).objectId !== next.objectId) params.delete('akt');
  withoutScopeAliases(params);
  if (next.projectId != null) params.set('loyiha', String(next.projectId));
  if (next.objectId != null) params.set('obyekt', String(next.objectId));
  if (next.periodId != null) params.set('davr', next.periodId);
  if (next.sourceDocumentId != null) params.set('hujjat', next.sourceDocumentId);
  if (next.revisionId != null) params.set('revision', next.revisionId);
  return params;
}

export const OY_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

const sameScope = (a: PtoScope, b: PtoScope) => a.projectId === b.projectId && a.objectId === b.objectId
  && a.periodId === b.periodId && a.sourceDocumentId === b.sourceDocumentId && a.revisionId === b.revisionId;

/** Changing the object resets everything that belongs to the previous object. */
function withObject(cur: PtoScope, objectId: number | null, projectId: number | null): PtoScope {
  return cur.objectId === objectId ? { ...cur, projectId, objectId }
    : { projectId, objectId, periodId: null, sourceDocumentId: null, revisionId: null };
}

/**
 * Project/object ids are accepted only if the server lists of the ACTIVE company contain them. A valid object
 * decides its project (an object is more specific than a project filter), an unknown id is cleared, never guessed.
 */
export function validateHierarchy(cur: PtoScope, companyId: number, projects: readonly Loyiha[], objects: readonly T2Obyekt[]): PtoScope {
  const object = cur.objectId == null ? null : objects.find((row) => row.id === cur.objectId && row.kompaniya_id === companyId) ?? null;
  if (object) return withObject(cur, object.id, object.loyiha_id ?? null);
  const project = cur.projectId == null ? null : projects.find((row) => row.id === cur.projectId && row.kompaniya_id === companyId) ?? null;
  return withObject(cur, null, project?.id ?? null);
}

/** Lists that were loaded FOR one object. They never validate another object's scope. */
export type PtoObjectDetail = { objectId: number; periods: PtoPeriod[]; documents: CenterDocument[]; revisions: PtoRevision[] };

/**
 * Period / source document / revision must exist in the object's own lists. With exactly one source document
 * (and one revision of it) the choice is not a choice, so it is filled in; with several, the user decides.
 */
export function validateDetail(cur: PtoScope, d: PtoObjectDetail): PtoScope {
  if (cur.objectId !== d.objectId) return cur;
  /* Yagona oy: istalgan haqiqiy oy (YYYY-MM) qabul qilinadi — yangi oy uchun F2 hali yo'q bo'lishi mumkin (egasi 2026-11-11). */
  const periodId = cur.periodId && (OY_RE.test(cur.periodId) || d.periods.some((row) => row.id === cur.periodId)) ? cur.periodId : null;
  const chosenDoc = cur.sourceDocumentId && d.documents.some((row) => row.id === cur.sourceDocumentId) ? cur.sourceDocumentId : null;
  const sourceDocumentId = chosenDoc ?? (d.documents.length === 1 ? d.documents[0].id : null);
  const docRevisions = sourceDocumentId == null ? [] : d.revisions.filter((row) => row.documentId === sourceDocumentId);
  const chosenRev = cur.revisionId && docRevisions.some((row) => row.id === cur.revisionId) ? cur.revisionId : null;
  const revisionId = chosenRev ?? (docRevisions.length === 1 ? docRevisions[0].id : null);
  return { ...cur, periodId, sourceDocumentId, revisionId };
}

/**
 * ONE source of truth: the URL. There is no second copy of the scope in React state, so a page, the scope bar
 * and the validation rules can never overwrite each other with a stale value. Every change is computed against
 * the LATEST parameters (including a write made earlier in the same tick) and written with replace.
 * Opening a PTO route without scope parameters restores the last scope of this tab.
 */
/** `panel` — ish doirasi paneli bolalar tepasida chiziladi (yangi ko'rinishda oy/manba tanlovi; AdminShell uni o'z sarlavhasiga qo'yadi). */
export function PTOWorkspaceProvider({ children, panel }: { children: ReactNode; panel?: { faqatDavr: boolean } }) {
  const kompaniya = useKompaniya();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const companyId = kompaniya.globalRejim ? null : kompaniya.joriyId;
  /* Huquqi yo'q ro'yxat so'ralmaydi (server baribir 403 beradi va qizil xato chiqardi): omborchida loyiha va F-2 o'qish yo'q, obyekt va hujjat bor.
   * Shartlar serverdagi bilan bir xil (_shared/permission-policy.ts). Ruxsatlar ro'yxati kelmagan bo'lsa avvalgidek so'raladi. */
  const ruxsatlar = kompaniya.superadmin ? undefined : kompaniya.joriy?.permissions;
  const oqiydi = (...kodlar: string[]) => !ruxsatlar || kodlar.some((k) => ruxsatlar.includes(k));
  const loyihaOqiydi = oqiydi('project.read', 'financial.read');
  const f2Oqiydi = oqiydi('f2.read');
  const hujjatOqiydi = oqiydi('document.read');

  const latest = useRef(searchParams);
  const rendered = useRef(searchParams);
  if (rendered.current !== searchParams) { rendered.current = searchParams; latest.current = searchParams; }
  const remembered = useRef<PtoScope>(EMPTY_SCOPE);
  const urlScope = useMemo(() => readPtoScope(searchParams), [searchParams]);
  const urlHasScope = hasScopeParams(searchParams);
  if (urlHasScope) remembered.current = urlScope;
  const scope = urlHasScope ? urlScope : remembered.current;

  const [projects, setProjects] = useState<Loyiha[]>([]);
  const [objects, setObjects] = useState<T2Obyekt[]>([]);
  const [detail, setDetail] = useState<PtoObjectDetail | null>(null);
  const [loading, setLoading] = useState<LoadingState>({ hierarchy: false, periods: false, documents: false });
  const [error, setError] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [loadedToken, setLoadedToken] = useState(0);
  const refreshTokenRef = useRef(0);
  refreshTokenRef.current = refreshToken;
  /** Ro'yxatda hali yo'q (yangi yaratilgan) obyekt tanlandi: ro'yxat qayta o'qilgach qo'llanadi. */
  const kutilganObyekt = useRef<{ id: number; token: number } | null>(null);
  const qc = useIxtiyoriyQueryClient();
  /** Company whose project/object lists are really loaded — before that a URL object is not judged
   *  (owner 2026-09-29: ?obyekt=78 used to vanish against an empty list). */
  const [loadedCompany, setLoadedCompany] = useState<number | null>(null);
  const loadedCompanyRef = useRef<number | null>(null);
  loadedCompanyRef.current = loadedCompany;
  const readyCompany = useRef<number | null>(null);

  const updateScope = useCallback((fn: (cur: PtoScope) => PtoScope, force = false) => {
    const base = latest.current;
    const cur = hasScopeParams(base) ? readPtoScope(base) : remembered.current;
    const next = fn(cur);
    if (!force && sameScope(next, cur) && (hasScopeParams(base) || sameScope(next, EMPTY_SCOPE))) return;
    const params = scopeToParams(base, next);
    latest.current = params;
    remembered.current = next;
    setSearchParams(params, { replace: true });
  }, [setSearchParams]);

  // A PTO route opened without scope parameters continues the tab's last scope (written back into the URL).
  useEffect(() => {
    if (!isPtoRoute(location.pathname) || hasScopeParams(latest.current) || sameScope(remembered.current, EMPTY_SCOPE)) return;
    updateScope((cur) => cur, true);
  }, [location.pathname, location.search, updateScope]);

  // Company switch is a hard security boundary: no identifier of the previous tenant survives it.
  useEffect(() => {
    if (kompaniya.yuklanmoqda) return;
    if (readyCompany.current !== null && readyCompany.current !== companyId) {
      updateScope(() => EMPTY_SCOPE, true);
      setProjects([]); setObjects([]); setDetail(null); setError(null); setLoadedCompany(null);
    }
    readyCompany.current = companyId;
  }, [companyId, kompaniya.yuklanmoqda, updateScope]);

  useEffect(() => {
    if (companyId == null) {
      setProjects([]); setObjects([]);
      setLoading((old) => ({ ...old, hierarchy: false }));
      return;
    }
    let alive = true;
    setLoading((old) => ({ ...old, hierarchy: true }));
    // Obyektlar umumiy keshdan; qo'lda yangilash (refresh) keshni chetlab o'tadi.
    Promise.all([loyihaOqiydi ? sbT2LoyihalarOl(companyId) : Promise.resolve({ ok: true as const, qatorlar: [] as Loyiha[], error: undefined }), obyektlarKeshdan(qc, companyId, refreshToken > 0)])
      .then(([projectResult, objectResult]) => {
        if (!alive) return;
        if (!projectResult.ok || !objectResult.ok) {
          setError(projectResult.error || objectResult.error || 'PTO iyerarxiyasini yuklab bo‘lmadi.');
          /* Vaqt chegarasi/tarmoq xatosi: ilgari to'g'ri o'qilgan ro'yxat O'CHIRILMAYDI — aks holda alidateHierarchy bo'sh ro'yxatga qarab
           * URL dagi obyektni (?obyekt=) jim o'chirardi (egasi 2026-11-14: AOSR/Holat sahifasida obyekt tushib qoldi). Hech qachon yuklanmagan bo'lsa — bo'sh (tasdiqlanmagan). */
          if (loadedCompanyRef.current !== companyId) { setProjects([]); setObjects([]); }
          return;
        }
        setError(null);
        setProjects((projectResult.qatorlar ?? []).filter((row) => row.kompaniya_id === companyId));
        setObjects((objectResult.qatorlar ?? []).filter((row) => row.kompaniya_id === companyId));
        setLoadedCompany(companyId);
        setLoadedToken(refreshToken);
      })
      .catch(() => { if (alive) setError('PTO iyerarxiyasini yuklab bo‘lmadi.'); })
      .finally(() => { if (alive) setLoading((old) => ({ ...old, hierarchy: false })); });
    return () => { alive = false; };
  }, [companyId, refreshToken, qc, loyihaOqiydi]);

  useEffect(() => {
    if (companyId == null || loading.hierarchy || loadedCompany !== companyId) return;
    updateScope((cur) => validateHierarchy(cur, companyId, projects, objects));
  }, [companyId, loading.hierarchy, loadedCompany, objects, projects, scope.objectId, scope.projectId, updateScope]);

  /* Oxirgi obyekt (navigatsiya oqimi): ro'yxat kelgach, URL ham, shu tabning eslagan scope'i ham bo'sh bo'lsa — brauzerda
   * saqlangan oxirgi obyekt (shu kompaniyada bor bo'lsa) tiklanadi. PTO marshrutida URL ga yoziladi, boshqa joyda faqat eslab qolinadi. */
  useEffect(() => {
    if (companyId == null || loading.hierarchy || loadedCompany !== companyId) return;
    if (hasScopeParams(latest.current) || !sameScope(remembered.current, EMPTY_SCOPE)) return;
    const s = oxirgiObyektOl(companyId);
    const object = s ? objects.find((row) => row.id === s.objectId && row.kompaniya_id === companyId) : null;
    if (!s || !object) return;
    remembered.current = { projectId: object.loyiha_id ?? null, objectId: object.id, periodId: s.periodId, sourceDocumentId: null, revisionId: null };
    if (isPtoRoute(location.pathname)) updateScope((cur) => cur, true);
  }, [companyId, loading.hierarchy, loadedCompany, objects, location.pathname, updateScope]);

  /* Tanlangan (tasdiqlangan) obyekt va davr eslab qolinadi. */
  useEffect(() => {
    if (companyId == null || loadedCompany !== companyId || scope.objectId == null) return;
    if (!objects.some((row) => row.id === scope.objectId && row.kompaniya_id === companyId)) return;
    oxirgiObyektYoz(companyId, scope.objectId, scope.periodId);
  }, [companyId, loadedCompany, objects, scope.objectId, scope.periodId]);

  // Periods and source documents are loaded per object and tagged with it.
  useEffect(() => {
    if (companyId == null || scope.objectId == null) {
      setDetail(null);
      setLoading((old) => ({ ...old, periods: false, documents: false }));
      return;
    }
    let alive = true;
    const objectId = scope.objectId;
    setLoading((old) => ({ ...old, periods: true, documents: true }));
    Promise.all([
      f2Oqiydi ? sbT2AktReestrOl(objectId) : Promise.resolve({ ok: true, qatorlar: [] as T2AktReestr[] }),
      hujjatOqiydi ? hujjatRoyxatOl({ kompaniyaId: companyId, loyihaId: scope.projectId, obyektId: objectId, limit: 500 }) : Promise.resolve({ documents: [] as CenterDocument[] } as DocRegistry),
    ])
      .then(([periodResult, documentResult]: [{ ok: boolean; qatorlar?: T2AktReestr[]; error?: string }, DocRegistry]) => {
        if (!alive) return;
        if (!periodResult.ok) setError(periodResult.error || 'PTO davrlarini yuklab bo‘lmadi.');
        const documents = documentResult.documents ?? [];
        setDetail({ objectId, periods: periodResult.ok ? periodsFromAktRows(periodResult.qatorlar ?? [], objectId) : [], documents, revisions: revisionsFromDocuments(documents) });
      })
      .catch(() => {
        if (!alive) return;
        setDetail({ objectId, periods: [], documents: [], revisions: [] });
        setError('PTO davr yoki source document ma’lumotini yuklab bo‘lmadi.');
      })
      .finally(() => { if (alive) setLoading((old) => ({ ...old, periods: false, documents: false })); });
    return () => { alive = false; };
  }, [companyId, refreshToken, scope.objectId, scope.projectId, f2Oqiydi, hujjatOqiydi]);

  // Only the CURRENT object's lists validate period/document/revision.
  const current = detail && detail.objectId === scope.objectId ? detail : null;
  useEffect(() => {
    if (!current) return;
    updateScope((cur) => validateDetail(cur, current));
  }, [current, scope.periodId, scope.sourceDocumentId, scope.revisionId, updateScope]);

  /* Oy tanlanmagan bo'lsa — obyektda oxirgi faollik (F2 akti) oyi; keyin foydalanuvchi istalgan oyni tanlay oladi. */
  useEffect(() => {
    if (!current || scope.periodId != null || !current.periods.length || !isPtoRoute(location.pathname)) return;
    updateScope((cur) => (cur.periodId == null ? { ...cur, periodId: current.periods[0].id } : cur));
  }, [current, scope.periodId, location.pathname, updateScope]);

  const periods = useMemo(() => current?.periods ?? [], [current]);
  const sourceDocuments = useMemo(() => current?.documents ?? [], [current]);
  const revisions = useMemo(() => current?.revisions ?? [], [current]);

  const setProjectId = useCallback((id: number | null) => {
    if (id != null && !projects.some((row) => row.id === id && row.kompaniya_id === companyId)) return;
    updateScope((cur) => {
      // An object of the chosen project stays selected; any other object is dropped with its details.
      const object = cur.objectId == null ? null : objects.find((row) => row.id === cur.objectId);
      return object && (id == null || object.loyiha_id === id) ? { ...cur, projectId: id } : withObject(cur, null, id);
    });
  }, [companyId, objects, projects, updateScope]);

  /** Choosing an object also selects ITS project — a project filter never silently rejects the choice. */
  const setObjectId = useCallback((id: number | null) => {
    updateScope((cur) => {
      if (id == null) return withObject(cur, null, cur.projectId);
      const object = objects.find((row) => row.id === id && row.kompaniya_id === companyId);
      if (object) return withObject(cur, id, object.loyiha_id ?? null);
      // Lists not loaded yet: keep the id; validation decides once the company's lists arrive.
      if (loadedCompanyRef.current !== companyId) return withObject(cur, id, cur.projectId);
      // Ro'yxat yuklangan, lekin obyekt unda yo'q: yangi yaratilgan bo'lishi mumkin (ro'yxat bir marta o'qiladi) —
      // ro'yxat keshni chetlab qayta o'qiladi va obyekt kelsa tanlanadi (egasi: «yangi obyekt aniqlanmadi»).
      kutilganObyekt.current = { id, token: refreshTokenRef.current + 1 };
      setRefreshToken((value) => value + 1);
      return cur;
    });
  }, [companyId, objects, updateScope]);

  useEffect(() => {
    const k = kutilganObyekt.current;
    if (k == null || companyId == null || loading.hierarchy || loadedCompany !== companyId) return;
    const object = objects.find((row) => row.id === k.id && row.kompaniya_id === companyId);
    if (object) { kutilganObyekt.current = null; updateScope((cur) => withObject(cur, object.id, object.loyiha_id ?? null)); }
    else if (loadedToken >= k.token) kutilganObyekt.current = null; // qayta o'qilgandan keyin ham yo'q: bu kompaniyaniki emas
  }, [companyId, loading.hierarchy, loadedCompany, objects, loadedToken, updateScope]);

  const setPeriodId = useCallback((id: string | null) => {
    if (id != null && !OY_RE.test(id) && !periods.some((row) => row.id === id)) return;
    updateScope((cur) => ({ ...cur, periodId: id }));
  }, [periods, updateScope]);

  const setSourceDocumentId = useCallback((id: string | null) => {
    if (id != null && !sourceDocuments.some((row) => row.id === id)) return;
    updateScope((cur) => ({ ...cur, sourceDocumentId: id,
      revisionId: id != null && revisions.some((row) => row.documentId === id && row.id === cur.revisionId) ? cur.revisionId : null }));
  }, [revisions, sourceDocuments, updateScope]);

  const setRevisionId = useCallback((id: string | null) => {
    if (id != null && !revisions.some((row) => row.id === id)) return;
    updateScope((cur) => ({ ...cur, revisionId: id }));
  }, [revisions, updateScope]);

  const clearScope = useCallback(() => updateScope(() => EMPTY_SCOPE, true), [updateScope]);
  const refresh = useCallback(() => setRefreshToken((value) => value + 1), []);
  // Tarmoq qaytdi (oflayn boshlangan ilova): eski xato tozalanadi, loyiha/obyekt/davrlar qayta o'qiladi.
  useQaytaUlanish(useCallback(() => { setError(null); setRefreshToken((value) => value + 1); }, []));
  /** Query string for navigating to another route with the current scope and a different object. */
  const scopeSearch = useCallback((objectId: number | null) => {
    const base = latest.current;
    const cur = hasScopeParams(base) ? readPtoScope(base) : remembered.current;
    const object = objectId == null ? null : objects.find((row) => row.id === objectId);
    const params = scopeToParams(new URLSearchParams(), withObject(cur, objectId, object ? object.loyiha_id ?? null : cur.projectId));
    const s = params.toString();
    return s ? `?${s}` : '';
  }, [objects]);

  const value = useMemo<PtoWorkspaceValue>(() => ({
    isProvider: true, companyId, scope, projects, objects, periods, sourceDocuments, revisions, loading, error,
    setProjectId, setObjectId, setPeriodId, setSourceDocumentId, setRevisionId, clearScope, refresh, scopeSearch,
  }), [companyId, scope, projects, objects, periods, sourceDocuments, revisions, loading, error, setProjectId, setObjectId, setPeriodId, setSourceDocumentId, setRevisionId, clearScope, refresh, scopeSearch]);

  return (
    <PtoWorkspaceContext.Provider value={value}>
      {panel && <div className="relative flex flex-none items-center gap-2 border-b border-border bg-surface px-2 py-1 empty:hidden"><PTOWorkspaceBar faqatDavr={panel.faqatDavr} /></div>}
      {children}
    </PtoWorkspaceContext.Provider>
  );
}

export function usePTOWorkspace(): PtoWorkspaceValue {
  return useContext(PtoWorkspaceContext);
}

/**
 * Obyekt tanlovi sahifada o'z `useState` i bilan emas, YAGONA yuqori tanlovdan (URL scope) olinadi. Provider bo'lmasa
 * (alohida test/ichki panel) — oddiy mahalliy holat. Sahifaning o'z tanlagichi bor bo'lsa ham `setObyekt` shu yagona
 * manbani yangilaydi, shuning uchun yuqoridagi tanlov bilan hech qachon farq qilmaydi.
 */
export function useGlobalObyektId(): [number | null, (v: number | null | ((eski: number | null) => number | null)) => void] {
  const ws = usePTOWorkspace();
  const [mahalliy, setMahalliy] = useState<number | null>(null);
  const global = ws.isProvider && ws.companyId != null;
  const joriy = ws.scope.objectId;
  const setObjectId = ws.setObjectId;
  const setGlobal = useCallback((v: number | null | ((eski: number | null) => number | null)) => {
    if (typeof v !== 'function') { setObjectId(v); return; }
    /* Sahifaning «birinchi obyektni o'zi tanla» odati YAGONA tanlovni bosib ketmasin: funksiya faqat tanlangan obyektni tekshiradi. */
    if (joriy == null) return;
    const yangi = v(joriy);
    if (yangi !== joriy) setObjectId(yangi);
  }, [joriy, setObjectId]);
  return global ? [joriy, setGlobal] : [mahalliy, setMahalliy];
}

/** AdminShell uchun umumiy, deep-link bilan birga ishlaydigan scope bar. */
/** `faqatDavr` — loyiha/obyekt tanlovi sahifa sarlavhasida turganda (yangi ko'rinish) faqat oy va manba. */
export function PTOWorkspaceBar({ faqatDavr = false }: { faqatDavr?: boolean } = {}) {
  const workspace = usePTOWorkspace();
  const location = useLocation();
  const navigate = useNavigate();
  const mobil = useMobilEkran();
  const [mobilOchiq, setMobilOchiq] = useState(false);
  /* Marshrut o'zgarsa telefondagi doira paneli yopiladi. */
  useEffect(() => { setMobilOchiq(false); }, [location.pathname]);
  if (!workspace.companyId || !isPtoRoute(location.pathname)) return null;
  /* Obyekt yo'lda turadigan sahifa (/admin/holat/:id): yuqoridagi tanlov sahifani o'zi ochadi — ikkinchi tanlov kerak emas. */
  const obyektTanla = (id: number | null) => {
    if (/^\/admin\/holat(\/|$)/.test(location.pathname)) {
      if (id == null) workspace.setObjectId(null);
      navigate(id == null ? '/admin/holat' :`/admin/holat/${id}${workspace.scopeSearch(id)}`, { replace: true });
      return;
    }
    workspace.setObjectId(id);
  };

  /* Tanlagich loyihalar bo'yicha guruhlangan va qidiruvi hamma qavatda ishlaydi: boshqa loyihadagi obyekt ham ko'rinadi (tanlansa loyiha o'zi almashadi). */
  const objects = workspace.objects;
  const revisions = workspace.scope.sourceDocumentId == null
    ? workspace.revisions
    : workspace.revisions.filter((row) => row.documentId === workspace.scope.sourceDocumentId);

  /* 2026-10-27 (egasi: «noutbuk ekraniga sig'maydi»): 5 ta tanlov ustma-ust tushib, yuqori panel ~170px
   * bo'lib ketardi. Endi har tanlov eni cheklangan (uzun nom qisqartiriladi, to'liq nomi title'da), manba
   * hujjat va revision esa «Manba» ochiladigan oynasida — panel bitta qatorda qoladi. */
  const tanlov = 'h-8 truncate rounded-md border border-border bg-black/20 px-2 text-xs text-text disabled:cursor-not-allowed disabled:opacity-50';
  const nomi = (rows: readonly { id: number; nom: string }[], id: number | null) =>
    rows.find((x) => x.id === id)?.nom ?? '';
  const manbaTanlangan = workspace.scope.sourceDocumentId != null || workspace.scope.revisionId != null;
  const ichki = (
    <>
      <span className="hidden text-[10.5px] font-semibold uppercase tracking-[0.06em] text-text-mute 2xl:inline">{t('Ish doirasi')}</span>
      {!faqatDavr && <>
      <label className="sr-only" htmlFor="pto-project-select">{t('Loyiha')}</label>
      <select id="pto-project-select" aria-label="PTO loyiha" title={nomi(workspace.projects, workspace.scope.projectId)} value={workspace.scope.projectId ?? ''} onChange={(event) => workspace.setProjectId(event.target.value ? Number(event.target.value) : null)} className={`${tanlov} w-[clamp(88px,7.5vw,148px)]`}>
        <option value="">{t('Loyiha tanlang')}</option>
        {workspace.projects.map((row) => <option key={row.id} value={row.id}>{row.nom}</option>)}
      </select>
      <IyerarxiyaTanlagich id="pto-object-select" yorliq={t('PTO obyekt')} sarlavha={t('Obyektni tanlang')} bosMatn={t('Obyekt tanlang')} obyektlar={objects} kompaniyaId={workspace.companyId} qiymat={workspace.scope.objectId}
        onTanla={obyektTanla} bosBolishi eslab={false} disabled={!objects.length} className={mobil ? 'min-h-[44px] w-full py-1 text-[13px]' : 'min-h-[40px] w-[clamp(140px,17vw,300px)] py-0.5 text-xs'} />
      </>}
      <label className="sr-only" htmlFor="pto-period-select">{t('Oy')}</label>
      <input id="pto-period-select" type="month" aria-label={t('Oy')} title={t('Yagona oy: F2, nakopitelniy va hujjatlar shu oy bilan ishlaydi')} value={workspace.scope.periodId ?? ''} onChange={(event) => workspace.setPeriodId(event.target.value || null)} className={`${tanlov} w-[104px]`} />
      <details className="relative">
        <summary className={`flex h-8 cursor-pointer list-none items-center gap-1 rounded-md border px-2 text-xs ${manbaTanlangan ? 'border-accent/40 text-accent' : 'border-border text-text-dim'}`}>{t('Manba')} ▾</summary>
        <div className="absolute left-0 top-9 z-40 flex w-[280px] flex-col gap-2 rounded-lg border border-border bg-surface p-2 shadow-lg">
          <label className="sr-only" htmlFor="pto-document-select">Source document</label>
          <select id="pto-document-select" aria-label="PTO source document" value={workspace.scope.sourceDocumentId ?? ''} onChange={(event) => workspace.setSourceDocumentId(event.target.value || null)} disabled={!workspace.sourceDocuments.length} className={`${tanlov} w-full`}>
            <option value="">{t('Manba hujjatini tanlang')}</option>
            {workspace.sourceDocuments.map((row) => <option key={row.id} value={row.id}>{row.filename} · r{row.revision}</option>)}
          </select>
          <label className="sr-only" htmlFor="pto-revision-select">Revision</label>
          <select id="pto-revision-select" aria-label="PTO revision" value={workspace.scope.revisionId ?? ''} onChange={(event) => workspace.setRevisionId(event.target.value || null)} disabled={!revisions.length} className={`${tanlov} w-full`}>
            <option value="">{t('Tahrirni tanlang')}</option>
            {revisions.map((row) => <option key={row.id} value={row.id}>{row.label}</option>)}
          </select>
        </div>
      </details>
      {workspace.loading.hierarchy || workspace.loading.periods || workspace.loading.documents ? <span className="text-[11px] text-text-dim" role="status">Yuklanmoqda…</span> : null}
      {workspace.error ? <span className="max-w-[140px] truncate text-[11px] text-warn" role="alert" title={workspace.error}>{workspace.error}</span> : null}
    </>
  );
  /* Telefon (<768px): yuqori panel BITTA qatorda qolsin (≤56px) — loyiha/obyekt/oy/manba tanlagichlari bitta tugma ortidagi panelda. */
  if (mobil) {
    const joriyNom = nomi(objects, workspace.scope.objectId) || nomi(workspace.projects, workspace.scope.projectId);
    return (
      <div className="shrink-0" data-testid="pto-workspace-bar">
        <button type="button" data-testid="pto-doira-tugma" aria-expanded={mobilOchiq} aria-label={`${t('Ish doirasi')}${joriyNom ? `: ${joriyNom}` : ''}`} title={joriyNom || t('Ish doirasi')}
          onClick={() => setMobilOchiq((v) => !v)}
          className={`inline-flex h-11 w-11 items-center justify-center rounded-md border ${joriyNom || manbaTanlangan ? 'border-accent/40 text-accent' : 'border-border text-text-dim'}`}>
          <SlidersHorizontal size={18} aria-hidden="true" />
        </button>
        {mobilOchiq && (
          <div role="group" aria-label={t('Ish doirasi')} data-testid="pto-doira-panel" className="absolute inset-x-0 top-full z-40 flex flex-col gap-2 border-b border-border bg-surface p-3 shadow-lg">
            {ichki}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5" data-testid="pto-workspace-bar">
      {ichki}
    </div>
  );
}
