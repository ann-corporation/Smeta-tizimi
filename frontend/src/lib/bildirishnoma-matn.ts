/**
 * bildirishnoma-matn.ts — bildirishnoma mavzusi → odam o'qiydigan matn (o'zbek lotin = i18n kaliti) va sahifa havolasi.
 * Bitta manba: ilova qo'ng'iroqchasi (Qongiroqcha) va Telegram yetkazuvchisi (functions/_shared/bildirishnoma-yetkaz.ts).
 * Tarjima: src/i18n/lugat/qism/bildirishnoma.json (ru/en). Sof modul — DOM/fetch yo'q.
 */

/** Mavzu → o'zbek lotin matn (t() kaliti). Yangi mavzu qo'shilsa — shu yerga va bildirishnoma.json ga. */
export const BILDIRISHNOMA_MATN: Readonly<Record<string, string>> = {
  'hujjat.tasdiq_kutmoqda': 'Hujjat tasdiqingizni kutmoqda',
  'hujjat.tasdiqlandi': 'Hujjat tasdiqlandi',
  'hujjat.rad_etildi': 'Hujjat rad etildi',
  'hujjat.qaytarildi': 'Hujjat qayta ishlashga qaytarildi',
  'hujjat.xat_keldi': 'Sizga yangi xat keldi',
  'hujjat.muddat_yaqin': 'Hujjat muddati yaqinlashmoqda',
  'hujjat.muddat_otdi': 'Hujjat muddati o‘tib ketdi',
  'chizma.chiqdi': 'Yangi chizma revizyasi chiqarildi',
  'tekshiruv.yuborildi': 'Texnadzor F-2 ni ko‘rib chiqdi',
  'tekshiruv.qaror': 'PTO texnadzor taklifi bo‘yicha qaror qildi',
  'tekshiruv.akt_yangilandi': 'F-2 yangilandi: o‘zgarishlarni ko‘ring',
  'narx.sakrash': 'Resurs narxi keskin o‘zgardi',
  'chizma.qaror': 'Chizma revizyasi bo‘yicha qaror keldi',
  'tomon.taqdim': 'Sizga yangi taqdim keldi',
  'tomon.qaror': 'Taqdim bo‘yicha qaror keldi',
  'tomon.murojaat_qoralama': 'Predpisaniya qoralamasi tasdiqingizni kutmoqda',
  'nazorat.texnik_qaror': 'Texnik nazorat qarori chiqdi — navbat sizda',
  'nazorat.vakolat': 'Sizga texnik nazorat vakolati berildi',
  'akt.tasdiqlandi': 'F-2 tasdiqlandi',
  'akt.rad_etildi': 'F-2 rad etildi',
  'akt.bekor_qilindi': 'F-2 bekor qilindi',
  'kafolat.muddat_yaqin': 'Kafolat yoki polis muddati yaqinlashmoqda',
  'kafolat.muddat_otdi': 'Kafolat yoki polis muddati tugadi',
  'nuqson.yangi': 'Yangi nuqson bildirildi',
  'nuqson.holat': 'Nuqson holati oʻzgardi',
  'nuqson.muddat_yaqin': 'Nuqsonni bartaraf etish muddati yaqin',
  'nuqson.muddat_otdi': 'Nuqsonni bartaraf etish muddati oʻtdi',
  'topshirish.holat': 'UK ga topshirish holati oʻzgardi',
  'xavfsizlik.yangi_qurilma': 'Yangi qurilmadan kirildi',
  'hse.guvohnoma_yaqin': 'Guvohnoma yoki tibbiy ko‘rik muddati yaqinlashmoqda',
  'hse.guvohnoma_tugadi': 'Guvohnoma yoki tibbiy ko‘rik muddati tugadi',
  'taminot.kechikdi': 'So‘ralgan material muddatida yetib kelmadi',
  'buyurtma.kechikdi': 'Buyurtmaning yetkazish muddati o‘tdi',
  'buyurtma.topshirish_kechikdi': 'Xaridorga yetkazish muddati o‘tdi',
  'yuk.kechikdi': 'Yuk belgilangan muddatda yetib bormadi',
  'darvoza.hodisa': 'Darvozadan xavf haqida xabar keldi',
  'darvoza.material_toxtatildi': 'Darvozada propuski yo‘q material to‘xtatildi',
  'darvoza.yuk_keldi': 'Kutilgan yuk darvozaga keldi',
};

/** Muddat qatori (Telegram matnida va ro'yxatda). */
export const MUDDAT_MATN = 'Muddat: {muddat}';

/** Mavzu uchun matn kaliti; noma'lum mavzu — null (chaqiruvchi o'z zaxirasini ishlatadi). */
export function bildirishnomaMatnKaliti(mavzu: string): string | null {
  return Object.prototype.hasOwnProperty.call(BILDIRISHNOMA_MATN, mavzu) ? BILDIRISHNOMA_MATN[mavzu] : null;
}

const musbatId = (v: unknown): number | null => {
  const n = typeof v === 'string' && /^\d{1,15}$/.test(v) ? Number(v) : v;
  return typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? n : null;
};

/** Bildirishnoma bosilganda o'tadigan sahifa: aniq havola → hujjatning o'zi (xat/zanjir) → mavzu bo'limi. */
export function bildirishnomaHavolasi(b: { havola?: string | null; mavzu: string; parametrlar?: Record<string, unknown> | null }): string | null {
  if (b.havola && b.havola.startsWith('/')) return b.havola;
  const p = b.parametrlar ?? {};
  if (b.mavzu.startsWith('hujjat.')) {
    const xat = musbatId(p.xat_id);
    if (xat) return `/admin/hujjat-aylanish?xat=${xat}`;
    const zanjir = musbatId(p.zanjir_id);
    if (zanjir) return `/admin/hujjat-aylanish?zanjir=${zanjir}`;
    if (musbatId(p.murojaat_id)) return '/admin/murojaatlar';
    const pretenziya = musbatId(p.pretenziya_id); const shartnoma = musbatId(p.shartnoma_id);
    if (pretenziya && shartnoma) return `/admin/shartnoma-liniya?shartnoma=${shartnoma}&pretenziya=${pretenziya}`;
    return '/admin/hujjat-aylanish';
  }
  if (b.mavzu.startsWith('tekshiruv.')) {
    const tok = typeof p.token === 'string' && /^[A-Za-z0-9_-]{22}$/.test(p.token) ? p.token : null;
    const akt = musbatId(p.akt_id); const ob = musbatId(p.obyekt_id);
    if (b.mavzu === 'tekshiruv.yuborildi') return akt && ob ? `/admin/f2-tayyorlash?obyekt=${ob}&akt=${akt}` : '/admin/f2-tayyorlash';
    return tok ? `/tekshiruv/${tok}` : null;
  }
  if (b.mavzu.startsWith('akt.')) {
    const akt = musbatId(p.akt_id); const ob = musbatId(p.obyekt_id);
    return akt && ob ? `/admin/f2-tayyorlash?obyekt=${ob}&akt=${akt}` : '/admin/f2-tayyorlash';
  }
  if (b.mavzu.startsWith('narx.')) { const ob = musbatId(p.obyekt_id); return ob ? `/admin/holat/${ob}` : null; }
  if (b.mavzu.startsWith('kafolat.') || b.mavzu.startsWith('nuqson.') || b.mavzu.startsWith('topshirish.')) {
    const bitim = musbatId(p.bitim_id);
    return bitim ? `/admin/bitimlar?bitim=${bitim}` : '/admin/bitimlar';
  }
  if (b.mavzu === 'taminot.kechikdi') return '/admin/xarid';
  if (b.mavzu === 'buyurtma.kechikdi') return '/admin/logistika';
  if (b.mavzu === 'buyurtma.topshirish_kechikdi') return '/admin/yetkazuvchi';
  if (b.mavzu === 'yuk.kechikdi') { const id = musbatId(p.yuk_id); return id ? `/admin/yuk-birjasi?id=${id}` : '/admin/yuk-birjasi'; }
  if (b.mavzu.startsWith('darvoza.')) { const ob = musbatId(p.obyekt_id); return ob ? `/admin/darvoza?obyekt=${ob}` : '/admin/darvoza'; }
  if (b.mavzu === 'xavfsizlik.yangi_qurilma') return '/admin/akkaunt?bolim=xavfsizlik';
  if (b.mavzu.startsWith('hse.')) return '/admin/hr?tab=mehnat&bolim=guvohnoma';
  if (b.mavzu === 'nazorat.texnik_qaror') { const tq = musbatId(p.taqdim_id); return tq ? `/admin/taqdimlar?id=${tq}` : '/admin/kutilmoqda'; }
  if (b.mavzu === 'nazorat.vakolat') return '/admin/kutilmoqda';
  if (b.mavzu.startsWith('chizma.')) return '/admin/chizmalar';
  if (b.mavzu.startsWith('tomon.')) {
    // Tomon hodisasi payload'i (t2_tomon_hodisa → t2_outbox): taqdim_id / murojaat_id. Aniq hujjatni ochamiz.
    const murojaat = musbatId(p.murojaat_id);
    if (murojaat) return `/admin/murojaatlar?id=${murojaat}`;
    const taqdim = musbatId(p.taqdim_id);
    if (taqdim) {
      // Qaror/qaytarish — yuborgan tomonga keladi (Yuborilgan); qolganlari — qabul qiluvchiga (Kelgan).
      const yuborgan = b.mavzu === 'tomon.qaror' || b.mavzu === 'tomon.qaytarish';
      return `/admin/taqdimlar?id=${taqdim}${yuborgan ? '&yonalish=yuborilgan' : ''}`;
    }
    return '/admin/murojaatlar';
  }
  return null;
}

/** YYYY-MM-DD → DD.MM.YYYY (boshqa ko'rinish — o'zgarishsiz, bo'sh — null). */
export function muddatKorinishi(v: unknown): string | null {
  if (typeof v !== 'string' || !v.trim()) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v.trim());
  return m ? `${m[3]}.${m[2]}.${m[1]}` : v.trim().slice(0, 20);
}
