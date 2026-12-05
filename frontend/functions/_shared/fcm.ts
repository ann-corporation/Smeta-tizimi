/**
 * fcm.ts — Firebase Cloud Messaging (HTTP v1) mijozi. Sof server moduli; fetch va vaqt tashqaridan beriladi (testda soxta).
 * Sirlar (Cloudflare Pages): FCM_PROJECT_ID, FCM_CLIENT_EMAIL, FCM_PRIVATE_KEY (xizmat hisobi, PEM). Hech biri log/javobga chiqmaydi.
 * Sozlanmagan bo'lsa fcmBormi=false va push partiyasi umuman olinmaydi.
 */
export type FcmEnv = { FCM_PROJECT_ID?: string; FCM_CLIENT_EMAIL?: string; FCM_PRIVATE_KEY?: string };
/** ok — yetdi; yaroqsiz — token o'lik (o'chiriladi); vaqtincha — aniq rad, xabar ketmadi; doimiy — qayta urinish befoyda; nomalum — ketgan-ketmagani noma'lum. */
export type FcmNatija = { holat: 'ok' | 'yaroqsiz' | 'vaqtincha' | 'doimiy' | 'nomalum'; kod?: string };
export type FcmXabar = { sarlavha: string; havola?: string | null };
export type FcmMijoz = { yubor: (token: string, x: FcmXabar) => Promise<FcmNatija> };

export const fcmBormi = (env: FcmEnv) => !!(String(env.FCM_PROJECT_ID || '').trim() && String(env.FCM_CLIENT_EMAIL || '').includes('@') && String(env.FCM_PRIVATE_KEY || '').includes('PRIVATE KEY'));

const b64u = (b: ArrayBuffer | string) => {
  const bytes = typeof b === 'string' ? new TextEncoder().encode(b) : new Uint8Array(b);
  let s = ''; for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/** FCM HTTP v1 javobini natijaga aylantiradi (xato matni saqlanmaydi, faqat kod). */
export function fcmJavob(status: number, xatoKodi: string | undefined): FcmNatija {
  if (status >= 200 && status < 300) return { holat: 'ok' };
  const kod = String(xatoKodi || '').toUpperCase();
  if (status === 404 || kod === 'UNREGISTERED' || kod === 'NOT_FOUND') return { holat: 'yaroqsiz', kod: 'UNREGISTERED' };
  if (status === 429 || status === 503 || kod === 'QUOTA_EXCEEDED' || kod === 'UNAVAILABLE') return { holat: 'vaqtincha', kod: kod || String(status) };
  if (status >= 500) return { holat: 'nomalum', kod: kod || String(status) }; // 500/502/504: ketgan bo'lishi mumkin
  return { holat: 'doimiy', kod: kod || String(status) };
}

/** `fetchFn` / `hozir` — testda soxta. Access token xotirada ~50 daqiqa keshlanadi. */
export function fcmMijoz(env: FcmEnv, fetchFn: typeof fetch = fetch, hozir: () => number = () => Date.now()): FcmMijoz {
  let kesh: { token: string; tugaydi: number } | null = null;
  async function accessToken(): Promise<string | null> {
    if (kesh && kesh.tugaydi > hozir()) return kesh.token;
    try {
      const sek = Math.floor(hozir() / 1000);
      const boshi = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
      const tana = b64u(JSON.stringify({ iss: env.FCM_CLIENT_EMAIL, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: sek, exp: sek + 3600 }));
      const pem = String(env.FCM_PRIVATE_KEY).replace(/\\n/g, '\n').replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, '');
      const raw = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
      const kalit = await crypto.subtle.importKey('pkcs8', raw, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
      const imzo = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', kalit, new TextEncoder().encode(`${boshi}.${tana}`));
      const r = await fetchFn('https://oauth2.googleapis.com/token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${boshi}.${tana}.${b64u(imzo)}` }).toString(),
      });
      if (!r.ok) return null;
      const j = await r.json().catch(() => null) as { access_token?: string; expires_in?: number } | null;
      if (!j?.access_token) return null;
      kesh = { token: j.access_token, tugaydi: hozir() + Math.max(60, (j.expires_in ?? 3600) - 600) * 1000 };
      return kesh.token;
    } catch { return null; }
  }
  return {
    async yubor(token, x) {
      const at = await accessToken();
      if (!at) return { holat: 'vaqtincha', kod: 'AUTH' }; // so'rov FCM ga ketmagan — xavfsiz qayta urinish
      try {
        const r = await fetchFn(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(String(env.FCM_PROJECT_ID).trim())}/messages:send`, {
          method: 'POST', headers: { Authorization: `Bearer ${at}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: { token, notification: { title: x.sarlavha.slice(0, 120) }, data: x.havola ? { havola: x.havola } : {}, android: { priority: 'HIGH' } } }),
        });
        let kod: string | undefined;
        if (!r.ok) { const j = await r.json().catch(() => null) as { error?: { status?: string } } | null; kod = j?.error?.status; }
        return fcmJavob(r.status, kod);
      } catch { return { holat: 'nomalum', kod: 'TARMOQ' }; }
    },
  };
}
