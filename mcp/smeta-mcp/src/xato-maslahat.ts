/**
 * Xatoni amalga aylantirish: texnik xato matni (pg kodi, RPC kodi) → «nima bo'ldi» + «Maslahat: nima qilish kerak».
 * Sof funksiya (testlanadi); biznes mantiq yo'q — faqat matn yo'riqnomasi. Matnda allaqachon «Maslahat:» bo'lsa, qayta qo'shilmaydi.
 */
const QOIDALAR: Array<[RegExp, string]> = [
  [/VAQT_OSHDI|statement timeout|57014/i, 'Maslahat: torroq filtr (obyekt_id, bo\'lim, davr) yoki `timeout_ms` (≤30000) bilan qayta urining; yozishda dry_run va kichik bo\'laklar.'],
  [/BLOKIROVKA|lock timeout|55P03/i, 'Maslahat: 10–30 s kutib qayta urining; saytda shu obyekt hisoblanayotgan bo\'lishi mumkin.'],
  [/SMETA_DB_URL/i, 'Maslahat: SMETA_DB_URL muhit o\'zgaruvchisini o\'rnating (README «Sozlash»); ulanish satri hech qayerda chop etilmaydi.'],
  [/Aktor \(t2_foydalanuvchi\.id\) o'rnatilmagan/i, 'Maslahat: `aktor` bilan foydalanuvchini toping, so\'ng `aktor_tanla(id)` ni chaqiring (yoki SMETA_AKTOR_ID).'],
  [/ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ECONNRESET|connection terminated|Connection terminated|timeout expired|57P01/i, 'Maslahat: baza bilan aloqa uzildi/sekin — 10–20 s dan so\'ng qayta urining; takrorlansa tizim_holat yoki internetni tekshiring. Yozish amali bo\'lsa, avval natijani tekshiring (snapshot_royxat), keyin qayta yuboring (operation_id bir xil bo\'lsa takror yozilmaydi).'],
  [/STALE_VERSION|VERSIYA_ESKIRGAN|FORMA3_VERSIYA_ESKIRGAN|MANBA_ESKIRGAN/i, 'Maslahat: yozuv boshqa joyda o\'zgargan — uni qayta o\'qing va joriy `kutilgan_versiya` (va manba_xesh) bilan qayta yuboring.'],
  [/RUXSAT_YOQ|PERMISSION_DENIED|FORMA3_DENIED|42501|WRITE_ROLE_REQUIRED/i, 'Maslahat: aktorda bu amal uchun ruxsat (capability/rol) yo\'q. `aktor` bilan rolni tekshiring yoki ruxsatli foydalanuvchini `aktor_tanla` qiling.'],
  [/a'zosi emas|NOT_MEMBER|AZO/i, 'Maslahat: aktor shu kompaniya a\'zosi emas — kompaniya_id ni tekshiring yoki to\'g\'ri aktorni tanlang.'],
  [/OPERATION_ID_REQUIRED/i, 'Maslahat: `operation_id` (uuid) bering — takroriy chaqiruv shunda xavfsiz (bir xil natija).'],
  [/23505|duplicate key|TAKROR/i, 'Maslahat: bunday yozuv allaqachon bor (takror). Mavjudini ro\'yxat tooli bilan toping va tahrirlang.'],
  [/23503|foreign key/i, 'Maslahat: bog\'langan yozuv (obyekt/shartnoma/akt) mavjud emas yoki boshqa yozuv unga bog\'liq — id larni tekshiring.'],
  [/22P02|invalid input syntax/i, 'Maslahat: qiymat turi noto\'g\'ri (son/sana/uuid) — sanalar YYYY-MM-DD, id lar butun son.'],
  [/42883|function .* does not exist|Funksiya topilmadi/i, 'Maslahat: RPC bu bazada yo\'q (migratsiya qo\'llanmagan bo\'lishi mumkin) yoki argument turlari mos emas — `sxema({qidir:"nom"})` bilan tekshiring.'],
  [/42P01|relation .* does not exist/i, 'Maslahat: jadval bazada yo\'q — nomni `sxema` bilan tekshiring (migratsiya qo\'llanmagan bo\'lishi mumkin).'],
  [/_NOT_FOUND|TOPILMADI|topilmadi/i, 'Maslahat: id noto\'g\'ri yoki boshqa kompaniyaga tegishli — tegishli ro\'yxat tooli bilan id ni qayta toping.'],
  [/HOLAT_INVALID|MALUMOT_INVALID|_MAYDON|_INVALID/i, 'Maslahat: majburiy maydon yoki qiymat noto\'g\'ri — tool tavsifidagi maydonlarni tekshiring (dry_run javobi aniq sababni ko\'rsatadi).'],
  [/MUZLAGAN|DEPENDENTS_EXIST|muhrlangan/i, 'Maslahat: tasdiqlangan/muhrlangan hujjat o\'zgarmaydi — tuzatish/storno yoki bog\'liq hujjatni avval bekor qilish kerak.'],
  [/TASDIQ_KERAK/i, 'Maslahat: avval dry_run (preview) natijasini foydalanuvchiga ko\'rsating; roziligidan keyin dry_run:false VA tasdiq:true bilan qayta chaqiring.'],
  [/OPERATION_ID_BOSHQA/i, 'Maslahat: bir operation_id faqat bitta amal uchun — yangi uuid yarating; avvalgi amal natijasini bir xil argument + bir xil operation_id bilan qayta yuborib oling.'],
  [/JAVOB_KATTA|toliq_emas/i, 'Maslahat: natija to\'liq emas — limit/offset yoki filtr (obyekt_id, davr) bilan toraytiring, yoki ixcham rejimni yoqing.'],
  [/Argument xatosi/i, 'Maslahat: tool tavsifidagi argument nomlari va turlariga qarang; ortiqcha kalit rad etiladi.'],
];

/** Xato matniga «Maslahat: …» qo'shadi (mos qoida bo'lsa va allaqachon yo'q bo'lsa). */
export function maslahatQosh(matn: string): string {
  if (/Maslahat:/.test(matn)) return matn;
  for (const [re, m] of QOIDALAR) if (re.test(matn)) return `${matn}\n${m}`;
  return matn;
}
