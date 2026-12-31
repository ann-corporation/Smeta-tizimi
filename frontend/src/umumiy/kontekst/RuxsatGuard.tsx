/**
 * RuxsatGuard — Direct URL professional guard (T2-COMPANY-CONTROL-CLOSEOUT
 * Phase A P0 #3). Wraps <Outlet/> inside AdminShell so EVERY /admin/* child
 * route goes through it, not just the ones whose own page happens to call
 * useKompaniya()/KompaniyaKerak.
 *
 * Two layers, both required — menu-hiding alone is NOT security:
 *   1. COMPANY_SCOPED/PROJECT_SCOPED/OBJECT_SCOPED routes with no company
 *      selected (or superadmin in Global rejim) -> <KompaniyaKerak/>.
 *   2. A company IS selected -> a REAL server call to
 *      t2_effective_authorization_v1 (via useAuthorize) gates the render.
 *      A stale/forged company id or a since-revoked membership is rejected
 *      here, server-side — not just hidden from the sidebar.
 * GLOBAL routes (/admin/kompaniya) are not gated here: their own endpoints
 * (t2_men_v1) do their own authorization and already fail closed.
 *
 * 0. (egasi 2026-10-27) Tizimga oid yo'llar (navReestr.faqatSuperadminYolmi —
 *    menyu filtri bilan BIR XIL manba) faqat platforma superadminiga: boshqalarga
 *    to'g'ridan-to'g'ri URL bilan ham «Ruxsat yo'q». Server ham alohida rad etadi.
 */
import { Outlet, useLocation } from 'react-router-dom';
import { pulSahifasiYopiq } from '../../lib/company-authorization/pul-sahifasi';
import { routePermission } from '../../lib/company-authorization/route-permission';
import { faqatSuperadminYolmi } from '../../lib/nav/navReestr';
import { t } from '../../i18n/til';
import { useEffect } from 'react';
import { ShieldAlert, LogOut, RefreshCw } from 'lucide-react';
import { useKompaniya } from './KompaniyaKontekst';
import { KompaniyaKerak } from './KompaniyaKerak';
import { kompaniyaKerakmi } from './routeScope';
import { useAuthorize } from '../../api/t2-authz';
import { tizimdanChiq } from './chiqish';

const REASON_MATN: Record<string, string> = {
  COMPANY_MEMBERSHIP_REQUIRED: 'Bu kompaniyaga a’zoligingiz yo‘q (yoki bekor qilingan).',
  UNKNOWN_ROLE: 'Rolingiz tanilmadi. Administratorga murojaat qiling.',
  TARGET_SCOPE_INVALID: 'Bu kompaniya topilmadi yoki faol emas.',
  PERMISSION_DENIED: 'Rolingiz bu sahifaga ruxsat bermaydi.',
  AUTH_REQUIRED: 'Sessiya muddati tugagan.',
  PUL_SAHIFASI: 'Bu ma’lumot faqat rahbar, buxgalter va moliya xodimlari uchun ochiq.',
};

function RuxsatYoq({ reason }: { reason?: string }) {
  const auth = reason === 'AUTH_REQUIRED';
  const matn = reason === 'SUPERADMIN_REQUIRED' ? t('Bu sahifa faqat platforma administratori uchun.') : t(REASON_MATN[reason || ''] || 'Bu sahifani ko‘rish uchun ruxsatingiz yo‘q.');
  // Faqat mavzu tokenlari (UX audit №11): Ganch (yorug') mavzuda ham o'qiladi.
  return (
    <div className="mx-auto max-w-lg p-4 sm:p-8">
      <div role="alert" className="fz-note fz-note--danger flex-col gap-2 px-5 py-4">
        <div className="flex items-center gap-2 font-medium text-danger"><ShieldAlert size={16} aria-hidden="true" /> {t('Ruxsat yo‘q')}</div>
        <p className="text-[13px] text-text-dim">{matn}</p>
        <div className="mt-1">
          {auth
            ? <button type="button" onClick={tizimdanChiq} className="fz-btn fz-btn--danger"><LogOut size={13} aria-hidden="true" /> {t('Chiqib, qayta kirish')}</button>
            : <a href="/admin" className="fz-btn"><RefreshCw size={13} aria-hidden="true" /> {t('Bosh sahifaga qaytish')}</a>}
        </div>
      </div>
    </div>
  );
}

export function RuxsatGuard() {
  const { pathname } = useLocation();
  const k = useKompaniya();
  const kerak = kompaniyaKerakmi(pathname);

  // 0. Tizimga oid yo'l — faqat platforma superadmini (kontekst yuklanguncha hech narsa chizilmaydi).
  if (faqatSuperadminYolmi(pathname)) {
    // Rol NOMA'LUM (men yuklanmoqda yoki xato) - "Ruxsat yo'q" EMAS: skelet yoki "Qayta urinish" (kontent baribir yashirin).
    if (!k.foydalanuvchi) return k.xato ? <KompaniyaKerak /> : <RuxsatSkelet />;
    if (!k.superadmin) return <RuxsatYoq reason="SUPERADMIN_REQUIRED" />;
  }

  // Pul hisoboti sahifasi moliya ruxsatisiz: kompaniya talab qilmaydigan sahifada ham (moliya) shu yerda to'xtaydi.
  if (!k.superadmin && k.joriyId && pulSahifasiYopiq(pathname, k.joriy?.permissions)) return <RuxsatYoq reason="PUL_SAHIFASI" />;

  // Company context still resolving, or route doesn't need one -> render.
  if (!kerak) return <Outlet />;
  if (k.yuklanmoqda) return <KompaniyaKerak />; // shows its own spinner state

  // No selected company (global rejim, no membership, or unselected) ->
  // existing professional empty state; nothing protected renders.
  if (!k.joriyId) return <KompaniyaKerak />;
  if(!k.superadmin && k.joriy?.permissions && !k.joriy.permissions.includes(routePermission(pathname))) return <RuxsatYoq reason="PERMISSION_DENIED"/>;

  return <ServerAuthGate kompaniyaId={k.joriyId} />;
}

/**
 * Sessiya keshi: shu brauzer sessiyasida (tab) shu kompaniya uchun server `allowed` degan bo'lsa, qayta yuklashda
 * sahifa qobig'i 5–9 s «Ruxsat tekshirilmoqda…» bilan bloklanmaydi — kontent darhol chiziladi, server tekshiruvi
 * parallel qayta o'tadi va rad bo'lsa «Ruxsat yo'q» bilan almashtiradi (keshni ham o'chiradi). Ma'lumot endpointlari
 * baribir serverda alohida avtorizatsiyadan o'tadi; kesh faqat qisqa muddatli (TTL) va tizimdan chiqishda tozalanadi.
 */
const RUXSAT_KESH_PREFIKS = 'fz-ruxsat-ok:';
const RUXSAT_KESH_TTL_MS = 10 * 60 * 1000;
// oxlint-disable-next-line react/only-export-components -- test uchun yordamchi, komponent emas
export function ruxsatKeshOqi(kompaniyaId: number): boolean {
  try {
    const v = Number(sessionStorage.getItem(RUXSAT_KESH_PREFIKS + kompaniyaId));
    return Number.isFinite(v) && v > 0 && Date.now() - v < RUXSAT_KESH_TTL_MS;
  } catch { return false; }
}
// oxlint-disable-next-line react/only-export-components -- test uchun yordamchi, komponent emas
export function ruxsatKeshYoz(kompaniyaId: number, ok: boolean) {
  try {
    if (ok) sessionStorage.setItem(RUXSAT_KESH_PREFIKS + kompaniyaId, String(Date.now()));
    else sessionStorage.removeItem(RUXSAT_KESH_PREFIKS + kompaniyaId);
  } catch { /* xotira yopiq — kesh yo'q, oddiy tekshiruv */ }
}

/** Ruxsat aniqlanguncha ko'rinadigan skelet (matnli spinner emas): sahifa qobig'i bo'sh ekran bo'lib turmaydi. */
function RuxsatSkelet() {
  return (
    <div className="p-4 md:p-8 flex flex-col gap-3" role="status" aria-busy="true" aria-label={t('Yuklanmoqda…')} data-testid="ruxsat-skelet">
      <div className="h-7 w-1/2 max-w-xs rounded bg-surface-2 animate-pulse" />
      <div className="h-24 w-full rounded-lg bg-surface-2 animate-pulse" />
      <div className="h-24 w-full rounded-lg bg-surface-2 animate-pulse" />
    </div>
  );
}

function ServerAuthGate({ kompaniyaId }: { kompaniyaId: number }) {
  const az = useAuthorize('company.read', kompaniyaId, true);
  const allowed = !!az.data?.allowed;
  useEffect(() => {
    if (az.isSuccess) ruxsatKeshYoz(kompaniyaId, allowed);
    else if (az.isError) ruxsatKeshYoz(kompaniyaId, false);
  }, [az.isSuccess, az.isError, allowed, kompaniyaId]);

  if (az.isLoading) {
    // Keshlangan «ruxsat bor» — kontentni darhol chizamiz (server tekshiruvi parallel); aks holda skelet.
    return ruxsatKeshOqi(kompaniyaId) ? <Outlet /> : <RuxsatSkelet />;
  }
  if (az.isError) {
    return <RuxsatYoq reason={(az.error as any)?.code} />;
  }
  if (!allowed) {
    return <RuxsatYoq reason={az.data?.reason} />;
  }
  return <Outlet />;
}
