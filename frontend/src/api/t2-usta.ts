/**
 * USTA «Bugun» API: qoralama fakt, material zayavkasi, prorab qarori, oflayn navbatni yuborish.
 * Yozish: /api/sb-yoz `usta_*_v1` (idempotent operation_id; ruxsat RPC ichida). O'qish: /api/sb `t2_usta_fakt_qoralama`.
 * Haqiqiy fakt faqat `fakt_yoz_v2` orqali yoziladi (fakt.write bor foydalanuvchi yoki prorab tasdig'i).
 */
import { sbOqi, yangiOperationId, yozAmali, type AktNatija, type SbJavob } from './supabase';
import { hujjatYukla } from './t2-hujjat-canonical';
import { toast } from '../umumiy/ui/Toast';
import { t } from '../i18n/til';
import { sbFaktYoz } from './t2-fakt';
import { TANLANADIGAN_MANBA } from '../lib/fakt-manba/mantiq';
import type { ManbaYozuv } from '../lib/fakt-manba/joriy';
import { naryadlarOl, naryadOl } from './t2-naryad';
import { fotoYukla } from './t2-foto-dalil';
import { hrOyOl, hrTabelSaqla, hrXato } from './t2-hr';
import { kunBelgisi, tabelAjrat, tabelQoldiYuk, tabelXabari, type TabelQoldi, type TabelYuk } from '../lib/usta/tabel';
import { qaytaUrinsaBoladi } from '../lib/qayta-urinish';
import type { Naryad } from '../lib/naryad';
import type { NavbatYozuv, YuborNatija } from '../lib/usta/navbat';

export type UstaQoralama = {
  id: number; kompaniya_id: number; obyekt_id: number; qator_id: number; sana: string; hajm: number; izoh: string | null;
  foto_hujjat_id: number | null; yozgan_actor_id: number; holat: 'qoralama' | 'tasdiqlangan' | 'rad'; qaror_izoh: string | null; created_at: string;
};
export type UstaYoz = AktNatija & { code?: string; id?: number };

export const sbUstaQoralamaYoz = (p: { kompaniyaId: number; obyektId: number; sana: string; qatorlar: Array<{ qator_id: number; hajm: number }>; izoh?: string | null; fotoHujjatId?: number | null; operationId: string }): Promise<UstaYoz> =>
  yozAmali({ amal: 'usta_fakt_qoralama_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, sana: p.sana, qatorlar: p.qatorlar, izoh: p.izoh ?? null, foto_hujjat_id: p.fotoHujjatId ?? null, operation_id: p.operationId });

export const sbUstaZayavkaYoz = (p: { kompaniyaId: number; obyektId: number; nomi: string; miqdor: number; birlik?: string | null; kerakSana?: string | null; izoh?: string | null; operationId: string }): Promise<UstaYoz> =>
  yozAmali({ amal: 'usta_zayavka_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, nomi: p.nomi, miqdor: p.miqdor, birlik: p.birlik ?? null, kerak_sana: p.kerakSana ?? null, izoh: p.izoh ?? null, operation_id: p.operationId });

/** Usta «Bajardim» (20261216700000): faqat ro'yxatdagi qator yoziladi, boshqa qatorlar o'zgarmaydi; tugadi=true qolgan bo'sh qatorlarni AYAN 0 qiladi va naryadni prorabga o'tkazadi; izoh saqlanadi. */
export const naryadUstaBajarildi = (p: { kompaniyaId: number; naryadId: number; versiya: number; operationId: string; qatorlar: Array<{ id: number; bajarilgan_hajm: number }>; tugadi: boolean; izoh?: string | null }): Promise<UstaYoz> =>
  yozAmali({ amal: 'naryad_usta_bajarildi_v1', naryad_amal: 'bajarildi', kompaniya_id: p.kompaniyaId, naryad_id: p.naryadId, kutilgan_versiya: p.versiya, operation_id: p.operationId, qatorlar: p.qatorlar, tugadi: p.tugadi, izoh: p.izoh ?? null });

export const sbUstaQaror = (p: { kompaniyaId: number; idlar: number[]; qaror: 'tasdiqlangan' | 'rad'; izoh?: string | null; operationId: string }): Promise<UstaYoz> =>
  yozAmali({ amal: 'usta_fakt_qaror_v1', kompaniya_id: p.kompaniyaId, idlar: p.idlar, qaror: p.qaror, izoh: p.izoh ?? null, operation_id: p.operationId });

/** Kompaniyaning qoralamalari (holat bo'yicha). Obyekt berilsa — shu obyektniki. */
export function sbUstaQoralamalarOl(kompaniyaId: number, holat: UstaQoralama['holat'] = 'qoralama', obyektId?: number): Promise<SbJavob<UstaQoralama>> {
  const f = [`kompaniya_id=eq.${kompaniyaId}`, `holat=eq.${holat}`]; if (obyektId != null) f.push(`obyekt_id=eq.${obyektId}`);
  return sbOqi<UstaQoralama>({ jadval: 't2_usta_fakt_qoralama', filtr: f.join('&'), tartib: 'created_at.desc', limit: 500 });
}

/** Ustaning O'Z yuborganlari (hamma holat): qabul qilindimi, qaytarildimi va nima uchun. */
export function sbUstaMenikiOl(kompaniyaId: number, actorId: number, obyektId: number): Promise<SbJavob<UstaQoralama>> {
  return sbOqi<UstaQoralama>({ jadval: 't2_usta_fakt_qoralama', filtr: `kompaniya_id=eq.${kompaniyaId}&yozgan_actor_id=eq.${actorId}&obyekt_id=eq.${obyektId}`, tartib: 'created_at.desc', limit: 30 });
}

const VAQTINCHALIK = new Set(['NETWORK', 'OFFLINE', 'SEND_FAILED', 'TIMEOUT', 'SERVER', 'SESSION_EXPIRED', 'SERIALIZE', 'CLIENT']);
export const vaqtinchalikXato = (code?: string) => !!code && VAQTINCHALIK.has(code);

/** Matn qisqa tushuntirish (foydalanuvchi uchun, texnik kodsiz). */
export function ustaXatoMatni(r: { error?: string; xabar?: string; code?: string } | null | undefined): string {
  const m = `${r?.code ?? ''} ${r?.error ?? ''} ${r?.xabar ?? ''}`;
  if (/PERMISSION_DENIED|42501|FORBIDDEN/.test(m)) return 'Bu amal uchun ruxsatingiz yo‘q.';
  if (/SYOMKA_ESKIRGAN/.test(m)) return 'Syomka hajmi yuborilgandan keyin shu davrga fakt yozilgan yoki boshqa hajm birga tanlangan. Hajm ikki marta kirmasligi uchun syomka hajmini rad eting: geodezist qayta yuborsa farqi o‘zi hisoblanadi.';
  if (/OBYEKT_BIRIKTIRILMAGAN/.test(m)) return 'Siz bu obyektga biriktirilmagansiz. Rahbaringizga ayting.';
  if (/SANA_NOTOGRI/.test(m)) return 'Sana noto‘g‘ri (31 kundan eski yoki ertangi kundan keyin).';
  if (/FAKT_LINE_OUTSIDE_OBJECT|OBYEKT_NOT_FOUND/.test(m)) return 'Ish yoki obyekt topilmadi — ro‘yxatni yangilang.';
  return r?.error || r?.xabar || 'Saqlanmadi.';
}

/** Surat hozir ketmadi, lekin keyin ketadi: tarmoq, server xatosi, yakunlanmagan yozuv (202), tugagan seans (401). Surat tashlab yuborilmaydi. */
const suratKeyinroq = (u: { code: string; status?: number }): boolean =>
  vaqtinchalikXato(u.code) || (u.status != null && (qaytaUrinsaBoladi(u.status) || u.status === 202 || u.status === 401));

/** Ish surati: yuklangach raqami navbat yozuvida qoladi (hajm yuborilmasa, keyingi safar surat qayta yuklanmaydi). 'keyin' - navbat kutadi. */
async function ishSurati(y: NavbatYozuv): Promise<number | null | 'keyin'> {
  if (!y.foto || y.fotoHujjatId != null) return y.fotoHujjatId ?? null;
  const f = new File([y.foto], `usta-${y.id}.jpg`, { type: y.foto.type || 'image/jpeg' });
  const operationId = y.fotoOperationId ?? y.id;
  const u = y.tur === 'naryad'
    ? await fotoYukla({ file: f, kompaniyaId: y.kompaniyaId, obyektId: y.obyektId, manba: { turi: 'naryad', id: Number(y.payload.naryadId) }, operationId })
    : await hujjatYukla({ file: f, kompaniyaId: y.kompaniyaId, obyektId: y.obyektId, documentType: 'hujjat', operationId });
  if (u.ok) { y.fotoHujjatId = 'documentId' in u ? u.documentId : u.data.document_id; return y.fotoHujjatId; }
  if (suratKeyinroq(u)) return 'keyin';
  /* Surat qat'iy rad etilsa ham ish hajmi yo'qolmasin: suratsiz davom etamiz (surat ixtiyoriy) - lekin odam buni bilsin. */
  toast(t('Ish yuboriladi, lekin surat saqlanmadi: {sabab}', { sabab: u.xato || u.code }), 'warn');
  return null;
}
const SURAT_KEYIN: YuborNatija = { ok: false, qayta: true, xato: 'Foto yuborilmadi (tarmoq).' };

/** Davomat: bitta kunning belgilari oyning HOZIRGI tabeliga qo'shiladi (oflayn yotgan yozuv boshqa kunlarni o'chirmaydi). operation_id takrori xavfsiz.
 * Belgilangandan keyin boshqa odam (kadrlar) o'zgartirgan kun ustidan yozilmaydi: avval shu yerda, so'ng qulf ostida serverda (kun_asos) tekshiriladi.
 * Yozilmagan odam qolganlarni to'xtatmaydi: qolganlari saqlanadi, u esa ismi, sababi va hozirgi belgisi bilan yozuvda qoladi (jim yo'qolmaydi).
 */
async function tabelYubor(y: NavbatYozuv): Promise<YuborNatija> {
  const p = y.payload as TabelYuk;
  const oy = p.sana.slice(0, 7);
  const o = await hrOyOl(y.kompaniyaId, oy);
  if (!('tabel' in o)) return /PERMISSION|ruxsat|\(40[03]\)/i.test(o.error) ? { ok: false, qayta: false, xato: 'Bu amal uchun ruxsatingiz yo‘q.' } : { ok: false, qayta: true, xato: 'Tabel o‘qilmadi.' };
  const { yoziladi, zid } = tabelAjrat(o.tabel, p);
  const qoldi: TabelQoldi[] = [...zid]; const soni = Object.keys(yoziladi).length;
  if (soni) {
    const r = await hrTabelSaqla({ kompaniyaId: y.kompaniyaId, oy, qatorlar: kunBelgisi(o.tabel, p.sana, yoziladi, p.asos), operationId: p.op ?? y.id });
    if (!r.ok) return { ok: false, qayta: vaqtinchalikXato(r.code), xato: hrXato(r) };
    qoldi.push(...(r.otkazildi ?? []), ...(r.yopiq_kadrlar ?? []).map((kadr_id) => ({ kadr_id, sabab: 'ish_haqi' as const })));
  }
  if (!qoldi.length) return { ok: true };
  /* Yozuvda faqat saqlanmaganlar qoladi, yangi operation_id bilan: «Qayta yuborish» eski javobni emas, haqiqiy qayta tekshiruvni beradi. */
  y.payload = tabelQoldiYuk(p, qoldi, yangiOperationId());
  return { ok: false, qayta: false, xato: tabelXabari(p, qoldi, Object.keys(p.belgilar).length - qoldi.length) };
}

/** Navbat yozuvini serverga yuboradi: foto (bo'lsa) avval, keyin qoralama/zayavka/naryad. Hammasi o'z operation_id bilan. */
export async function navbatYozuviniYubor(y: NavbatYozuv): Promise<YuborNatija> {
  if (y.tur === 'tabel') return tabelYubor(y);
  const fotoId = await ishSurati(y);
  if (fotoId === 'keyin') return SURAT_KEYIN;
  if (y.tur === 'naryad') {
    const p = y.payload as { naryadId: number; versiya: number; qatorlar: Array<{ id: number; bajarilgan_hajm: number }>; tugadi?: boolean; izoh?: string | null };
    /* Usta bajardim deydi - prorab qabul qiladi. Bir xil operation_id takrori serverda bitta natija; boshqa qatorlar o'zgarmaydi. */
    const r = await naryadUstaBajarildi({ kompaniyaId: y.kompaniyaId, naryadId: p.naryadId, versiya: p.versiya, operationId: y.id, qatorlar: p.qatorlar, tugadi: p.tugadi === true, izoh: p.izoh ?? null });
    if (r.ok) return { ok: true };
    return { ok: false, qayta: vaqtinchalikXato(r.code), xato: vaqtinchalikXato(r.code) ? ustaXatoMatni(r) : 'Naryad o‘zgargan yoki ruxsat yo‘q — ro‘yxatni yangilab qayta urinib ko‘ring.' };
  }
  const p = y.payload;
  const r = y.tur === 'fakt'
    ? await sbUstaQoralamaYoz({ kompaniyaId: y.kompaniyaId, obyektId: y.obyektId, sana: String(p.sana), qatorlar: p.qatorlar as Array<{ qator_id: number; hajm: number }>, izoh: (p.izoh as string) ?? null, fotoHujjatId: fotoId, operationId: y.id })
    : await sbUstaZayavkaYoz({ kompaniyaId: y.kompaniyaId, obyektId: y.obyektId, nomi: String(p.nomi), miqdor: Number(p.miqdor), birlik: (p.birlik as string) ?? null, kerakSana: (p.kerak_sana as string) ?? null, izoh: (p.izoh as string) ?? null, operationId: y.id });
  if (r.ok) return { ok: true };
  return { ok: false, qayta: vaqtinchalikXato(r.code), xato: ustaXatoMatni(r) };
}

/** fakt.write bor foydalanuvchi qoralamasiz — to'g'ridan-to'g'ri mavjud fakt yo'li (idempotent). */
export async function faktTogriYoz(y: NavbatYozuv): Promise<YuborNatija> {
  const p = y.payload;
  /* Foto ham yo'qolmasin: fakt_yoz_v2 da foto maydoni yo'q, shuning uchun foto obyekt hujjatlariga yuklanadi
   * va izohda raqami bilan qayd etiladi (oldin to'g'ridan-to'g'ri yo'lda foto jim tashlab yuborilardi). */
  const fotoId = await ishSurati(y);
  if (fotoId === 'keyin') return SURAT_KEYIN;
  const asosIzoh = (p.izoh as string) ?? 'Telefondan (Bugun)';
  const izoh = fotoId != null ? `${asosIzoh} · foto: hujjat ${fotoId}` : asosIzoh;
  /* Fakt manbasi (WP-15): usta ekrani tanlagan bo'lsa (server funksiyasi bor) - fakt yozilgach manba ham yoziladi. Navbat oflayn bo'lsa ham payload bilan ketadi. */
  const mt = typeof p.manba === 'string' && (TANLANADIGAN_MANBA as readonly string[]).includes(p.manba) ? (p.manba as ManbaYozuv['manba']) : null;
  const manba = mt ? { manba: mt, kim: typeof p.kelishdi_kim === 'string' && p.kelishdi_kim.trim() ? p.kelishdi_kim.trim() : null, kompaniyaId: y.kompaniyaId } : undefined;
  const r = await sbFaktYoz({ obyektId: y.obyektId, sana: String(p.sana), operationId: y.id, qatorlar: p.qatorlar as Array<{ qator_id: number; hajm: number }>, izoh, manba });
  if (r.ok) return { ok: true };
  return { ok: false, qayta: vaqtinchalikXato(r.code), xato: ustaXatoMatni(r) };
}

/**
 * Usta o'z naryadlari (berildi, yuborildi, qabul, hisoblandi — so'nggilari). RPC faqat self.work.write egasiga O'Z naryadlarini beradi.
 * Bitta o'qish (4 ro'yxat parallel) + har naryad tafsiloti; xato/ruxsat yo'q — null (chaqiruvchi eski ko'rinishga qaytadi).
 */
export async function ustaNaryadlarOl(kompaniyaId: number, obyektId?: number): Promise<Naryad[] | null> {
  const f = (holat: 'berildi' | 'bajarildi' | 'qabul' | 'hisoblandi', limit: number) => naryadlarOl(kompaniyaId, { obyektId, holat, limit });
  const [a, b, c, d] = await Promise.all([f('berildi', 30), f('bajarildi', 30), f('qabul', 10), f('hisoblandi', 5)]);
  if (!a || !b || !c || !d) return null;
  const to = await Promise.all([...a, ...b, ...c, ...d].map((x) => naryadOl(kompaniyaId, x.id)));
  return to.filter((x): x is Naryad => x != null);
}
