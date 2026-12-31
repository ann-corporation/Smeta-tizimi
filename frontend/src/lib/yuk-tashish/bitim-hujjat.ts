/**
 * Yuk-taksi: qabul qilingandan keyingi BITIM va HUJJAT ZANJIRI (egasi 22.12.2026: «tizim hamma narsada hujjat bilan; 2 yoki 3 tomonlama shartnoma»).
 * SOF funksiyalar: tarmoq yo'q, pul hisoblanmaydi (narx manbadan o'zgarishsiz; QQS va jami faqat hisob-yadro orqali hujjat modelida).
 *
 * Tomonlar (server t2_yb_hujjat_ol_v1, 20270212013400):
 *   ikki_haydovchi      — yuk egasi (Заказчик) + yakka haydovchi (Перевозчик);
 *   ikki_firma          — yuk egasi + logistika firmasi (Перевозчик); firma O'Z haydovchisini tayinlaydi, haydovchi — firma vakili;
 *   uch_firma_haydovchi — yuk egasi + firma + haydovchi (alohida tomon, masalan yollangan haydovchi);
 *   uch_yetkazuvchi     — yuk egasi (Заказчик / Грузополучатель) + yuk jo'natuvchi (yetkazuvchi, Грузоотправитель) + tashuvchi.
 * Imzo/tasdiq — YANGI mexanizm emas, mavjud hodisalardan o'qiladi: e'lon tasdig'i, qabul (bron), tayinlash, qadamlar (keldi/yuklandi/yetkazdi),
 * yuklash fotosi, qabul qiluvchi ismi + imzo/kod, yuk egasining yakuniy tasdig'i (yopildi), bitim suhbatidagi «imzo» kartasi (faqat hisob orqali).
 * Tizimda mexanizmi yo'q imzo «qog'ozda» deb ochiq aytiladi (o'ylab topilmaydi). Hech biri yuridik e-imzo EMAS.
 */
export type ReysRol = 'buyurtmachi' | 'tashuvchi' | 'haydovchi';
export type Sxema = 'ikki_haydovchi' | 'ikki_firma' | 'uch_firma_haydovchi' | 'uch_yetkazuvchi';
export const SXEMALAR: readonly Sxema[] = ['ikki_haydovchi', 'ikki_firma', 'uch_firma_haydovchi', 'uch_yetkazuvchi'];
export type Taraf = 'buyurtmachi' | 'tashuvchi' | 'haydovchi' | 'yuk_jonatuvchi' | 'yuk_oluvchi';

export type Rekvizit = {
  id: number; nom?: string | null; toliq_nom?: string | null; inn?: string | null; manzil?: string | null; telefon?: string | null;
  rahbar?: string | null; rahbar_lavozimi?: string | null; bosh_hisobchi?: string | null; bank?: string | null; hisob_raqam?: string | null; mfo?: string | null;
};
export type ReysHujjatMalumot = {
  mening_rolim: ReysRol; pul_korinadi: boolean;
  bron: {
    id: number; holat: string; qadam: string; yaratildi: string | null; tayinlandi_vaqt: string | null; keldi_vaqt: string | null; yuklandi_vaqt: string | null;
    yetkazildi_vaqt: string | null; qabul_nom: string | null; imzo_bor: boolean; tolov_shakli: string | null; yuklash_dalil: boolean; yetkazish_dalil: boolean;
    narx_qqs_siz: number | null; qqs_foiz: number | null;
  };
  yuk: {
    id: number; nom: string; yuk_turi: string | null; tonna: number | null; hajm_m3: number | null; a_nom: string | null; b_nom: string | null; masofa_km: number | null;
    sana_dan: string | null; sana_gacha: string | null; elon_vaqt: string | null; yopildi_vaqt: string | null; holat: string; buyurtma_id: number | null; izoh: string | null;
  };
  buyurtmachi: Rekvizit | null;
  tashuvchi: { id: number; tur: 'yakka' | 'firma'; ism: string; telefon: string | null; kompaniya: Rekvizit | null };
  haydovchi: { foydalanuvchi_id: number | null; /** Akkauntsiz haydovchi kartochkasi: qadamlarni dispetcher belgilagan, haydovchining tizimdagi imzosi yo'q. */ karta?: number; ism: string | null; guvohnoma_raqam: string | null; guvohnoma_toifa: string | null; guvohnoma_sana: string | null } | null;
  mashina: { id: number; davlat_raqami: string; turi: string | null; yuk_t: number | null; yuk_m3: number | null; marka: string | null; tirkama_raqami: string | null } | null;
  yetkazuvchi: Rekvizit | null;
  reys_hujjat: { sxema: Sxema | null; yuk_jonatuvchi_nom: string | null; yuk_oluvchi_nom: string | null; ishonchnoma_kerak: boolean | null } | null;
  bitim: { id: number; holat: string; imzolar: Array<{ rol: string; vaqt: string | null }> } | null;
};

const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const sonYoki = (v: unknown): number | null => (v == null || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);

/** Chegara tekshiruvi (qoida 16): kutilgan obyekt/ro'yxat bo'lmasa oddiy xato tashlanadi — sahifa yiqilmaydi, xato matni ko'rsatiladi. */
export function hujjatOlTekshir(x: unknown): ReysHujjatMalumot {
  if (!obj(x)) throw new Error('JAVOB_NOTOGRI');
  const rol = x.mening_rolim;
  if (rol !== 'buyurtmachi' && rol !== 'tashuvchi' && rol !== 'haydovchi') throw new Error('JAVOB_NOTOGRI');
  if (!obj(x.bron) || !obj(x.yuk) || !obj(x.tashuvchi)) throw new Error('JAVOB_NOTOGRI');
  if (x.bitim != null && (!obj(x.bitim) || !Array.isArray(x.bitim.imzolar))) throw new Error('JAVOB_NOTOGRI');
  const b = x.bron as ReysHujjatMalumot['bron'], y = x.yuk as ReysHujjatMalumot['yuk'];
  const pul = x.pul_korinadi === true;
  return {
    ...(x as unknown as ReysHujjatMalumot),
    pul_korinadi: pul,
    bron: { ...b, narx_qqs_siz: pul ? sonYoki(b.narx_qqs_siz) : null, qqs_foiz: pul ? sonYoki(b.qqs_foiz) : null, imzo_bor: b.imzo_bor === true,
      yuklash_dalil: b.yuklash_dalil === true, yetkazish_dalil: b.yetkazish_dalil === true },
    yuk: { ...y, tonna: sonYoki(y.tonna), hajm_m3: sonYoki(y.hajm_m3), masofa_km: sonYoki(y.masofa_km) },
    buyurtmachi: obj(x.buyurtmachi) ? (x.buyurtmachi as Rekvizit) : null,
    yetkazuvchi: obj(x.yetkazuvchi) ? (x.yetkazuvchi as Rekvizit) : null,
    haydovchi: obj(x.haydovchi) ? (x.haydovchi as ReysHujjatMalumot['haydovchi']) : null,
    mashina: obj(x.mashina) ? { ...(x.mashina as NonNullable<ReysHujjatMalumot['mashina']>), yuk_t: sonYoki((x.mashina as Record<string, unknown>).yuk_t) } : null,
    reys_hujjat: obj(x.reys_hujjat) ? (x.reys_hujjat as ReysHujjatMalumot['reys_hujjat']) : null,
    bitim: obj(x.bitim) ? (x.bitim as ReysHujjatMalumot['bitim']) : null,
  };
}

const bosh = (v?: string | null) => (v && v.trim() ? v.trim() : null);
export const kompaniyaNomi = (r: Rekvizit | null | undefined) => (r ? bosh(r.toliq_nom) ?? bosh(r.nom) : null);

/** Shartnoma sxemasi: tanlangan > buyurtmada yetkazuvchi bor > firma > yakka. Manba kichik matnda ko'rsatiladi. */
export function aniqSxema(m: ReysHujjatMalumot): { sxema: Sxema; manba: 'tanlangan' | 'yetkazuvchi' | 'firma' | 'yakka' } {
  const s = m.reys_hujjat?.sxema;
  if (s && (SXEMALAR as readonly string[]).includes(s)) return { sxema: s, manba: 'tanlangan' };
  if (m.yetkazuvchi) return { sxema: 'uch_yetkazuvchi', manba: 'yetkazuvchi' };
  return m.tashuvchi.tur === 'firma' ? { sxema: 'ikki_firma', manba: 'firma' } : { sxema: 'ikki_haydovchi', manba: 'yakka' };
}
export const uchTomonmi = (s: Sxema) => s === 'uch_firma_haydovchi' || s === 'uch_yetkazuvchi';

/** Sxemaga mos tanlov (yakka uchun firma sxemasi yo'q va aksincha). */
export function mumkinSxemalar(m: ReysHujjatMalumot): Sxema[] {
  return m.tashuvchi.tur === 'firma' ? ['ikki_firma', 'uch_firma_haydovchi', 'uch_yetkazuvchi'] : ['ikki_haydovchi', 'uch_yetkazuvchi'];
}

export type TomonQiymat = { taraf: Taraf; nom: string | null; manba: string; rekvizit: Rekvizit | null };

/** Tomonlar ism/nomi va MANBASI (bir marta kiritish: qayerdan to'ldi). */
export function tomonlar(m: ReysHujjatMalumot): Record<Taraf, TomonQiymat> {
  const buy = kompaniyaNomi(m.buyurtmachi);
  const tash: TomonQiymat = m.tashuvchi.tur === 'firma'
    ? { taraf: 'tashuvchi', nom: kompaniyaNomi(m.tashuvchi.kompaniya) ?? bosh(m.tashuvchi.ism), manba: 'kompaniya profili', rekvizit: m.tashuvchi.kompaniya }
    : { taraf: 'tashuvchi', nom: bosh(m.tashuvchi.ism), manba: 'haydovchi profili', rekvizit: null };
  const jon = bosh(m.reys_hujjat?.yuk_jonatuvchi_nom);
  const olu = bosh(m.reys_hujjat?.yuk_oluvchi_nom);
  return {
    buyurtmachi: { taraf: 'buyurtmachi', nom: buy, manba: 'kompaniya profili', rekvizit: m.buyurtmachi },
    tashuvchi: tash,
    haydovchi: { taraf: 'haydovchi', nom: bosh(m.haydovchi?.ism), manba: m.tashuvchi.tur === 'firma' ? 'dispetcher tayinladi' : 'haydovchi profili', rekvizit: null },
    yuk_jonatuvchi: jon ? { taraf: 'yuk_jonatuvchi', nom: jon, manba: 'reysda kiritilgan', rekvizit: null }
      : m.yetkazuvchi ? { taraf: 'yuk_jonatuvchi', nom: kompaniyaNomi(m.yetkazuvchi), manba: 'buyurtmadagi yetkazuvchi', rekvizit: m.yetkazuvchi }
        : { taraf: 'yuk_jonatuvchi', nom: buy, manba: 'yuk egasi', rekvizit: m.buyurtmachi },
    yuk_oluvchi: olu ? { taraf: 'yuk_oluvchi', nom: olu, manba: 'reysda kiritilgan', rekvizit: null } : { taraf: 'yuk_oluvchi', nom: buy, manba: 'yuk egasi', rekvizit: m.buyurtmachi },
  };
}

/** Shartnoma tomonlari sxema bo'yicha (tartib — hujjatdagi tartib). */
export function shartnomaTaraflari(s: Sxema): Taraf[] {
  if (s === 'uch_firma_haydovchi') return ['buyurtmachi', 'tashuvchi', 'haydovchi'];
  if (s === 'uch_yetkazuvchi') return ['buyurtmachi', 'yuk_jonatuvchi', 'tashuvchi'];
  return ['buyurtmachi', 'tashuvchi'];
}

/* ───────── Hujjat zanjiri ───────── */
export type YukHujjatKalit = 'yuk_zayavka' | 'yuk_shartnoma' | 'yuk_ishonchnoma' | 'yuk_ttn' | 'yuk_putevoy' | 'yuk_akt' | 'yuk_sverka';
export const YUK_HUJJATLARI: readonly YukHujjatKalit[] = ['yuk_zayavka', 'yuk_shartnoma', 'yuk_ishonchnoma', 'yuk_ttn', 'yuk_putevoy', 'yuk_akt', 'yuk_sverka'];
export type ImzoHolat = 'bajarildi' | 'kutilmoqda' | 'qogozda';
export type Imzo = { taraf: Taraf; holat: ImzoHolat; vaqt: string | null; manba: string };
/** Yetishmaydigan maydon va u DOIMIY qayerda turadi. ozim — joriy foydalanuvchi shu yerda to'ldira oladi. */
export type Joy = 'kompaniya' | 'mashina' | 'haydovchi' | 'reys' | 'buyurtma' | 'qogozda';
export type Yetishmaydi = { kalit: string; nom: string; joy: Joy; ozim: boolean };
export type HujjatHolat = 'kerak_emas' | 'kutilmoqda' | 'yetishmaydi' | 'tayyor' | 'imzolangan' | 'davr';
export type ZanjirQator = { kalit: YukHujjatKalit; kerak: boolean; holat: HujjatHolat; imzolar: Imzo[]; yetishmaydi: Yetishmaydi[]; izoh: string | null };

const bajar = (taraf: Taraf, vaqt: string | null | undefined, manba: string, shart = true): Imzo =>
  ({ taraf, holat: vaqt && shart ? 'bajarildi' : 'kutilmoqda', vaqt: vaqt && shart ? vaqt : null, manba });
const qogoz = (taraf: Taraf, manba = 'tizimda tasdiq mexanizmi yo‘q — qog‘ozda imzo'): Imzo => ({ taraf, holat: 'qogozda', vaqt: null, manba });

/** Ishonchnoma (доверенность на получение ТМЦ) kerakmi: odam aytgan bo'lsa shu; aks holda yuk boshqa jo'natuvchidan olinsa (uch_yetkazuvchi). */
export function ishonchnomaKerak(m: ReysHujjatMalumot, s: Sxema): boolean {
  const k = m.reys_hujjat?.ishonchnoma_kerak;
  return k == null ? s === 'uch_yetkazuvchi' : k;
}

function rekvizitYetishmaydi(r: Rekvizit | null, nom: string, ozim: boolean, bank: boolean, prefiks: string): Yetishmaydi[] {
  const y: Yetishmaydi[] = [];
  const add = (k: string, n: string) => y.push({ kalit: `${prefiks}.${k}`, nom: `${nom}: ${n}`, joy: 'kompaniya', ozim });
  if (!r) { add('nom', 'nomi'); return y; }
  if (!kompaniyaNomi(r)) add('nom', 'to‘liq nomi');
  if (!bosh(r.inn)) add('inn', 'STIR (ИНН)');
  if (!bosh(r.manzil)) add('manzil', 'yuridik manzil');
  if (!bosh(r.rahbar)) add('rahbar', 'rahbar F.I.Sh.');
  if (bank && !bosh(r.hisob_raqam)) add('hisob_raqam', 'hisob raqami');
  if (bank && !bosh(r.bank)) add('bank', 'bank');
  if (bank && !bosh(r.mfo)) add('mfo', 'MFO');
  return y;
}

/** Reysning to'liq hujjat zanjiri: har hujjat kerakmi, holati, kim imzoladi / kim kutilmoqda, nima yetishmaydi va u qayerda to'ldiriladi. */
export function hujjatZanjiri(m: ReysHujjatMalumot): ZanjirQator[] {
  const { sxema } = aniqSxema(m);
  const b = m.bron, rol = m.mening_rolim;
  const firma = m.tashuvchi.tur === 'firma';
  const menBuy = rol === 'buyurtmachi', menTash = rol === 'tashuvchi', menHayd = rol === 'haydovchi';
  const bankKerak = m.pul_korinadi;
  const yetkazildi = !!b.yetkazildi_vaqt;
  const buyRek = rekvizitYetishmaydi(m.buyurtmachi, 'Yuk egasi', menBuy, bankKerak, 'buyurtmachi');
  const tashRek = firma ? rekvizitYetishmaydi(m.tashuvchi.kompaniya, 'Tashuvchi', menTash, bankKerak, 'tashuvchi') : [];
  const mashina: Yetishmaydi[] = [];
  if (!m.mashina) mashina.push({ kalit: 'mashina', nom: 'Mashina', joy: 'mashina', ozim: menTash });
  else if (!bosh(m.mashina.marka)) mashina.push({ kalit: 'mashina.marka', nom: 'Mashina markasi', joy: 'mashina', ozim: menTash });
  const haydovchi: Yetishmaydi[] = [];
  if (!m.haydovchi) haydovchi.push({ kalit: 'haydovchi', nom: firma ? 'Haydovchi tayinlanmagan' : 'Haydovchi', joy: 'haydovchi', ozim: menTash });
  else if (!bosh(m.haydovchi.guvohnoma_raqam)) haydovchi.push({ kalit: 'haydovchi.guvohnoma', nom: 'Haydovchilik guvohnomasi raqami', joy: 'haydovchi', ozim: menTash || menHayd });
  const narx: Yetishmaydi[] = m.pul_korinadi && b.narx_qqs_siz == null ? [{ kalit: 'narx', nom: 'Kelishilgan narx', joy: 'reys', ozim: false }] : [];
  const tonna: Yetishmaydi[] = m.yuk.tonna == null && m.yuk.hajm_m3 == null ? [{ kalit: 'yuk.tonna', nom: 'Yuk og‘irligi yoki hajmi', joy: 'buyurtma', ozim: false }] : [];
  const t = tomonlar(m);
  const jonatuvchiYoq: Yetishmaydi[] = sxema === 'uch_yetkazuvchi' && t.yuk_jonatuvchi.manba === 'yuk egasi'
    ? [{ kalit: 'reys.yuk_jonatuvchi', nom: 'Yuk jo‘natuvchi (yetkazuvchi)', joy: 'reys', ozim: menBuy || menTash }] : [];

  const qatorlar: ZanjirQator[] = [];
  const qosh = (kalit: YukHujjatKalit, kerak: boolean, imzolar: Imzo[], yetishmaydi: Yetishmaydi[], opts: { kutilmoqda?: boolean; davr?: boolean; izoh?: string | null } = {}) => {
    let holat: HujjatHolat;
    if (!kerak) holat = 'kerak_emas';
    else if (opts.davr) holat = 'davr';
    else if (opts.kutilmoqda) holat = 'kutilmoqda';
    else if (yetishmaydi.some((y) => y.joy !== 'qogozda')) holat = 'yetishmaydi';
    else if (imzolar.every((i) => i.holat !== 'kutilmoqda')) holat = 'imzolangan';
    else holat = 'tayyor';
    qatorlar.push({ kalit, kerak, holat, imzolar: kerak ? imzolar : [], yetishmaydi: kerak ? yetishmaydi : [], izoh: opts.izoh ?? null });
  };

  // 1. Заявка (договор-заявка): e'lon tasdig'i + qabul — mavjud ikki tasdiq.
  qosh('yuk_zayavka', true, [
    bajar('buyurtmachi', m.yuk.elon_vaqt, 'e’lon tasdig‘i («Mashina chaqirish» → «Tasdiqlash»)'),
    bajar('tashuvchi', b.yaratildi, 'buyurtmani qabul qilish'),
  ], [...narx, ...tonna], { izoh: 'Bir martalik reysda zayavka shartnoma o‘rnida (договор-заявка) ishlatilishi mumkin — huquqshunos tasdig‘i kerak.' });

  // 2. Договор перевозки (2 yoki 3 tomon). Imzo: bitim reestridagi «imzo» kartasi (faqat hisob orqali); uchinchi tomon — qog'ozda.
  const bitimImzo = (bRol: 'buyurtmachi' | 'ijrochi') => m.bitim?.imzolar.find((x) => x.rol === bRol)?.vaqt ?? null;
  const shImzo: Imzo[] = shartnomaTaraflari(sxema).map((taraf) => {
    if (taraf === 'buyurtmachi' && m.bitim) return bajar(taraf, bitimImzo('buyurtmachi'), 'bitim suhbatidagi «imzo» kartasi');
    if (taraf === 'tashuvchi' && m.bitim) return bajar(taraf, bitimImzo('ijrochi'), 'bitim suhbatidagi «imzo» kartasi');
    if ((taraf === 'buyurtmachi' || taraf === 'tashuvchi') && firma) return { taraf, holat: 'kutilmoqda', vaqt: null, manba: 'avval reysni bitimlar reestriga yozing' };
    if (taraf === 'tashuvchi' && !firma) return qogoz(taraf, 'yakka haydovchi bitim reestri tomoni emas (kompaniya emas) — qog‘ozda imzo');
    if (taraf === 'buyurtmachi') return qogoz(taraf, 'tashuvchi yakka — qog‘ozda imzo');
    return qogoz(taraf);
  });
  qosh('yuk_shartnoma', true, shImzo, [...buyRek, ...tashRek, ...jonatuvchiYoq, ...narx, ...(sxema === 'uch_firma_haydovchi' ? haydovchi : [])]);

  // 3. Доверенность (М-2 shakli): yuk boshqa jo'natuvchidan olinganda.
  const ishon = ishonchnomaKerak(m, sxema);
  qosh('yuk_ishonchnoma', ishon, [qogoz('buyurtmachi', 'rahbar va bosh hisobchi imzosi, muhr — qog‘ozda'), qogoz('haydovchi', 'ishonchnoma oluvchining namuna imzosi — qog‘ozda')],
    [...buyRek.filter((y) => !y.kalit.endsWith('.bank') && !y.kalit.endsWith('.mfo') && !y.kalit.endsWith('.hisob_raqam')), ...haydovchi,
      { kalit: 'haydovchi.pasport', nom: 'Haydovchi pasporti (seriya, raqam)', joy: 'qogozda', ozim: false }],
    { izoh: ishon ? null : 'Yuk egasining o‘zidan olinadi — ishonchnoma shart emas.' });

  /* Kartochkali haydovchi tizimga kirmaydi: qadamni dispetcher belgilagan — bu haydovchining imzosi emas. */
  const haydovchiImzo = (vaqt: string | null, manba: string) => (m.haydovchi?.karta != null ? qogoz('haydovchi', 'qadamni dispetcher haydovchi nomidan belgilagan — haydovchi qog‘ozda imzolaydi') : bajar('haydovchi', vaqt, manba));
  // 4. ТТН: jo'natuvchi (yuklash + foto), haydovchi (yuklandi), qabul qiluvchi (ism + imzo yoki kod).
  qosh('yuk_ttn', true, [
    bajar('yuk_jonatuvchi', b.yuklandi_vaqt, 'yuklash qadami + yuklash fotosi', b.yuklash_dalil),
    haydovchiImzo(b.yuklandi_vaqt, 'haydovchining «Yuklandi» qadami'),
    bajar('yuk_oluvchi', b.yetkazildi_vaqt, b.imzo_bor ? 'qabul qiluvchi ismi + imzo (ekranda)' : 'qabul qiluvchi ismi / qabul kodi', !!bosh(b.qabul_nom) || b.imzo_bor),
  ], [...mashina, ...haydovchi, ...tonna]);

  // 5. Путевой лист: tashuvchi chiqaradi (firma — tayinlash, yakka — o'zi qabul qilganda), haydovchi yo'lga chiqadi («Keldim»).
  qosh('yuk_putevoy', true, [
    bajar('tashuvchi', firma ? b.tayinlandi_vaqt : b.yaratildi, firma ? 'dispetcher haydovchi va mashinani tayinladi' : 'yakka haydovchi reysni qabul qildi'),
    haydovchiImzo(b.keldi_vaqt, 'haydovchining «Keldim» qadami'),
  ], [...mashina, ...haydovchi,
    { kalit: 'putevoy.odometr', nom: 'Spidometr ko‘rsatkichi (chiqish / qaytish)', joy: 'qogozda', ozim: false },
    { kalit: 'putevoy.koriklar', nom: 'Tibbiy va texnik ko‘rik belgisi', joy: 'qogozda', ozim: false }]);

  // 6. Акт оказанных услуг: tashuvchi (yetkazdi), yuk egasi (yakuniy tasdiq; 48 soatdan keyin avtomatik).
  qosh('yuk_akt', true, [
    bajar('tashuvchi', b.yetkazildi_vaqt, '«Yetkazdim» qadami'),
    bajar('buyurtmachi', m.yuk.yopildi_vaqt ?? (b.holat === 'yopildi' ? b.yetkazildi_vaqt : null), 'yuk egasining tasdig‘i (yoki muddat o‘tib avtomatik yopilish)', b.holat === 'yopildi'),
  ], [...buyRek, ...tashRek, ...narx], { kutilmoqda: !yetkazildi, izoh: yetkazildi ? null : 'Yuk yetkazilgach tayyorlanadi.' });

  // 7. Акт сверки рейсов (davr bo'yicha): ikki tomon — qog'ozda.
  qosh('yuk_sverka', true, [qogoz('buyurtmachi'), qogoz('tashuvchi')], [], { davr: true, izoh: 'Davr bo‘yicha: «Sverka» bo‘limida ikki tomon reyslari.' });
  return qatorlar;
}

/** Keyingi imzo: zanjir tartibida birinchi «kutilmoqda» imzo (hujjat kerak va kutilmoqda holatida emas). */
export function keyingiImzo(z: readonly ZanjirQator[]): { kalit: YukHujjatKalit; taraf: Taraf } | null {
  for (const q of z) {
    if (!q.kerak || q.holat === 'kutilmoqda' || q.holat === 'davr') continue;
    const i = q.imzolar.find((x) => x.holat === 'kutilmoqda');
    if (i) return { kalit: q.kalit, taraf: i.taraf };
  }
  return null;
}

/** Joriy foydalanuvchi qaysi taraf(lar)ni ifodalaydi (imzo «siz» deb belgilanadi). */
export function menTaraflarim(m: ReysHujjatMalumot): Taraf[] {
  const t = tomonlar(m);
  if (m.mening_rolim === 'haydovchi') return ['haydovchi'];
  if (m.mening_rolim === 'tashuvchi') return m.tashuvchi.tur === 'yakka' ? ['tashuvchi', 'haydovchi'] : ['tashuvchi'];
  const r: Taraf[] = ['buyurtmachi'];
  if (t.yuk_oluvchi.manba === 'yuk egasi') r.push('yuk_oluvchi');
  if (t.yuk_jonatuvchi.manba === 'yuk egasi') r.push('yuk_jonatuvchi');
  return r;
}

/** Ro'yxat (dispetcher) uchun qisqa holat — faqat reys qadamidan (har reys uchun alohida so'rov yo'q). */
export function reysHujjatQisqa(r: { holat: string; qadam: string; haydovchi_id: number | null }): { tayyor: number; jami: number; keyingi: string } {
  const qadamlar = ['bron', 'keldi', 'yuklandi', 'yolda', 'yetkazdi'];
  const i = Math.max(0, qadamlar.indexOf(r.qadam));
  // zayavka (qabulda) · putevoy (tayinlash + keldi) · ttn (yuklandi + yetkazdi) · akt (yetkazdi + yopildi)
  let tayyor = 1;
  if (r.haydovchi_id != null && i >= 1) tayyor++;
  if (i >= 4) tayyor++;
  if (r.holat === 'yopildi') tayyor++;
  const keyingi = r.haydovchi_id == null && r.holat === 'bron' ? 'haydovchi_tayinlash' : i < 1 ? 'haydovchi_keldi' : i < 2 ? 'yuklash' : i < 4 ? 'yetkazish' : r.holat === 'yopildi' ? 'tugadi' : 'yuk_egasi_tasdigi';
  return { tayyor, jami: 4, keyingi };
}

/** ISO vaqt → Toshkent sanasi YYYY-MM-DD (UTC+5, yozgi vaqt yo'q). */
export function toshkentSana(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : null;
  return new Date(t + 5 * 3600_000).toISOString().slice(0, 10);
}
export const sanaRu = (iso: string | null | undefined) => { const s = toshkentSana(iso); return s ? s.split('-').reverse().join('.') : null; };
