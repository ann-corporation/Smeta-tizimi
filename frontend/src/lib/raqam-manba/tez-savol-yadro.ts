/**
 * BEPUL SONLI SAVOLLAR (egasi qarori): oddiy «qancha?» savoli LLMsiz va tokensiz, ekranlar o'qiydigan AYNAN o'sha manbadan javoblanadi.
 * Yadro: tanish va javob matni. O'qishlar `manba` orqali beriladi — brauzerda API mijozlari (tez-savol.ts), serverda o'sha shlyuzlar
 * (functions/_shared/tez-savol-server.ts: mobil ilova va Telegram).
 * Qat'iy moslik: savolda tanilmagan so'z (obyekt nomi, boshqa oy, shartnoma …) qolsa — tanilmaydi, chunki kompaniya jamisi
 * toraytirilgan savolga javob emas. Son o'ylab topilmaydi: manba o'qilmasa «hozir hisoblab bo'lmadi» va sababi.
 */
import { t as ekranT } from '../../i18n/til';
import { hajmMatni, pulMatni } from '../format-yagona';
import { bugunToshkent } from '../aosr-sana';
import type { buxKontragentOl, buxOsvOl } from '../../api/t2-bux-hisob';
import type { rahbarPanelOl } from '../../api/t2-rahbar-panel';
import { TARIF, avansQismi, qarz, qarzQismi } from './index';
import { ishHaqiQarzi, menQarzman, pulQoldigi, soliqQarzi, yetkazuvchiQarzi } from './tort-raqam';
import { CHIZMA_TURLAR, QOSHIMCHA_TURLAR, ROL_TURLAR, YETKAZUVCHI_TURLAR, aralashIzoh, faqatUlashilgan, javobBeraOlmayman, rolHisobla, rolTani, ulashilganObyektlar, type Oqi, type RolNiyat } from './tez-rol';

export type TezNiyat =
  | { tur: 'pul' } | { tur: 'menga' } | { tur: 'qarzim' } | { tur: 'f2oy' } | { tur: 'obyekt'; royxat?: true }
  | { tur: 'ombor'; material: string }
  | RolNiyat;
const rolmi = (n: TezNiyat): n is RolNiyat => ([...ROL_TURLAR, ...QOSHIMCHA_TURLAR, ...CHIZMA_TURLAR, ...YETKAZUVCHI_TURLAR] as readonly string[]).includes(n.tur);

/** Tarjimon: brauzerda joriy til, serverda so'rovchining tili (global holat o'zgartirilmaydi). */
export type Tarjima = typeof ekranT;

export type TezJavob = { matn: string; sahifalar: Array<{ yol: string; nom: string }> };

/** Kichik harf, apostrofsiz, «f-2» → «f2». */
const tekis = (s: string) => s.toLowerCase().replace(/[‘’ʻʼ`´']/g, '').replace(/(^|\s)[fф][\s-]?2(?![0-9])/g, '$1f2');
const sozlar = (s: string) => s.split(/[^\p{L}\p{N}‘’ʻʼ`'-]+/u).filter(Boolean);

const TOLDIRUVCHI = /^(va|ва|bilan|bor|ekan|hozir|hozirda|bugun|bugungi|jami|umumiy|bizning|biz|bizda|bizdan|mening|men|menda|kompaniya|kompaniyada|kompaniyaning|ayt|ayting|aytib|korsat|korsating|ber|bering|qilib|iltimos|so?m|sum|summa|summasi|edi|esa|endi|qani|ҳозир|бор|жами|бизнинг|менинг|the|do|does|we|i|have|is|are|there|our|my|now|today|total|in|at|of|on|show|tell|me|please|сейчас|у|нас|меня|в|на|всего|сегодня|наш|наша|наши|мой|моя|покажи|скажи|какой|какая|какие|есть|и|пожалуйста|а|bormi|борми|hamma|barcha|ҳамма|барча|умумий|ozi|ўзи|hozircha|все|всех|мои|мой|all|менда|бизда|менга|менинг|курсат|кўрсат)$/;
const QANCHA = /^(qancha|qanaqa|qanday|necha|nechta|сколько|how|much|many|what|қанча|нечта|канча|qoldi|qoldiq|qoldigi|остаток|остатки|остатке|balance|soni|sanogi|количество|count|қолдиқ|сони|miqdor)/;
/** Yozuv buyrug'i — savol emas. */
const BUYRUQ = /(^| )(yoz|yozib|kirit|kiriting|qosh|qoshing|tola|tolang|toladim|chiqar|chiqim|kirim|ochir|оплати|запиши|добавь|внеси|удали|pay|add|record|delete)( |$)/;

const PUL = /^(pul|pullar|деньг|денег|money|cash|kassa|касс|bank|банк|пул|naqd|наличн|mablag)/;
const PUL_QOSH = /^(hisob|raqam|счет|счёт|account|qoldi|остат|balance)/;
const BUYURTMACHI = /^(buyurtmachi|zakazchik|заказчик|буюртмачи|customer|client)/;
const QARZ = /^(qarz|qarzi|qarzdor|долг|долж|задолж|debt|owe|owes|owed|receivable|қарз|дебитор|debitor)/;
const BIZGA = /^(menga|bizga|нам|мне|us|менга|бизга|owed)$/;
const MENIKI = /^(qarzman|qarzmiz|qarzim|qarzimiz|қарзман|қарзмиз)/;
const BIZMI = /^(мы|я|we|i|biz|men)$/;
const F2 = /^f2/;
const AKT = /^(f2|akt|акт|bajar|выполн|done|forma|форм)/;
const OMBOR = /^(ombor|sklad|склад|warehouse|stock|омбор)/;
const OBYEKT = /^(obyekt|obekt|объект|обьект|обект|object|site|stroyk|стройк)/;
/* Ro'yxat so'rovi: «qaysi obyektlarim bor», «obyektlar ro'yxati», «список объектов». */
const ROYXAT = /^(royxat|рўйхат|руйхат|список|перечень|list|qaysi|қайси|кайси|which|какие|korsat|kursat|кўрсат|курсат|покажи|show|перечисли|sanab)/;
const OY = /(^| )(bu oy\w*|shu oy\w*|joriy oy\w*|бу ой\S*|this month|в этом месяце|за этот месяц|этот месяц|этого месяца|текущ\S* месяц\S*)( |$)/u;

/** Avval rol savollari (tez-rol.ts, qat'iyroq lug'at), so'ng umumiy sonli savollar. */
export function tezSavolTani(savol: string): TezNiyat | null {
  return rolTani(savol) ?? asosiyTani(savol);
}

function asosiyTani(savol: string): TezNiyat | null {
  if (savol.length > 90) return null;
  const asl = sozlar(savol);
  const s = sozlar(tekis(savol));
  if (!s.length || s.length > 10 || BUYRUQ.test(s.join(' '))) return null;
  const bor = (re: RegExp) => s.some((w) => re.test(w));
  const faqat = (x: string[], ...re: RegExp[]) => x.every((w) => TOLDIRUVCHI.test(w) || QANCHA.test(w) || re.some((r) => r.test(w)));
  const soraydi = bor(QANCHA) || /\?\s*$/.test(savol);
  if (!soraydi && !(bor(OBYEKT) && bor(ROYXAT))) return null;

  /* Aniq ombor raqami yoki «markaziy ombor» — bu yerda emas (material deb o'qilmasin), mavjud oqimga. */
  if (bor(OMBOR) && bor(QANCHA) && !/[#№]\s*\d|markazi|марказий|центральн|central/i.test(savol)) {
    const qolgan = asl.filter((w) => { const n = tekis(w); return !(TOLDIRUVCHI.test(n) || QANCHA.test(n) || OMBOR.test(n) || /^(material|материал|qolgan|осталось|left)/.test(n)); });
    if (!qolgan.length || qolgan.length > 4) return null;
    /* Kelishik qo'shimchasi qidiruvga xalaqit beradi: «sementdan», «цемента». */
    const material = qolgan.map((w) => (w.length > 5 ? w.replace(/(dan|ning)$/i, '') : w)).map((w) => (/^[а-яё]{5,}$/i.test(w) ? w.replace(/[аяыиу]$/i, '') : w)).join(' ');
    return { tur: 'ombor', material };
  }
  if (bor(OBYEKT) && faqat(s, OBYEKT, ROYXAT)) return bor(ROYXAT) && !bor(QANCHA) ? { tur: 'obyekt', royxat: true } : { tur: 'obyekt' };
  if (bor(F2) && OY.test(s.join(' '))) {
    const qoldiq = sozlar(s.join(' ').replace(OY, ' '));
    return faqat(qoldiq, AKT) ? { tur: 'f2oy' } : null;
  }
  const mijoz = bor(BUYURTMACHI), qarzSoz = bor(QARZ) || bor(MENIKI);
  if (qarzSoz && (mijoz || bor(BIZGA))) return faqat(s, BUYURTMACHI, QARZ, BIZGA, MENIKI) ? { tur: 'menga' } : null;
  if (bor(MENIKI) || (bor(QARZ) && (bor(BIZMI) || s.some((w) => /^(наш|наши|bizning)$/.test(w))))) return faqat(s, MENIKI, QARZ, BIZMI) ? { tur: 'qarzim' } : null;
  if (bor(PUL) && faqat(s, PUL, PUL_QOSH)) return { tur: 'pul' };
  return null;
}

/** Bepul so'raladigan savollar — token tugaganda va yordamda ko'rsatiladi. */
export const BEPUL_SAVOLLAR = (t: Tarjima = ekranT) => [
  t('Kassa va bankda qancha pul bor?'), t('Buyurtmachi qarzi qancha?'), t('Men qancha qarzman?'),
  t('Bu oy F-2 qancha?'), t('Omborda sement qancha?'), t('Nechta obyekt bor?'),
];

export type TezKontekst = { kompaniyaId: number; ruxsatlar: readonly string[]; superadmin?: boolean; obyektSoni: number | null };

const son = (v: number) => `**${pulMatni(v)}**`;
export const hisoblanmadi = (sabab: string, t: Tarjima = ekranT): TezJavob => ({ matn: t('Hozir hisoblab bo‘lmadi: {s}', { s: sabab }), sahifalar: [] });
const javobQur = (t: Tarjima, matn: string, qanday: string, yol: string, nom: string): TezJavob => ({
  matn: `${matn}\n\n${t('Qanday hisoblangan')}: ${qanday}\n\n${t('Bepul — token sarflanmadi.')}`, sahifalar: [{ yol, nom }],
});

type TezOmborXato = { ok: false; code?: string; xabar?: string };

/** Ekranlar o'qiydigan manbalar. Har biri muhitga (brauzer / server) qarab beriladi. */
export type TezManba = {
  buxOsvOl: typeof buxOsvOl; buxKontragentOl: typeof buxKontragentOl; rahbarPanelOl: typeof rahbarPanelOl;
  /* Ombor mijozi turi bu yerga import qilinmaydi: u brauzer fetch'ini tortadi (functions type-gate). */
  /* Rol savollari (tez-rol.ts) uchun umumiy shlyuz o'qishi. */
  oqi: Oqi;
  omborKontekst: () => Promise<{ ok: true; omborlar: Array<{ id: number; kompaniya_id: number; nomi: string }> } | TezOmborXato>;
  omborQoldiq: (kompaniyaId: number, skladId: number, filtr: { qidir?: string }, limit: number, offset: number) =>
    Promise<{ ok: true; jami: number; qatorlar: Array<{ nomi: string; birligi: string; qoldiq: number }> } | TezOmborXato>;
  /* Kompaniya obyektlari (ekran ro'yxati manbasi): chat hali yuklamagan bo'lsa ham soni va nomlari shu yerdan. */
  obyektlar: (kompaniyaId: number) => Promise<{ ok: true; jami: number; nomlar: string[] } | { ok: false; error: string }>;
};

export async function tezSavolHisobla(n: TezNiyat, k: TezKontekst, manba: TezManba, t: Tarjima = ekranT): Promise<TezJavob> {
  const javob = (matn: string, qanday: string, yol: string, nom: string) => javobQur(t, matn, qanday, yol, nom);
  const bilmadi = (sabab: string) => hisoblanmadi(sabab, t);
  const { buxOsvOl, buxKontragentOl, rahbarPanelOl, omborKontekst, omborQoldiq } = manba;
  const kid = k.kompaniyaId;
  const mumkin = (...r: string[]) => k.superadmin || !k.ruxsatlar.length || r.some((x) => k.ruxsatlar.includes(x));
  const yoq: TezJavob = { matn: t('Bu ma’lumotni ko‘rishga ruxsatingiz yo‘q.'), sahifalar: [] };
  try {
    const bugun = bugunToshkent(), oyBoshi = `${bugun.slice(0, 7)}-01`;
    /* Buyurtmachi/nazorat kabi tomon: o'z obyekti yo'q — o'z ma'lumotidan chiqqan 0 yolg'on bo'ladi. */
    if ((n.tur === 'menga' || n.tur === 'f2oy' || n.tur === 'qarzim') && await faqatUlashilgan(manba, kid)) {
      if (n.tur !== 'qarzim') return bilmadi(javobBeraOlmayman(t));
      const r = await rolHisobla({ tur: 'pudratchiQarz' }, { kompaniyaId: kid, bugun }, manba, t);
      return 'sabab' in r ? bilmadi(r.sabab) : javob(r.gap, r.qanday, r.yol, r.yolNom);
    }
    if (rolmi(n)) {
      const r = await rolHisobla(n, { kompaniyaId: kid, bugun }, manba, t);
      return 'sabab' in r ? bilmadi(r.sabab) : javob(r.gap, r.qanday, r.yol, r.yolNom);
    }
    if (n.tur === 'pul') {
      if (!mumkin('financial.read', 'accounting.read')) return yoq;
      const r = await buxOsvOl(kid, { dan: '2000-01-01', gacha: bugun });
      if (!r.ok) return bilmadi(r.error);
      const v = Array.isArray(r.natija?.qatorlar) ? pulQoldigi(r.natija.qatorlar) : null;
      if (v == null) return bilmadi(t('Kassa va bank bo‘yicha provodka kiritilmagan.'));
      return javob(`${t('Bugun kassa va bankda')}: ${son(v)}`, t('Buxgalteriya kassa va bank hisoblari (50xx, 51xx, 52xx) bugungi qoldig‘i.'), '/admin/buxgalteriya?tab=kassa', t('Kassa'));
    }
    if (n.tur === 'menga' || n.tur === 'f2oy') {
      if (!mumkin('financial.read')) return yoq;
      const r = await rahbarPanelOl(n.tur === 'menga' ? { kompaniyaId: kid } : { kompaniyaId: kid, davrDan: oyBoshi, davrGacha: bugun });
      if (!r.ok) return bilmadi(r.error);
      if (n.tur === 'f2oy') {
        const p = r.natija.kartalar?.bajarildi?.davr;
        if (!p || p.qqs_bilan == null) return bilmadi(t('Shu oyning F-2 summasi noma’lum.'));
        return javob(`${t('Bu oy tasdiqlangan F-2 (QQS bilan)')}: ${son(p.qqs_bilan)}${await aralashIzoh('f2oy', { kompaniyaId: kid, bugun }, manba, t)}`, t('Shu oyning 1-sanasidan bugungacha tasdiqlangan F-2 aktlari, QQS bilan.'), '/admin/f2-reestr', t('F-2 reestri'));
      }
      if (!r.natija.kartalar?.debitor) return bilmadi(t('Rahbar paneli manbasini o‘qib bo‘lmadi.'));
      const q = qarz(r.natija);
      const v = qarzQismi(q.qiymat);
      if (v == null) return bilmadi(t('F-2 yoki to‘lov summasi noma’lum.'));
      const av = q.qiymat != null && q.qiymat < 0 ? avansQismi(q.qiymat) : null;
      return javob(`${t('Buyurtmachi menga qarz (QQS bilan)')}: ${son(v)}${av ? `\n${t('Yopilmagan avans')}: ${son(av)}` : ''}`, TARIF.qarz(q.asos, t), '/admin/qarzdorlik', t('Qarzdorlik'));
    }
    if (n.tur === 'qarzim') {
      if (!mumkin('financial.read', 'accounting.read')) return yoq;
      const [osv, kon] = await Promise.all([buxOsvOl(kid, { dan: '2000-01-01', gacha: bugun }), buxKontragentOl(kid, { dan: oyBoshi, gacha: bugun })]);
      if (!osv.ok) return bilmadi(osv.error);
      if (!kon.ok) return bilmadi(kon.error);
      if (!Array.isArray(osv.natija?.qatorlar) || !Array.isArray(kon.natija?.qatorlar)) return bilmadi(t('Buxgalteriyani o‘qib bo‘lmadi yoki ruxsat yo‘q.'));
      const yet = yetkazuvchiQarzi(kon.natija.qatorlar).jami, ish = ishHaqiQarzi(osv.natija.qatorlar);
      const soliq = soliqQarzi(osv.natija.qatorlar).jami;
      const v = menQarzman(yet, ish, soliq);
      if (v == null) return bilmadi(t('6010 va 6710 hisoblarida yozuv yo‘q.'));
      const kirmagan = [yet == null ? t('yetkazuvchi qarzi (6010 da yozuv yo‘q)') : null, ish == null ? t('ish haqi (6710 da yozuv yo‘q)') : null, soliq == null ? t('soliqlar (64xx, 65xx da yozuv yo‘q)') : null].filter(Boolean).join(', ');
      const ulashilgan = await aralashIzoh('qarzim', { kompaniyaId: kid, bugun }, manba, t);
      return javob(`${t('Men qarzman')}: ${son(v)}${kirmagan ? `\n${t('Kirmagan: {m}', { m: kirmagan })}` : ''}${ulashilgan}`,
        t('Yetkazib beruvchi va pudratchilar (6010, kontragent bo‘yicha) + xodimlar (6710) + soliq va ajratmalar (64xx, 65xx), buxgalteriya yozuvlaridan.'),
        '/admin/buxgalteriya?tab=hisobkitob', t('Hisob-kitob'));
    }
    if (n.tur === 'obyekt') {
      let soni = k.obyektSoni, nomlar: string[] = [];
      if (soni == null || n.royxat) {
        const r = await manba.obyektlar(kid);
        if (!r.ok) return bilmadi(r.error);
        soni = r.jami; nomlar = r.nomlar;
      }
      /* Ekranlar kabi: o'z obyektlari + sizga ulashilganlari (tomon grant). */
      const u = await ulashilganObyektlar(manba.oqi, kid);
      if (u == null && soni === 0) return bilmadi(t('Sizga ulashilgan obyektlarni o‘qib bo‘lmadi — bu savolga hali javob bera olmayman.'));
      const ulash = u?.size ?? 0;
      const jami = soni + ulash;
      const hammasi = [...nomlar, ...[...(u?.values() ?? [])].map((x) => `${x} (${t('sizga ulashilgan')})`)];
      const qator = n.royxat && hammasi.length ? `\n${hammasi.slice(0, 20).map((x) => `- ${x}`).join('\n')}${jami > 20 ? `\n${t('Yana {n} ta', { n: jami - 20 })}` : ''}` : '';
      const izoh = ulash ? ` (${t('o‘zingizniki: {a}, sizga ulashilgan: {b}', { a: soni, b: ulash })})`
        : u == null ? `\n${t('Sizga ulashilgan obyektlarni o‘qib bo‘lmadi — ular sanalmagan.')}` : '';
      return javob(`${t('Obyektlar soni')}: **${jami}**${izoh}${qator}`, t('Joriy kompaniyada sizga ko‘rinadigan obyektlar: o‘zingizniki va ulashilganlari.'), '/admin/obyektlar', t('Obyektlar'));
    }
    if (!mumkin('warehouse.read', 'warehouse.write')) return yoq;
    const kon = await omborKontekst();
    if (!kon.ok) return bilmadi(kon.xabar ?? kon.code ?? t('Omborni o‘qib bo‘lmadi.'));
    const omborlar = (Array.isArray(kon.omborlar) ? kon.omborlar : []).filter((o) => o.kompaniya_id === kid);
    if (!omborlar.length) return bilmadi(t('Bu kompaniyada sizga ochiq ombor yo‘q.'));
    const qatorlar: string[] = [];
    for (const o of omborlar.slice(0, 10)) {
      const r = await omborQoldiq(kid, o.id, { qidir: n.material }, 5, 0);
      if (!r.ok) return bilmadi(r.xabar ?? r.code ?? t('Omborni o‘qib bo‘lmadi.'));
      if (!Array.isArray(r.qatorlar)) return bilmadi(t('Omborni o‘qib bo‘lmadi.'));
      for (const q of r.qatorlar) qatorlar.push(`- ${o.nomi} · ${q.nomi}: **${hajmMatni(q.qoldiq)}** ${q.birligi}`);
      if (r.jami > r.qatorlar.length) qatorlar.push(`- ${o.nomi}: ${t('yana {n} ta mos material bor — omborda ko‘ring', { n: r.jami - r.qatorlar.length })}`);
    }
    if (!qatorlar.length) return javob(t('Omborda «{m}» topilmadi.', { m: n.material }), t('Ombor kirim-chiqim yozuvlaridagi nomlar bo‘yicha qidirildi.'), '/admin/logistika', t('Ombor'));
    const kop = omborlar.length > 10 ? `\n${t('Faqat birinchi 10 ombor ko‘rildi.')}` : '';
    return javob(`${qatorlar.join('\n')}${kop}`, t('Har omborda: kirim − chiqim (bekor qilingan yozuvlarsiz).'), '/admin/logistika', t('Ombor'));
  } catch (e) {
    return bilmadi(e instanceof Error ? e.message : String(e));
  }
}
