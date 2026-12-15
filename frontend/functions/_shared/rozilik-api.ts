/**
 * Huquqiy rozilik darvozasi handlerlari (veb, Android, Windows bir xil API): /api/profil orqali ulanadi (foydalanuvchining O'Z amali, aktor FAQAT sessiyadan -
 * shu sababli alohida endpoint ochilmadi; /api/profil permission-integration reestrida allaqachon "shaxsiy, kompaniyasiz" deb belgilangan).
 *  GET  /api/profil?rozilik=1                 -> { ok, kerak, yetishmaydi:[hujjat], joriy:[{hujjat,versiya,hash,sahifa}], rejim }
 *  POST /api/profil {amal:'rozilik_qabul', rozilik:{shartlar,maxfiylik,shaxsiy_malumot:true, versiyalar}, operation_id?}
 *  POST /api/profil {amal:'rozilik_qaytar', operation_id?}   -> roziligini qaytarib olish (daftarga yangi qator)
 * Kanal (web|android|windows), IP xeshi va qurilma belgisi serverda aniqlanadi; matn xeshi bazadagi joriy versiyadan.
 * Migratsiya hali qo'llanmagan bo'lsa (RPC 404) GET {kerak:false, nomalum:true}: darvoza hech kimni qulflab qo'ymaydi (deploy tartibi xavfsiz).
 */
import { REKVIZIT } from '../../src/lib/sayt/rekvizit';
import { type KirishEnv, UUID } from './kirish-emailsiz';
import { hujjatHavolalari, rozilikHolatOl, rozilikQaytar, rozilikYukiOl, rozilikniYoz, type HujjatKodi } from './rozilik';

const json = (b: unknown, status = 200) => Response.json(b, { status, headers: { 'Cache-Control': 'no-store' } });

function holatJavob(d: Record<string, unknown>) {
  const sahifa = hujjatHavolalari();
  const joriy = (Array.isArray(d.joriy) ? d.joriy : []).map((x: { hujjat: HujjatKodi; versiya: string; hash: string }) => ({ ...x, sahifa: sahifa[x.hujjat] ?? null }));
  return { ok: true, kerak: d.kerak === true, yetishmaydi: Array.isArray(d.yetishmaydi) ? d.yetishmaydi : [], joriy, rejim: REKVIZIT.rejim };
}

export async function rozilikHolatJavobi(env: KirishEnv, uid: number): Promise<Response> {
  const r = await rozilikHolatOl(env, uid);
  if (r.status === 404) return json({ ok: true, kerak: false, nomalum: true, yetishmaydi: [], joriy: [], rejim: REKVIZIT.rejim });
  if (r.status < 200 || r.status >= 300 || !r.data || r.data.ok !== true) return json({ ok: false, code: 'SERVER_XATO' }, 502);
  return json(holatJavob(r.data));
}

/** amal: 'rozilik_qabul' | 'rozilik_qaytar'. Origin (CSRF) tekshiruvi chaqiruvchi handlerda (profil POST) allaqachon o'tgan. */
export async function rozilikAmali(env: KirishEnv, req: Request, uid: number, b: Record<string, unknown>): Promise<Response> {
  const op = UUID.test(String(b.operation_id ?? '')) ? String(b.operation_id) : crypto.randomUUID();
  if (b.amal === 'rozilik_qabul') {
    const yuk = rozilikYukiOl(b);
    if (!yuk) return json({ ok: false, code: 'ROZILIK_KERAK', xabar: 'Uchala katakchani belgilang.' }, 400);
    const r = await rozilikniYoz(env, req, { foydalanuvchi_id: uid }, yuk, op);
    if (r.code === 'VERSIYA_ESKIRGAN') return json({ ok: false, code: 'VERSIYA_ESKIRGAN' }, 409);
    if (!r.ok || !r.data) return json({ ok: false, code: r.code }, r.status === 404 ? 503 : 502);
    return json(holatJavob(r.data));
  }
  const r = await rozilikQaytar(env, req, uid, op);
  if (!r.ok) return json({ ok: false, code: 'SERVER_XATO' }, r.status === 404 ? 503 : 502);
  return json({ ok: true, yozildi: Number(r.data?.yozildi ?? 0), keyingi: '/hisobni-ochirish' });
}