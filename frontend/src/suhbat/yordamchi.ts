/** Suhbat oynasining sof yordamchilari (React yo'q): sana/vaqt, xabarlarni guruhlash, havola va @eslatma ajratish, qoralama va navbat xotirasi, rasm eskizi. */
import { t } from '../i18n/til';
import type { Kutilayotgan, Profil, Xabar } from './holat';
import type { HujjatAmal, Karta } from './api';
import { AMALLAR } from '../lib/imzo/qr-holat';

export const XATO: Record<string, string> = {
  RUXSAT_YOQ: 'Bu odam bilan yozishib bo‘lmaydi: u maxfiylik sozlamasini cheklagan yoki sizni bloklagan.',
  LIMIT: 'Juda ko‘p qidiruv. Birozdan keyin urinib ko‘ring.',
  AZO_EMAS: 'Siz bu suhbat a’zosi emassiz.',
  KOMPANIYA_YOPIQ: 'Bu kompaniya guruhi sizga yopiq.',
  MATN_UZUN: 'Xabar juda uzun (4096 belgigacha).',
  TARMOQ: 'Aloqa yo‘q. Xabar navbatda qoladi.',
  URINISH_TUGADI: 'Urinishlar tugadi — xabar yuborilmadi.',
  MUDDAT_OTDI: 'Xabarni 48 soat ichida o‘zgartirish mumkin.',
  XABAR_OCHIRILGAN: 'Bu xabar o‘chirilgan.',
  HUJJAT_YOPIQ: 'Bu hujjatni ko‘rish huquqingiz yo‘q.',
  FUNKSIYA_YOQ: 'Hujjat biriktirish serverda hali yoqilmagan.',
  KVOTA_TUGADI: 'Diskda joy tugagan. Joy bo‘shating yoki Tokenlar va obuna sahifasida diskni kengaytiring.',
  FILE_TOO_LARGE: 'Fayl 25 MB dan katta. Uni Disk bo‘limiga yuklab, havolasini yuboring.',
  MIME_REJECTED: 'Bu turdagi faylni yuborib bo‘lmaydi (dastur va skriptlar taqiqlangan).',
  EMPTY_FILE: 'Fayl bo‘sh.',
  FAYL_YOQOLDI: 'Fayl shu qurilma xotirasidan chiqib ketgan. Qaytadan tanlang.',
};
export const xatoMatn = (kod: string): string => t(XATO[kod] ?? 'Amal bajarilmadi.');

/* ---------- sana va vaqt ---------- */
const ikki = (n: number) => String(n).padStart(2, '0');
const kunBoshi = (ms: number) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
/** Kun farqi (yozgi vaqt siljishi bo'lsa ham butun). */
const kunFarq = (a: number, b: number) => Math.round((kunBoshi(b) - kunBoshi(a)) / 86_400_000);
export const soatMatn = (ms: number): string => { const d = new Date(ms); return `${ikki(d.getHours())}:${ikki(d.getMinutes())}`; };
const HAFTA = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];
const HAFTA_QISQA = ['Yak', 'Dush', 'Sesh', 'Chor', 'Pay', 'Jum', 'Shan'];
const OY = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const sana = (ms: number, hozir: number) => { const d = new Date(ms); return `${ikki(d.getDate())}.${ikki(d.getMonth() + 1)}${d.getFullYear() === new Date(hozir).getFullYear() ? '' : '.' + d.getFullYear()}`; };
/** Ro'yxat qatori: bugun — soat, kecha, shu hafta — kun nomi, keyin sana. */
export function royxatVaqti(ms: number, hozir = Date.now()): string {
  if (!ms) return '';
  const f = kunFarq(ms, hozir);
  if (f <= 0) return soatMatn(ms);
  if (f === 1) return t('Kecha');
  return f < 7 ? t(HAFTA_QISQA[new Date(ms).getDay()]) : sana(ms, hozir);
}
/** Xabarlar orasidagi kun ajratgichi. */
export function kunSarlavha(ms: number, hozir = Date.now()): string {
  const f = kunFarq(ms, hozir);
  if (f <= 0) return t('Bugun');
  if (f === 1) return t('Kecha');
  return f < 7 ? t(HAFTA[new Date(ms).getDay()]) : sana(ms, hozir);
}
export const toliqVaqt = (ms: number): string => `${sana(ms, 0)} ${soatMatn(ms)}`;
export const oyNomi = (iso: string): string => { const m = /^(\d{4})-(\d{2})/.exec(iso); return m ? `${t(OY[Number(m[2]) - 1])} ${m[1]}` : iso; };
export const isoSana = (iso: string): string => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso); return m ? `${m[3]}.${m[2]}.${m[1]}` : iso; };

/* ---------- guruhlash ---------- */
export const GURUH_ORALIQ_MS = 5 * 60_000;
export type Joylashuv = { kun: boolean; bosh: boolean; oxir: boolean };
/** Ketma-ket bir odamning (≤5 daqiqa, bir kun) xabarlari bitta to'plam: ism — birinchisida, avatar — oxirgisida. */
export function guruhla(x: readonly Pick<Xabar, 'muallif' | 'vaqt'>[]): Joylashuv[] {
  const birga = (a: typeof x[number] | undefined, b: typeof x[number] | undefined) => !!a && !!b && a.muallif === b.muallif && b.vaqt - a.vaqt <= GURUH_ORALIQ_MS && kunFarq(a.vaqt, b.vaqt) === 0;
  return x.map((m, i) => ({ kun: i === 0 || kunFarq(x[i - 1].vaqt, m.vaqt) !== 0, bosh: !birga(x[i - 1], m), oxir: !birga(m, x[i + 1]) }));
}

/* ---------- matn bo'laklari ---------- */
export type Bolak = { tur: 'matn' | 'havola' | 'eslatma'; m: string };
const BOLAK = /(https?:\/\/[^\s<>"']+)|(^|[^\p{L}\p{N}_@/.])(@[a-zA-Z0-9_]{3,32})/gu;
/** Faqat http(s) havola bo'ladi (javascript:, data: hech qachon); oxiridagi tinish belgisi havolaga kirmaydi. */
export function bolakla(matn: string): Bolak[] {
  const r: Bolak[] = []; let o = 0;
  const q = (tur: Bolak['tur'], m: string) => { if (m) r.push({ tur, m }); };
  for (const m of matn.matchAll(BOLAK)) {
    if (m[1]) { const h = m[1].replace(/[.,;:!?)\]}»”]+$/, ''); q('matn', matn.slice(o, m.index)); q('havola', h); o = m.index + h.length; }
    else { const b = m.index + m[2].length; q('matn', matn.slice(o, b)); q('eslatma', m[3]); o = b + m[3].length; }
  }
  q('matn', matn.slice(o));
  return r;
}
/** Yozilayotgan @eslatma: kursor oldidagi «@so'z» (yo'q bo'lsa null). */
export function eslatmaBoshi(matn: string, kursor: number): { bosh: number; soz: string } | null {
  const m = /(^|\s)@([a-zA-Z0-9_]*)$/.exec(matn.slice(0, kursor));
  return m ? { bosh: kursor - m[2].length - 1, soz: m[2].toLowerCase() } : null;
}
export const eslatmaMos = (p: Profil[], soz: string): Profil[] => p.filter(x => x.username && (x.username.toLowerCase().startsWith(soz) || x.ism.toLowerCase().startsWith(soz))).slice(0, 6);

/** Xabarning bir qatorli ko'rinishi (javob, tahrir, nusxa uchun). Karta xabarida birinchi qator — belgi. */
export const xabarQisqa = (x: Xabar): string => (x.ochirildi ? t('Xabar o‘chirildi') : x.media && !x.matn ? (x.media.mime.startsWith('image/') ? '📷 ' + t('Rasm') : '📎 ' + (x.media.nom ?? t('Fayl'))) : (x.matn ?? '').replace(/\s+/g, ' '));
export const xabarMatni = (x: Xabar): string => (x.karta ? (x.matn ?? '').split('\n').slice(1).join('\n') : x.matn ?? '');
/** Tahrir: o'z matnli xabari, 48 soat; uzatilgan va hujjat kartasi — yo'q. Server ham shuni tekshiradi. */
export const MUDDAT_MS = 48 * 3_600_000;
export const tahrirMumkin = (x: Xabar, men: number | null, hozir = Date.now()): boolean => x.muallif === men && !x.ochirildi && !x.forward && !x.karta && (!!x.matn || !!x.media) && hozir - x.vaqt < MUDDAT_MS;
export const ochirishMumkin = (x: Xabar, men: number | null, admin: boolean, hozir = Date.now()): boolean => !x.ochirildi && ((x.muallif === men && hozir - x.vaqt < MUDDAT_MS) || admin);

export function hajmMatn(b: number): string {
  return b < 1024 ? `${b} B` : b < 1024 * 1024 ? `${Math.round(b / 1024)} KB` : `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

/* ---------- hujjat kartasi ---------- */
const TUR_NOMI: Record<string, string> = { t2_akt: 'F-2', t2_aosr: 'АОСР', t2_erp_taminot: 'Zayavka' };
export const kartaTuri = (jadval: string): string => (jadval === 't2_akt' || jadval === 't2_aosr' ? TUR_NOMI[jadval] : t(TUR_NOMI[jadval] ?? 'Hujjat'));
export const kartaSarlavha = (k: Karta): string => [kartaTuri(k.jadval) + (k.raqam ? ` № ${k.raqam}` : ''), k.oy ? oyNomi(k.oy) : ''].filter(Boolean).join(' · ');
const HOLAT: Record<string, [string, 'ok' | 'warn' | 'danger' | 'info']> = {
  draft: ['Qoralama', 'warn'], submitted: ['Tasdiq kutmoqda', 'warn'], checked: ['Tekshirildi, tasdiq kutmoqda', 'warn'], rejected: ['Qaytarilgan', 'danger'],
  approved: ['Tasdiqlangan', 'ok'], cancelled: ['Bekor qilingan', 'danger'], superseded: ['Yangisi bilan almashtirilgan', 'danger'], procurement: ['Xaridda', 'info'],
  ordered: ['Buyurtma berilgan', 'info'], partially_delivered: ['Qisman yetkazilgan', 'info'], delivered: ['Yetkazilgan', 'ok'], closed: ['Yopilgan', 'ok'],
  yangi: ['Qoralama', 'warn'], imzolandi: ['Imzolangan', 'ok'], tasdiqlangan: ['Tasdiqlangan', 'ok'],
};
const UMUMIY: Record<string, [string, 'ok' | 'warn' | 'danger' | 'info']> = { amalda: ['Amalda', 'ok'], qoralama: ['Tasdiqlanmagan', 'warn'], bekor: ['Bekor qilingan', 'danger'], almashtirilgan: ['Yangisi bilan almashtirilgan', 'danger'] };
/** Umumiy holat bekor/almashtirilgan bo'lsa u ustun; aks holda ichki bosqich aniqroq. Noma'lum kod — umumiy holat. */
export function kartaHolati(k: Karta): { matn: string; rang: 'ok' | 'warn' | 'danger' | 'info' } | null {
  const h = k.holat === 'bekor' || k.holat === 'almashtirilgan' ? UMUMIY[k.holat] : HOLAT[k.ichki_holat ?? ''] ?? UMUMIY[k.holat ?? ''];
  return h ? { matn: t(h[0]), rang: h[1] } : null;
}
const manzil = (a: HujjatAmal | null | undefined, k: Karta): string | null => {
  if (!a) return null;
  if (a.kalit === 'zayavka_tasdiqla') return '/admin/xarid';
  if (a.kalit === 'zanjir') return a.id ? `/admin/hujjat-aylanish?zanjir=${a.id}` : null;
  if (a.kalit === 'taqdim') return a.id ? `/admin/taqdimlar?id=${a.id}` : null;
  if (a.kalit === 'tekshiruv') return a.token ? `/tekshiruv/${a.token}` : null;
  return AMALLAR[a.kalit]?.havola({ token: a.token ?? '', id: a.id ?? null, m: { jadval: k.jadval, id: k.id, obyekt_id: k.obyekt_id ?? null } }) ?? null;
};
/** Kartadagi bitta tugma: kutilayotgan amal bo'lsa — shu; bo'lmasa «Ochish». Ochadigan sahifa bo'lmasa null (tugma chiqmaydi). */
export function kartaTugma(k: Karta): { nom: string; yol: string; amal: boolean } | null {
  const a = manzil(k.amal, k);
  if (k.amal && a) return { nom: t(k.amal.kalit === 'zayavka_tasdiqla' ? 'Zayavkani tasdiqlash' : AMALLAR[k.amal.kalit]?.nom ?? 'Ochish'), yol: a, amal: true };
  const o = manzil(k.ochish, k) ?? (k.egasi ? manzil({ kalit: k.jadval === 't2_akt' ? 'f2_tasdiqla' : k.jadval === 't2_aosr' ? 'aosr_yakunla' : 'zayavka_tasdiqla' }, k) : null);
  return o ? { nom: t('Ochish'), yol: o, amal: false } : null;
}

/* ---------- qurilma xotirasi (foydalanuvchi bo'yicha) ---------- */
const Q = 'suhbat-qoralama:', N = 'suhbat-navbat:';
const oqi = <T,>(k: string, sukut: T): T => { try { const v = JSON.parse(localStorage.getItem(k) ?? 'null') as T | null; return v ?? sukut; } catch { return sukut; } };
const yoz = (k: string, v: unknown, bosh: boolean) => { try { if (bosh) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* xotira yopiq yoki to'lgan */ } };
export const qoralamalarOl = (men: number): Record<string, string> => {
  const v = oqi<Record<string, unknown>>(Q + men, {});
  return Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === 'string'));
};
export const qoralamalarYoz = (men: number, q: Record<string, string>): void => yoz(Q + men, q, Object.keys(q).length === 0);
/** Navbat: varaq yopilsa/yangilansa ham matn va kartalar yo'qolmaydi (faylni brauzer saqlab turmaydi). */
export const navbatOl = (men: number): Kutilayotgan[] => {
  const v = oqi<unknown>(N + men, []);
  return Array.isArray(v) ? (v as Kutilayotgan[]).filter(k => k && typeof k.klient_id === 'string' && typeof k.suhbat === 'string' && typeof k.matn === 'string' && !k.fayl) : [];
};
export const navbatYoz = (men: number, k: Kutilayotgan[]): void => { const s = k.filter(x => !x.fayl); yoz(N + men, s, s.length === 0); };

/* ---------- rasm eskizi ---------- */
/** Kichik JPEG (≤240 px, ≤16 000 belgi): asl rasm yuklanguncha pufakda ko'rinadi. Bo'lmasa null — rasm baribir yuboriladi. */
export async function eskizYasa(f: File): Promise<string | null> {
  if (!/^image\/(jpe?g|png|webp|gif)$/.test(f.type) || typeof createImageBitmap !== 'function') return null;
  try {
    const b = await createImageBitmap(f);
    for (const [tom, sifat] of [[240, 0.6], [160, 0.5], [96, 0.4]] as const) {
      const k = Math.min(1, tom / Math.max(b.width, b.height)); const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k));
      const g = c.getContext('2d'); if (!g) return null;
      g.drawImage(b, 0, 0, c.width, c.height);
      const u = c.toDataURL('image/jpeg', sifat);
      if (u.length <= 16_000) return u;
    }
  } catch { /* shikastlangan rasm */ }
  return null;
}
