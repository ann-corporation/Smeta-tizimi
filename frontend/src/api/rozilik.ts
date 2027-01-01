/** /api/profil (rozilik amallari) mijozi: huquqiy rozilik holati, qabul qilish va qaytarib olish (server: functions/_shared/rozilik-api.ts). */
import { yangiUid } from '../_shared/idempotent'; // `./supabase` EMAS: u hisob yadrosi bilan birga har kirmagan odamga ham yuklanardi
import { hujjatVersiyalari, type HujjatKodi } from '../lib/huquqiy/rozilik-yuk';

export type RozilikHolat =
  | { holat: 'kerak'; yetishmaydi: HujjatKodi[] }
  | { holat: 'tayyor' }
  | { holat: 'noma\'lum' };   // kirmagan / server javob bermadi / migratsiya yo'q: darvoza to'smaydi

const JSON_SARL = { 'Content-Type': 'application/json' };

export async function rozilikHolatOl(): Promise<RozilikHolat> {
  try {
    const r = await fetch('/api/profil?rozilik=1', { credentials: 'same-origin' });
    if (!r.ok) return { holat: "noma'lum" };
    const j = await r.json() as { ok?: boolean; kerak?: boolean; nomalum?: boolean; yetishmaydi?: HujjatKodi[] };
    if (!j.ok || j.nomalum) return { holat: "noma'lum" };
    return j.kerak ? { holat: 'kerak', yetishmaydi: j.yetishmaydi ?? [] } : { holat: 'tayyor' };
  } catch { return { holat: "noma'lum" }; }
}

export async function rozilikQabul(): Promise<{ ok: boolean; code?: string }> {
  try {
    const r = await fetch('/api/profil', { method: 'POST', credentials: 'same-origin', headers: JSON_SARL,
      body: JSON.stringify({ amal: 'rozilik_qabul', operation_id: yangiUid(), rozilik: { shartlar: true, maxfiylik: true, shaxsiy_malumot: true, versiyalar: hujjatVersiyalari() } }) });
    const j = await r.json().catch(() => null) as { ok?: boolean; code?: string } | null;
    return { ok: !!j?.ok, code: j?.code };
  } catch { return { ok: false, code: 'TARMOQ' }; }
}

export async function rozilikQaytar(): Promise<{ ok: boolean }> {
  try {
    const r = await fetch('/api/profil', { method: 'POST', credentials: 'same-origin', headers: JSON_SARL, body: JSON.stringify({ amal: 'rozilik_qaytar', operation_id: yangiUid() }) });
    const j = await r.json().catch(() => null) as { ok?: boolean } | null;
    return { ok: !!j?.ok };
  } catch { return { ok: false }; }
}
