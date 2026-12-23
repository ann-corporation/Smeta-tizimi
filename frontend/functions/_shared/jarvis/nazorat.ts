/**
 * Nazorat o'qish vositalarining server adapteri: o'qish mantiqi `src/lib/jarvis/nazorat/korinishlar.ts` da (MCP bilan bitta).
 * Bu yerda faqat: RPC chaqiruvi, jadval o'qishi (service kaliti, `/api/sb` dagi kabi capability + kompaniya filtri) va javob matni.
 */
import { bugunToshkent } from '../../../src/lib/aosr-sana';
import { nazoratMatni, nazoratOqi } from '../../../src/lib/jarvis/nazorat/korinishlar';
import type { NazoratNom } from '../../../src/lib/jarvis/nazorat/intent';
import type { Oqi } from '../../../src/lib/taminot-nazorat/yuklash';
import type { RpcNatija } from '../agent-rpc';
import { dataPermission } from '../permission-policy';
import { supabaseBaseUrl } from '../supabase-url';
import { jarvisHasPermission } from './authority';
import type { JarvisEnv } from './chat';
import { jarvisRole } from './construction-reads';
import type { JarvisObjectScope, JarvisReadRpc } from './object-scope';
import { jarvisText } from './reply-language';

/** Cloudflare subrequest byudjeti: bundan ko'p sahifa kerak bo'lsa javob «noma'lum» (chala ro'yxatdan son chiqarilmaydi). */
const SAHIFA_CHEGARA = 30;

export function jarvisOqi(env: JarvisEnv, company: number, ruxsat: (p: string) => boolean, signal: AbortSignal): Oqi {
  let soni = 0;
  return async <T>(s: Parameters<Oqi>[0]) => {
    const rad = (error: string, code: string) => ({ ok: false as const, error, code, qatorlar: [] as T[] });
    const jadval = String(s.jadval ?? '');
    if (!ruxsat(dataPermission(jadval, false))) return rad('PERMISSION_DENIED', 'PERMISSION_DENIED');
    // Har o'qish aniq shu kompaniyaga cheklangan bo'lishi shart.
    if (!/^t2_[a-z0-9_]+$/.test(jadval) || !`&${s.filtr ?? ''}&`.includes(`&kompaniya_id=eq.${company}&`)) return rad('FILTR', 'FILTR');
    if (++soni > SAHIFA_CHEGARA) return rad('HAJM', 'HAJM');
    const limit = Math.min(s.limit ?? 1000, 1000);
    const url = `${supabaseBaseUrl(env.SUPABASE_URL!)}/rest/v1/${jadval}?${s.filtr}&select=${s.ustunlar ?? '*'}${s.tartib ? `&order=${s.tartib}` : ''}&limit=${limit}`;
    const r = await fetch(url, { signal, headers: { apikey: env.SUPABASE_KEY!, Authorization: 'Bearer ' + env.SUPABASE_KEY!, Prefer: 'count=exact' } });
    const qatorlar = r.ok ? await r.json().catch(() => null) as T[] | null : null;
    if (!Array.isArray(qatorlar)) return rad('SERVER', 'SERVER');
    const jami = Number(/\/(\d+)$/.exec(r.headers.get('Content-Range') ?? '')?.[1] ?? NaN);
    if (!Number.isFinite(jami)) return rad('SERVER', 'SERVER');
    // `limit` so'ralgan bo'lsa (1, 300, 5000) - shu chegara to'liq hisoblanadi; aks holda qolgani keyset bilan olinadi.
    const toliq = qatorlar.length >= jami || (s.limit != null && s.limit <= 1000 && qatorlar.length >= s.limit);
    return { ok: true as const, qatorlar, soni: qatorlar.length, jamiServerda: jami, toliq };
  };
}

export async function nazoratAnswer(env: JarvisEnv, scope: JarvisObjectScope, men: RpcNatija | null, nom: NazoratNom, rpc: JarvisReadRpc, signal: AbortSignal) {
  const text = scope.text ?? jarvisText();
  const ruxsat = (p: string) => jarvisHasPermission(men, scope.company, p);
  const j = await nazoratOqi({
    kompaniyaId: scope.company, actorId: scope.actor, bugun: bugunToshkent(), superadmin: jarvisRole(men, scope.company) === 'superadmin', text, ruxsat,
    rpc: (fn, args) => rpc(fn, args), oqi: jarvisOqi(env, scope.company, ruxsat, signal),
  }, nom);
  const javob = nazoratMatni(j, text);
  const sahifalar = [{ yol: j.manba.yol, nom: j.manba.nom }];
  if (j.holat === 'rad') return { rad: true as const, javob };
  if (j.holat === 'nomalum') return { javob, sahifalar, source_unavailable: true };
  return { javob, sahifalar, dalil: { tur: nom, rpc: j.manba.rpc } };
}
