/**
 * Buyurtmachi (debitor) qarzi — `t2_qarz_svod_v1` javobidan (faqat o'qish). Hisob SQL'da: qarz = F3(sotuv, QQS bilan) - to'lov.
 * Qoida: NULL != 0 (noma'lum jamiga kirmaydi, soni alohida); F2 (ustamasiz) ayirilmaydi, yonida ko'rsatiladi.
 */
export type DebitorQator = {
  shartnoma_id: number; raqam: string | null; nom: string | null; yonalish: 'debitor' | 'kreditor';
  kontragent: string | null; shartnoma_summa: number | null; f3_sotuv: number | null; tolangan: number | null;
  f2_nakrutkasiz: number | null; qarz: number | null; oxirgi_tolov_sana: string | null;
  obyektlar: Array<{ id: number; nom: string }>;
  /** Server (20270212014000): qarz NULL bo'lsa sababi. 'F3_YOQ' — F-3 sotuvi yo'q, qarz noma'lum (0 ham, manfiy ham emas). */
  qarz_sabab?: QarzSabab | null;
};
export type QarzSabab = 'F3_YOQ';
export type DebitorOgoh = 'f3_yoq' | 'avans' | 'tolov_yoq';
export type DebitorJami = { shartnoma: number | null; f2: number | null; f3: number | null; tolangan: number | null; qarz: number | null; qarzNomalum: number; qarzF3Yoq: number; soni: number };

const son = (v: number | null | undefined): number | null => (v == null || !Number.isFinite(v) ? null : v);

/**
 * Q-Z1 (egasi 22.12.2026): F-3 sotuvi yo'q debitor shartnomasida qarz NOMA'LUM — `0 - to'lov` (manfiy) yoki 0 ko'rsatilmaydi.
 * Yangi server qarzni o'zi NULL + `qarz_sabab: 'F3_YOQ'` qaytaradi. Eski server (migratsiyadan oldin) `f3_sotuv` ni coalesce(…, 0) bilan beradi:
 * javobning BIRORTA qatorida `qarz_sabab` kaliti bo'lmasa, debitor qatorida f3_sotuv 0/NULL = F-3 yo'q deb olinadi (faqat ko'rinish; son qayta hisoblanmaydi).
 * To'lov/avans (`tolangan`) va F-3 ustunlari o'zgarmaydi. Takroriy chaqiruv xavfsiz.
 */
export function debitorQarzNormal(q: ReadonlyArray<DebitorQator>): DebitorQator[] {
  const yangiServer = q.some((x) => x != null && typeof x === 'object' && 'qarz_sabab' in x);
  return q.map((x) => {
    if (x.yonalish !== 'debitor') return x;
    if (x.qarz_sabab === 'F3_YOQ') return x.qarz == null ? x : { ...x, qarz: null };
    if (yangiServer) return x;
    const f3 = son(x.f3_sotuv);
    return f3 == null || f3 === 0 ? { ...x, qarz: null, qarz_sabab: 'F3_YOQ' } : x;
  });
}

export function debitorQatorlar(q: ReadonlyArray<DebitorQator>): DebitorQator[] {
  return debitorQarzNormal(q).filter((x) => x.yonalish === 'debitor');
}

/** Ustun jami: hammasi noma'lum bo'lsa null (0 emas), aks holda noma'lumlarsiz yig'indi. */
function jamla(v: ReadonlyArray<number | null>): number | null {
  const bor = v.filter((x): x is number => x != null);
  return bor.length === 0 ? null : bor.reduce((a, b) => a + b, 0);
}

export function debitorJami(q: ReadonlyArray<DebitorQator>): DebitorJami {
  return {
    shartnoma: jamla(q.map((x) => son(x.shartnoma_summa))), f2: jamla(q.map((x) => son(x.f2_nakrutkasiz))),
    f3: jamla(q.map((x) => son(x.f3_sotuv))), tolangan: jamla(q.map((x) => son(x.tolangan))),
    qarz: jamla(q.map((x) => son(x.qarz))), qarzNomalum: q.filter((x) => son(x.qarz) == null).length,
    qarzF3Yoq: q.filter((x) => son(x.qarz) == null && x.qarz_sabab === 'F3_YOQ').length, soni: q.length,
  };
}

/** Avans chegarasi — `debitorOgoh` bilan bir xil (-0.5): tiyin yaxlitlash shovqini avans emas. */
const AVANS_CHEGARA = -0.5;

export type QarzKorinish = { tur: 'nomalum' | 'qarz' | 'avans'; qiymat: number | null };

/**
 * Ko'rsatish qoidasi (hisob EMAS): serverdan kelgan qarz manfiy bo'lsa — bu qarz emas, avans qoldig'i.
 * `qiymat` avans uchun faqat ishorasi ko'rsatish uchun teskari (−v → +v); manba son o'zgarmaydi, qayta hisoblanmaydi.
 */
export function qarzKorinish(v: number | null | undefined): QarzKorinish {
  const x = son(v);
  if (x == null) return { tur: 'nomalum', qiymat: null };
  if (x < AVANS_CHEGARA) return { tur: 'avans', qiymat: -x };
  return { tur: 'qarz', qiymat: x };
}

/** Pudratchi uchun muhim signallar: F2 tasdiqlangan, lekin F3 (hisob-faktura) chiqarilmagan; avans; hali to'lov yo'q. */
export function debitorOgoh(x: DebitorQator): DebitorOgoh[] {
  const o: DebitorOgoh[] = [];
  const f2 = son(x.f2_nakrutkasiz); const f3 = son(x.f3_sotuv);
  if (f2 != null && f2 > 0 && (f3 == null || f3 === 0)) o.push('f3_yoq');
  const qarz = son(x.qarz);
  if (qarz != null && qarz < -0.5) o.push('avans');
  if (f3 != null && f3 > 0 && (son(x.tolangan) ?? 0) === 0) o.push('tolov_yoq');
  return o;
}