/**
 * Jo'natma yozuvi (sof). Buyurtma zanjirida jo'natish uchun alohida jadval yo'q: yuk xati raqami, sana, miqdor, transport va haydovchi
 * buyurtma izohiga BIR QATOR bo'lib yoziladi va nakladnaya uchun shu qatordan qayta o'qiladi. Yozilmagan narsa — null (bo'sh chiziq), taxmin yo'q.
 * Shakl: «Yuk xati № 15 · 05.01.2026 · 1) Beton M300: 175 м3; 2) … · Transport: 01 A 123 BC · Haydovchi: F.I.Sh.»
 */
export type JonatmaSatri = { nom: string; birlik: string; miqdor: string };
export type JonatmaKirim = { raqam: string; sana: string; miqdor: string; transport?: string; haydovchi?: string };
export type JonatmaYozuvi = { raqam: string; sana: string; transport: string | null; haydovchi: string | null; /** buyurtma qatori tartibi bo'yicha; topilmasa null */ miqdorlar: Array<number | null> };

const BOSHI = 'Yuk xati № ';
const AJR = ' · ';
/** Izoh maydonining server chegarasi (t2_buyurtma_otish_v1). */
export const IZOH_MAX = 2000;
export const sanaKo = (s: string) => s.split('-').reverse().join('.');
/** Ajratgich va qator uzilishi yozuvni buzmasin. */
const toza = (s: string | undefined) => (s ?? '').replace(/[·\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Mavjud izoh saqlanadi, yangi qator qo'shiladi (server chegarasi 2000 belgi). */
export function jonatmaIzohi(eski: string | null | undefined, p: JonatmaKirim): string {
  const yangi = [`${BOSHI}${toza(p.raqam)}`, sanaKo(p.sana), toza(p.miqdor), ...(toza(p.transport) ? [`Transport: ${toza(p.transport)}`] : []), ...(toza(p.haydovchi) ? [`Haydovchi: ${toza(p.haydovchi)}`] : [])].join(AJR);
  return [eski?.trim(), yangi].filter(Boolean).join('\n').slice(-IZOH_MAX);
}

/** Jo'natilgan miqdor: 0 — shu mahsulot ketmadi; bo'sh, manfiy yoki son bo'lmasa — null. */
export function jonatmaSoni(s: string): number | null {
  const x = s.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
  return /^\d+(\.\d+)?$/.test(x) ? Number(x) : null;
}

/** Qatorlar matni; juda uzun bo'lsa nomsiz qisqa shakl; u ham sig'masa null (yarmi kesilgan miqdor yozilmaydi). */
export function miqdorMatni(satrlar: readonly JonatmaSatri[], chegara = 1500): string | null {
  const son = (s: JonatmaSatri) => String(jonatmaSoni(s.miqdor) ?? '');
  const toliq = satrlar.map((s, i) => `${i + 1}) ${toza(s.nom)}: ${son(s)} ${toza(s.birlik)}`).join('; ');
  if (toliq.length <= chegara) return toliq;
  const qisqa = satrlar.map((s, i) => `${i + 1}) ${son(s)} ${toza(s.birlik)}`).join('; ');
  return qisqa.length <= chegara ? qisqa : null;
}

/** Izohdagi OXIRGI jo'natma yozuvi. Miqdor faqat buyurtma qatoriga aynan mos kelsa olinadi. */
export function jonatmaOqi(izoh: string | null | undefined, qatorlar: ReadonlyArray<{ nom: string; birlik: string }>): JonatmaYozuvi | null {
  const satr = (izoh ?? '').split('\n').reverse().find((x) => x.startsWith(BOSHI));
  if (!satr) return null;
  const [bosh, sana, miqdor = '', ...qosh] = satr.split(AJR);
  const kun = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(sana ?? '');
  if (!kun) return null;
  const maydon = (nom: string) => qosh.find((x) => x.startsWith(`${nom}: `))?.slice(nom.length + 2).trim() || null;
  const raqamli = /^\d+\) /.test(miqdor);
  const bolak = miqdor.split(raqamli ? /; (?=\d+\) )/ : '; ');
  const miqdorlar = qatorlar.map((q, i) => {
    const nom = `${toza(q.nom)}: `, birlik = ` ${toza(q.birlik)}`;
    /* Eski yozuv raqamsiz («Sement: 10 т»): nomi bitta qatorga mos kelsagina olinadi. */
    const nomli = raqamli ? [] : bolak.filter((b) => b.startsWith(nom));
    const x = raqamli ? bolak.find((b) => b.startsWith(`${i + 1}) `))?.slice(`${i + 1}) `.length) : nomli.length === 1 ? nomli[0] : undefined;
    const oxir = x == null ? null : x.startsWith(nom) ? x.slice(nom.length) : x;
    return oxir != null && oxir.endsWith(birlik) ? jonatmaSoni(oxir.slice(0, oxir.length - birlik.length)) : null;
  });
  return { raqam: bosh.slice(BOSHI.length), sana: `${kun[3]}-${kun[2]}-${kun[1]}`, transport: maydon('Transport'), haydovchi: maydon('Haydovchi'), miqdorlar };
}

/** Xaridor ko'rsatmasi: jo'natma yozuvlarisiz izoh (hujjatga). */
export const izohTozasi = (izoh: string | null | undefined): string | null => (izoh ?? '').split('\n').filter((x) => !x.startsWith(BOSHI)).join('\n').trim() || null;
