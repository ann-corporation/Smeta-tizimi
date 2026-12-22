/**
 * Tarmoq rejasi (CPM — kritik yo'l usuli). Sof funksiya, React yo'q. Barcha vaqt — ISH KUNI INDEKSI (butun son):
 *   ES — erta boshlanish, EF = ES + d (oxiri kirmaydi), LS/LF — kech boshlanish/tugash, zaxira = LS − ES.
 * Bog'liqlik turlari (kechikish `lag` ish kunida, manfiy ham bo'lishi mumkin):
 *   FS: ES(j) ≥ EF(i) + lag   SS: ES(j) ≥ ES(i) + lag   FF: EF(j) ≥ EF(i) + lag.
 * Qo'shimcha: ES ≥ 0 (loyiha boshi) va ES ≥ `eng_erta` (ishning o'z boshlanish sanasi — «shu kundan oldin emas»).
 *
 * NOMA'LUM NOL EMAS: davomiyligi `null` ish va undan keyingi (bog'liq) ishlar sanasi `null`. Tarmoqda bitta noma'lum ish bo'lsa ham
 * loyiha tugashi, kech sanalar, zaxira va kritik yo'l `null` (ular butun tarmoqqa bog'liq) — erta sanalar esa ma'lum qism uchun beriladi.
 */

export type BogTuri = 'FS' | 'SS' | 'FF';
export type Boglanish = { oldingi: string; keyingi: string; tur: BogTuri; lag: number };
export type TarmoqIsh = { id: string; d: number | null; engErta?: number | null };

export type IshVaqti = {
  es: number | null; ef: number | null; ls: number | null; lf: number | null;
  zaxira: number | null; kritik: boolean | null;
  /** Noma'lum bo'lsa sababi: o'z davomiyligi yo'q yoki oldingi ish noma'lum (qaysi). */
  nomalumSabab: null | { tur: 'davomiylik' } | { tur: 'oldingi'; id: string };
  /** Erta boshlanishni belgilagan (haydovchi) oldingi ish — «nega shu kuni boshlanadi». */
  haydovchi: string | null;
};

export type TarmoqNatija =
  | { ok: true; vaqt: Map<string, IshVaqti>; tartib: string[]; davomiylik: number | null; malumTugash: number | null; nomalumSoni: number; kritikZanjir: string[] | null }
  | { ok: false; xato: 'TSIKL'; tsikl: string[] }
  | { ok: false; xato: 'NOTOGRI_BOG'; bog: Boglanish; sabab: 'ish_yoq' | 'ozi_ozi' | 'lag' }
  | { ok: false; xato: 'NOTOGRI_ISH'; id: string };

const butunmi = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x);

/** Tsiklni topadi (bo'lsa — tsikldagi ishlar ketma-ketligi, birinchisi oxirida takrorlanadi). */
export function tsiklTop(idlar: readonly string[], bog: readonly Boglanish[]): string[] | null {
  const keyin = new Map<string, string[]>(idlar.map((i) => [i, []]));
  for (const b of bog) keyin.get(b.oldingi)?.push(b.keyingi);
  const rang = new Map<string, 0 | 1 | 2>(idlar.map((i) => [i, 0]));
  const ota = new Map<string, string>();
  for (const bosh of idlar) {
    if (rang.get(bosh) !== 0) continue;
    // iterativ DFS (chuqur tarmoqda stek to'lmaydi)
    const stek: Array<{ id: string; k: number }> = [{ id: bosh, k: 0 }];
    rang.set(bosh, 1);
    while (stek.length) {
      const top = stek[stek.length - 1];
      const qo = keyin.get(top.id)!;
      if (top.k >= qo.length) { rang.set(top.id, 2); stek.pop(); continue; }
      const n = qo[top.k++];
      const r = rang.get(n);
      if (r === 0) { ota.set(n, top.id); rang.set(n, 1); stek.push({ id: n, k: 0 }); }
      else if (r === 1) {
        const yol = [n];
        for (let x = top.id; x !== n; x = ota.get(x)!) yol.push(x);
        yol.push(n);
        return yol.reverse();
      }
    }
  }
  return null;
}

export function tarmoqHisobla(ishlar: readonly TarmoqIsh[], boglanishlar: readonly Boglanish[]): TarmoqNatija {
  const byId = new Map<string, TarmoqIsh>();
  for (const i of ishlar) {
    if (byId.has(i.id) || (i.d != null && (!butunmi(i.d) || i.d < 0)) || (i.engErta != null && (!butunmi(i.engErta) || i.engErta < 0))) return { ok: false, xato: 'NOTOGRI_ISH', id: i.id };
    byId.set(i.id, i);
  }
  for (const b of boglanishlar) {
    if (!byId.has(b.oldingi) || !byId.has(b.keyingi)) return { ok: false, xato: 'NOTOGRI_BOG', bog: b, sabab: 'ish_yoq' };
    if (b.oldingi === b.keyingi) return { ok: false, xato: 'NOTOGRI_BOG', bog: b, sabab: 'ozi_ozi' };
    if (!butunmi(b.lag) || Math.abs(b.lag) > 3650) return { ok: false, xato: 'NOTOGRI_BOG', bog: b, sabab: 'lag' };
  }
  const idlar = ishlar.map((i) => i.id);
  const ts = tsiklTop(idlar, boglanishlar);
  if (ts) return { ok: false, xato: 'TSIKL', tsikl: ts };

  const oldin = new Map<string, Boglanish[]>(idlar.map((i) => [i, []]));
  const keyin = new Map<string, Boglanish[]>(idlar.map((i) => [i, []]));
  for (const b of boglanishlar) { oldin.get(b.keyingi)!.push(b); keyin.get(b.oldingi)!.push(b); }

  // Kahn: barqaror tartib (kirish tartibi saqlanadi)
  const kirish = new Map(idlar.map((i) => [i, oldin.get(i)!.length]));
  const navbat = idlar.filter((i) => kirish.get(i) === 0);
  const tartib: string[] = [];
  for (let k = 0; k < navbat.length; k += 1) {
    const id = navbat[k]; tartib.push(id);
    for (const b of keyin.get(id)!) { const n = kirish.get(b.keyingi)! - 1; kirish.set(b.keyingi, n); if (n === 0) navbat.push(b.keyingi); }
  }

  const vaqt = new Map<string, IshVaqti>();
  // Oldinga yurish
  for (const id of tartib) {
    const ish = byId.get(id)!;
    const v: IshVaqti = { es: null, ef: null, ls: null, lf: null, zaxira: null, kritik: null, nomalumSabab: null, haydovchi: null };
    vaqt.set(id, v);
    if (ish.d == null) { v.nomalumSabab = { tur: 'davomiylik' }; continue; }
    let es = Math.max(0, ish.engErta ?? 0); let hayd: string | null = null;
    let nomalum: string | null = null;
    for (const b of oldin.get(id)!) {
      const o = vaqt.get(b.oldingi)!;
      if (o.es == null || o.ef == null) { nomalum = b.oldingi; break; }
      const chegara = b.tur === 'FS' ? o.ef + b.lag : b.tur === 'SS' ? o.es + b.lag : o.ef + b.lag - ish.d;
      if (chegara > es) { es = chegara; hayd = b.oldingi; }
    }
    if (nomalum) { v.nomalumSabab = { tur: 'oldingi', id: nomalum }; continue; }
    v.es = es; v.ef = es + ish.d; v.haydovchi = hayd;
  }
  const nomalumSoni = [...vaqt.values()].filter((v) => v.es == null).length;
  const malumTugash = [...vaqt.values()].reduce<number | null>((t, v) => (v.ef != null && (t == null || v.ef > t) ? v.ef : t), null);
  if (nomalumSoni > 0 || malumTugash == null) {
    return { ok: true, vaqt, tartib, davomiylik: null, malumTugash, nomalumSoni, kritikZanjir: null };
  }
  const T = malumTugash;
  // Orqaga yurish
  for (let k = tartib.length - 1; k >= 0; k -= 1) {
    const id = tartib[k]; const ish = byId.get(id)!; const v = vaqt.get(id)!; const d = ish.d!;
    let lf = T;
    for (const b of keyin.get(id)!) {
      const s = vaqt.get(b.keyingi)!;
      const chegara = b.tur === 'FS' ? s.ls! - b.lag : b.tur === 'SS' ? s.ls! - b.lag + d : s.lf! - b.lag;
      if (chegara < lf) lf = chegara;
    }
    v.lf = lf; v.ls = lf - d; v.zaxira = v.ls - v.es!; v.kritik = v.zaxira === 0;
  }
  return { ok: true, vaqt, tartib, davomiylik: T, malumTugash: T, nomalumSoni: 0, kritikZanjir: kritikZanjir(tartib, vaqt, oldin) };
}

/**
 * Bitta kritik zanjir: loyiha oxirida tugaydigan kritik ishdan boshlab, haydovchi (zaxirasiz) oldingi ishlar bo'ylab orqaga.
 * FS tarmog'ida zanjirdagi davomiyliklar + lag yig'indisi = loyiha davomiyligi (test bilan isbotlanadi).
 */
function kritikZanjir(tartib: readonly string[], vaqt: Map<string, IshVaqti>, oldin: Map<string, Boglanish[]>): string[] {
  const T = Math.max(...tartib.map((i) => vaqt.get(i)!.ef!));
  let joriy = [...tartib].reverse().find((i) => vaqt.get(i)!.ef === T && vaqt.get(i)!.kritik) ?? null;
  const zanjir: string[] = [];
  const korilgan = new Set<string>();
  while (joriy && !korilgan.has(joriy)) {
    zanjir.push(joriy); korilgan.add(joriy);
    const v = vaqt.get(joriy)!;
    const hayd = oldin.get(joriy)!.find((b) => {
      const o = vaqt.get(b.oldingi)!;
      if (!o.kritik) return false;
      const chegara = b.tur === 'FS' ? o.ef! + b.lag : b.tur === 'SS' ? o.es! + b.lag : o.ef! + b.lag - (v.ef! - v.es!);
      return chegara === v.es;
    });
    joriy = hayd ? hayd.oldingi : null;
  }
  return zanjir.reverse();
}
