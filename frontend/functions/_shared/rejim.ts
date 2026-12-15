/**
 * Sinov rejimi (beta) darvozasi — YAGONA manba `public/kompaniya-rekvizit.json` -> `rejim`.
 * Yuridik shaxs (MChJ) yo'q paytda onlayn to'lov (Payme/Click) va bank schet mijozlarga yopiq; kod o'chirilmagan,
 * `rejim: "ishchi"` bo'lganda o'zi qaytadi. Superadminning qo'lda token berish yo'li (t2_token_toldir_v1) bu darvozadan o'tmaydi.
 */
import { REKVIZIT, SINOV_REJIMI } from '../../src/lib/sayt/rekvizit';

export const sinovRejimi = (): boolean => SINOV_REJIMI;

/** 403 javob: halol xabar + administrator aloqasi (konfigdan). */
export function sinovYopiq(): Response {
  return Response.json({
    ok: false, code: 'SINOV_REJIMI',
    error: "Xizmat sinov rejimida: onlayn toʻlov va bank schet hozircha yopiq. Qoʻshimcha token uchun administratorga murojaat qiling.",
    aloqa: { telegram: REKVIZIT.aloqa.telegram, email: REKVIZIT.aloqa.email },
  }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
}
