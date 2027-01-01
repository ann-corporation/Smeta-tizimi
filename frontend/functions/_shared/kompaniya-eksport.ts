/**
 * kompaniya-eksport.ts — «Hammasini yuklab olish»: kompaniya ma'lumoti bitta ZIP (domen boshiga bitta .xlsx), OQIM bilan.
 * Xotira: qatorlar 1000 talik keyset sahifalarda (id > oxirgi) o'qiladi, darrov xlsx oqimiga yoziladi va ZIP oqimi orqali mijozga ketadi;
 * hech qachon butun jadval xotirada emas (kompaniya 123 ≈ 140 ming qator). Har so'rov kichik va indeksli (statement_timeout xavfi yo'q).
 * Sir YO'Q: faqat ro'yxatdagi ustunlar (parol_hash, google_sub, sessiya, token ustunlari hech qachon select qilinmaydi).
 * Subrequest chegarasi: so'rovlar soni SOROV_BYUDJET bilan cheklanadi; oshsa eksport halol qisqartiriladi (_ESLATMA.txt da yoziladi).
 * Pul/hisob YO'Q: qiymatlar bazadan qanday kelsa shunday yoziladi.
 */
import { Zip, ZipDeflate, ZipPassThrough } from 'fflate';
import { supabaseBaseUrl } from './supabase-url';
import { xlsxOqim, XLSX_MAX_QATOR, type Katak } from './xlsx-oqim';

export type EksportEnv = { SUPABASE_URL?: string; SUPABASE_KEY?: string };
export const SAHIFA = 1000; // PostgREST standart max-rows
export const SOROV_BYUDJET = 900; // Cloudflare (pullik) 1000 subrequest chegarasidan past
const AKT_PARTIYA = 20;
const ID_PARTIYA = 100;

type Spec = { fayl: string; varaq: string; jadval: string; ustunlar: readonly string[]; filtr: (k: number) => string };
/** Faqat shu ustunlar yuklanadi (sirsiz, og'ir jsonb siz). Smeta qatorlari — faqat FAOL versiya (AGENTS §2c, A). */
export const SPECLAR = {
  obyektlar: { fayl: 'obyektlar.xlsx', varaq: 'Obyektlar', jadval: 't2_obyekt', ustunlar: ['id', 'nom', 'tur', 'holat', 'hudud', 'manzil', 'izoh', 'yakuniy_qabul_sana', 'yaratildi', 'yangilandi'], filtr: (k) => `kompaniya_id=eq.${k}` },
  smeta: { fayl: 'smeta_qatorlar.xlsx', varaq: 'Smeta', jadval: 't2_qator', ustunlar: ['id', 'obyekt_id', 'ota_id', 'daraja', 'tartib', 'tur', 'raqam', 'kod', 'nom', 'birlik', 'hajm', 'narx', 'kat', 'summa', 'narx_usul', 'norma', 'transport_usul', 'versiya', 'yaratildi', 'yangilandi'], filtr: () => '' },
  f2_aktlar: { fayl: 'f2_aktlar.xlsx', varaq: 'F-2 aktlar', jadval: 't2_akt', ustunlar: ['id', 'obyekt_id', 'shartnoma_id', 'forma3_id', 'tur', 'raqam', 'oy', 'sana', 'hujjat_jami', 'holat', 'lifecycle_status', 'izoh', 'versiya', 'yaratildi', 'yangilandi'], filtr: (k) => `kompaniya_id=eq.${k}&tur=eq.f2` },
  f2_qatorlar: { fayl: 'f2_qatorlar.xlsx', varaq: 'F-2 qatorlar', jadval: 't2_akt_qator', ustunlar: ['id', 'akt_id', 'qator_id', 'obyekt_id', 'hajm', 'narx', 'summa', 'narx_manba', 'izoh', 'versiya', 'yaratildi', 'yangilandi'], filtr: () => '' },
  forma3: { fayl: 'forma3.xlsx', varaq: 'F-3', jadval: 't2_forma3', ustunlar: ['id', 'obyekt_id', 'shartnoma_id', 'raqam', 'davr_boshi', 'davr_oxiri', 'holat', 'bajarilgan_f2_summa', 'sotuv_summa', 'sotuv_sana', 'nds_foiz', 'esf_holat', 'izoh', 'versiya', 'yaratildi', 'yangilandi'], filtr: (k) => `kompaniya_id=eq.${k}` },
  shartnomalar: { fayl: 'shartnomalar.xlsx', varaq: 'Shartnomalar', jadval: 't2_shartnoma', ustunlar: ['id', 'raqam', 'nom', 'taraf', 'turi', 'sana', 'predmet', 'summa_bez_nds', 'nds', 'jami_nds_bilan', 'holat', 'zakazchik_toliq_nom', 'zakazchik_inn', 'izoh', 'versiya', 'yaratildi', 'yangilandi'], filtr: (k) => `kompaniya_id=eq.${k}` },
  tolovlar: { fayl: 'tolovlar.xlsx', varaq: 'Toʻlovlar', jadval: 't2_tolov', ustunlar: ['id', 'shartnoma_id', 'obyekt_id', 'akt_id', 'sana', 'summa', 'tur', 'hujjat_raqam', 'izoh', 'holat', 'yaratildi', 'yangilandi'], filtr: (k) => `kompaniya_id=eq.${k}` },
} as const satisfies Record<string, Spec>;

export const AZO_USTUNLAR = ['id', 'foydalanuvchi_id', 'rol', 'holat', 'yaratildi'] as const;
/** Foydalanuvchidan FAQAT shular (parol_hash, google_sub, sessiya_bekor_dan va boshqa maxfiylar YO'Q). */
export const FOYDALANUVCHI_USTUNLAR = ['id', 'login', 'ism', 'email', 'telefon'] as const;
export const AZOLAR_SARLAVHA = ['azolik_id', 'foydalanuvchi_id', 'login', 'ism', 'email', 'telefon', 'rol', 'holat', 'yaratildi'] as const;

export type EksportNatija = { fayllar: Record<string, number>; sorovlar: number; qisqartirilgan: boolean; sabab?: string };

class Byudjet {
  sorov = 0; tugadi = false;
  constructor(readonly env: EksportEnv) {}
  async oqi(yol: string): Promise<Record<string, unknown>[]> {
    if (this.sorov >= SOROV_BYUDJET) { this.tugadi = true; return []; }
    this.sorov++;
    const r = await fetch(supabaseBaseUrl(this.env.SUPABASE_URL!) + '/rest/v1/' + yol, { headers: { apikey: this.env.SUPABASE_KEY!, Authorization: 'Bearer ' + this.env.SUPABASE_KEY!, Accept: 'application/json' } });
    if (!r.ok) throw new Error(`EKSPORT_O_QISH_${r.status}`);
    const j = await r.json() as unknown;
    if (!Array.isArray(j)) throw new Error('EKSPORT_NOTOGRI_JAVOB');
    return j as Record<string, unknown>[];
  }
}

/** Keyset sahifalar (id o'sish tartibida). `b.tugadi` bo'lsa to'xtaydi. */
async function* sahifalar(b: Byudjet, jadval: string, ustunlar: readonly string[], filtr: string): AsyncGenerator<Record<string, unknown>[]> {
  let oxirgi = 0;
  for (;;) {
    const f = [filtr, `id=gt.${oxirgi}`].filter(Boolean).join('&');
    const qatorlar = await b.oqi(`${jadval}?select=${ustunlar.join(',')}&${f}&order=id.asc&limit=${SAHIFA}`);
    if (!qatorlar.length) return;
    yield qatorlar;
    oxirgi = Number(qatorlar[qatorlar.length - 1].id);
    if (!Number.isSafeInteger(oxirgi) || qatorlar.length < SAHIFA) return;
  }
}

const katak = (v: unknown): Katak => (v == null ? null : typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean' ? v : JSON.stringify(v));


/** Asosiy generator: ZIP ni `yoz` orqali chiqaradi; natija — qatorlar soni. Testlanadi (mock fetch). */
export async function eksportYigish(env: EksportEnv, kompaniyaId: number, chiqar: (chunk: Uint8Array, final: boolean) => Promise<void>): Promise<EksportNatija> {
  const b = new Byudjet(env);
  const natija: EksportNatija = { fayllar: {}, sorovlar: 0, qisqartirilgan: false };
  let kutish: Promise<void> = Promise.resolve();
  const zip = new Zip((err, data, final) => { if (err) throw err; kutish = kutish.then(() => chiqar(data, final)); kutish.catch(() => undefined); });

  async function faylYoz(nom: string, varaq: string, sarlavha: readonly string[], toldir: (yoz: (q: readonly Katak[]) => Promise<void>) => Promise<void>): Promise<void> {
    const entry = new ZipPassThrough(nom); // xlsx allaqachon siqilgan
    zip.add(entry);
    const x = xlsxOqim((c, f) => entry.push(c, f), varaq, sarlavha);
    const yoz = async (q: readonly Katak[]) => {
      if (x.soni() >= XLSX_MAX_QATOR) { natija.qisqartirilgan = true; natija.sabab = `${nom}: Excel varaq limiti`; return; }
      x.qator(q);
      if (x.soni() % 500 === 0) await kutish; // orqa bosim: ZIP chunklari mijozga yetguncha kutadi
    };
    await toldir(yoz);
    x.tugat();
    natija.fayllar[nom] = x.soni();
    await kutish;
  }
  const oddiy = (s: { fayl: string; varaq: string; jadval: string; ustunlar: readonly string[] }, filtr: string, ushlab?: (q: Record<string, unknown>) => void) =>
    faylYoz(s.fayl, s.varaq, s.ustunlar, async (yoz) => {
      for await (const sah of sahifalar(b, s.jadval, s.ustunlar, filtr)) for (const q of sah) { ushlab?.(q); await yoz(s.ustunlar.map((u) => katak(q[u]))); }
    });

  const obyektIds: number[] = []; const aktIds: number[] = [];
  const k = kompaniyaId;
  // Namuna (uydirma) obyekt eksportga kirmaydi: smetasi va F-2 qoralamasi haqiqiy hujjatlar jadvalida jamlanib ketmasin.
  const namunalar = (await b.oqi(`t2_obyekt?select=id&kompaniya_id=eq.${k}&namuna=is.true&limit=${ID_PARTIYA}`)).map((q) => Number(q.id)).filter(Number.isSafeInteger);
  const namunasiz = namunalar.length ? `&obyekt_id=not.in.(${namunalar.join(',')})` : '';
  await oddiy(SPECLAR.obyektlar, `${SPECLAR.obyektlar.filtr(k)}&namuna=is.false`, (q) => obyektIds.push(Number(q.id)));
  // Smeta: obyekt bo'yicha (t2_qator.obyekt_id indeksli), faqat faol versiya
  await faylYoz(SPECLAR.smeta.fayl, SPECLAR.smeta.varaq, SPECLAR.smeta.ustunlar, async (yoz) => {
    for (const o of obyektIds) {
      if (b.tugadi) break;
      for await (const sah of sahifalar(b, SPECLAR.smeta.jadval, SPECLAR.smeta.ustunlar, `obyekt_id=eq.${o}&versiya_holat=eq.faol`)) for (const q of sah) await yoz(SPECLAR.smeta.ustunlar.map((u) => katak(q[u])));
    }
  });
  await oddiy(SPECLAR.f2_aktlar, SPECLAR.f2_aktlar.filtr(k) + namunasiz, (q) => aktIds.push(Number(q.id)));
  await faylYoz(SPECLAR.f2_qatorlar.fayl, SPECLAR.f2_qatorlar.varaq, SPECLAR.f2_qatorlar.ustunlar, async (yoz) => {
    for (let i = 0; i < aktIds.length && !b.tugadi; i += AKT_PARTIYA) {
      const ids = aktIds.slice(i, i + AKT_PARTIYA).join(',');
      for await (const sah of sahifalar(b, SPECLAR.f2_qatorlar.jadval, SPECLAR.f2_qatorlar.ustunlar, `akt_id=in.(${ids})`)) for (const q of sah) await yoz(SPECLAR.f2_qatorlar.ustunlar.map((u) => katak(q[u])));
    }
  });
  await oddiy(SPECLAR.forma3, SPECLAR.forma3.filtr(k));
  await oddiy(SPECLAR.shartnomalar, SPECLAR.shartnomalar.filtr(k));
  await oddiy(SPECLAR.tolovlar, SPECLAR.tolovlar.filtr(k));
  // A'zolar: a'zolik + foydalanuvchining FAQAT ochiq ustunlari (sir yo'q)
  await faylYoz('azolar.xlsx', 'Aʼzolar', AZOLAR_SARLAVHA, async (yoz) => {
    for await (const sah of sahifalar(b, 't2_azolik', AZO_USTUNLAR, `kompaniya_id=eq.${k}`)) {
      for (let i = 0; i < sah.length; i += ID_PARTIYA) {
        const bo = sah.slice(i, i + ID_PARTIYA);
        const ids = [...new Set(bo.map((q) => Number(q.foydalanuvchi_id)).filter(Number.isSafeInteger))].join(',');
        const fl = ids ? await b.oqi(`t2_foydalanuvchi?select=${FOYDALANUVCHI_USTUNLAR.join(',')}&id=in.(${ids})&limit=${ID_PARTIYA}`) : [];
        const xar = new Map(fl.map((f) => [Number(f.id), f] as const));
        for (const q of bo) {
          const f = xar.get(Number(q.foydalanuvchi_id)) ?? {};
          await yoz([katak(q.id), katak(q.foydalanuvchi_id), katak(f.login), katak(f.ism), katak(f.email), katak(f.telefon), katak(q.rol), katak(q.holat), katak(q.yaratildi)]);
        }
      }
    }
  });
  natija.sorovlar = b.sorov;
  if (b.tugadi) { natija.qisqartirilgan = true; natija.sabab = natija.sabab ?? 'Soʼrovlar byudjeti tugadi (kompaniya juda katta) — qolgan qatorlar yuklanmadi'; }

  const eslatma = ['QURAI — kompaniya maʼlumotlari eksporti', `Kompaniya ID: ${k}`, `Vaqt (UTC): ${new Date().toISOString()}`, '',
    ...Object.entries(natija.fayllar).map(([n, s]) => `${n}: ${s} qator`), '',
    natija.qisqartirilgan ? `DIQQAT: eksport TOʻLIQ EMAS — ${natija.sabab}. Qolganini qoʻllab-quvvatlashdan soʼrang.` : 'Eksport toʼliq.',
    'Smeta qatorlari: faqat faol versiya. Namuna (uydirma) obyekt kiritilmagan. Sirlar (parol, token, sessiya) eksportga kiritilmaydi.'].join('\n');
  const e = new ZipDeflate('_ESLATMA.txt'); zip.add(e); e.push(new TextEncoder().encode(eslatma), true);
  zip.end();
  await kutish;
  return natija;
}

/** HTTP javob oqimi: eksportYigish ni ReadableStream ga ulaydi (orqa bosim bilan). `yakun` — tugagach/xato bo'lganda log yozish uchun. */
export function eksportOqimi(env: EksportEnv, kompaniyaId: number, yakun: (n: EksportNatija | null, xato?: unknown) => Promise<void>): ReadableStream<Uint8Array> {
  let bekor = false; let tugagan = false;
  return new ReadableStream<Uint8Array>({
    async start(ctrl) {
      try {
        const n = await eksportYigish(env, kompaniyaId, async (chunk, final) => {
          if (bekor) throw new Error('EKSPORT_BEKOR');
          if (tugagan) return;
          if (chunk.length) ctrl.enqueue(chunk);
          while (!final && !bekor && (ctrl.desiredSize ?? 1) <= 0) await new Promise((r) => setTimeout(r, 5));
        });
        await yakun(n); // log yozuvi OQIM YOPILISHIDAN OLDIN (Worker javob tugagach ishni to'xtatishi mumkin)
        tugagan = true; ctrl.close();
      } catch (e) {
        tugagan = true;
        try { ctrl.error(e); } catch { /* yopilgan */ }
        await yakun(null, e);
      }
    },
    cancel() { bekor = true; },
  }, { highWaterMark: 1 << 20, size: (c) => c?.byteLength ?? 1 });
}
