/**
 * TokenNarx - token yechadigan tugma yonida narxni ko'rsatish: «F-2 Excel · 299 token» (yoki «· dan 299 token»).
 *
 * YAGONA manba: serverdagi narx jadvali (`t2_token_holat_v1` -> `narxlar` + `sozlama`) va uni oldindan ko'rsatadigan `narxHisob` (t2-token.ts;
 * server `t2_token_hisobla_v2` bilan bir xil formula). Hech qanday narx qo'lda yozilmaydi va o'zgartirilmaydi.
 *  - `birlikSoni` berilsa (hisoblangan katak soni) - aniq narx;
 *  - berilmasa - hujjat hajmi ma'lum emas: ENG KAM narx «dan N token» (yolg'on aniqlik yo'q; aniq narx yuklashdan oldin ko'rsatiladi);
 *  - narx jadvali o'qilmasa/amal o'chirilgan - hech narsa ko'rsatilmaydi (0 emas).
 */
import { useContext } from 'react';
import { QueryClientContext, useQuery } from '@tanstack/react-query';
import { narxHisob, tokenHolatOl, type TokenAmal, type TokenHolat } from '../../api/t2-token';
import { t } from '../../i18n/til';

/** Sof funksiya (testlanadi): narx jadvalidan matn; null = noma'lum. */
export function tokenNarxMatn(
  h: Pick<TokenHolat, 'narxlar' | 'sozlama'> | undefined | null, amal: TokenAmal, birlikSoni?: number | null,
): { token: number; aniq: boolean } | null {
  if (!h || !Array.isArray(h.narxlar) || !h.sozlama) return null;
  const n = h.narxlar.find((x) => x.amal === amal);
  const aniq = birlikSoni != null && Number.isFinite(birlikSoni) && birlikSoni >= 0;
  const r = narxHisob(n, aniq ? (birlikSoni as number) : 0, h.sozlama);
  if (!r || !(r.token > 0)) return null;
  return { token: r.token, aniq };
}

/** Matn: «299 token» / «dan 299 token». */
export function tokenNarxEtiketi(x: { token: number; aniq: boolean } | null): string {
  if (!x) return '';
  return x.aniq ? t('{n} token', { n: x.token }) : t('dan {n} token', { n: x.token });
}

export function useTokenNarx(kompaniyaId: number | null | undefined, amal: TokenAmal, birlikSoni?: number | null) {
  const q = useQuery({
    queryKey: ['akkaunt-token', kompaniyaId ?? null],
    queryFn: async () => { const r = await tokenHolatOl(kompaniyaId as number); if (!r.ok) throw new Error(r.error); return r.natija; },
    enabled: kompaniyaId != null, staleTime: 60_000, retry: false,
  });
  return tokenNarxMatn(q.data, amal, birlikSoni);
}

type TokenNarxProps = { kompaniyaId: number | null | undefined; amal: TokenAmal; birlikSoni?: number | null; className?: string };

function TokenNarxIchi({ kompaniyaId, amal, birlikSoni, className = '' }: TokenNarxProps) {
  const matn = tokenNarxEtiketi(useTokenNarx(kompaniyaId, amal, birlikSoni));
  if (!matn) return null;
  return <span className={`tabular-nums opacity-80 ${className}`} data-testid="token-narx"> · {matn}</span>;
}

/** Tugma ichiga: `<TokenNarx kompaniyaId={id} amal="hujjat" />` -> « · dan 299 token». Narx noma'lum bo'lsa hech narsa chiqmaydi.
 *  So'rov keshi (QueryClientProvider) bo'lmagan joyda (izolyatsiyalangan sinov/ko'rinish) - jim hech narsa (tugma ishlashda davom etadi). */
export function TokenNarx(p: TokenNarxProps) {
  const qc = useContext(QueryClientContext);
  if (!qc || p.kompaniyaId == null) return null;
  return <TokenNarxIchi {...p} />;
}
