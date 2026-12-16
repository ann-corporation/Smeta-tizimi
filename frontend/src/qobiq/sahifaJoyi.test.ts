import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SAHIFALAR } from '../lib/reestr/sahifa';
import { NAV_SAHIFALAR } from '../lib/nav/navReestr';
import type { NavKontekst } from '../lib/nav/navFiltr';
import { ASBOB_KATALOG } from './asbobKatalog';
import { QOBIQ_REESTR, oynaManzili } from './reestr';
import { ICHKI_TABLAR, SAHIFA_JOYI, sahifaJoyiHisobot, sahifaQidiruv, sahifaQidiruvIndeksi, type Joy, type SahifaYozuv } from './sahifaJoyi';

/**
 * GUARD (egasi: «hech narsa yo'qolmasin, ishlamaydigan sahifa ko'rsatilmasin»): eski /admin menyusining har bir bandi /q da uyga
 * ega (yoki yozma sabab bilan olib tashlangan) bo'lishi shart; uy mavjud /q yo'li, asbob, sozlama bo'limi yoki obyekt tabiga
 * ishora qilishi shart. Qizil guardni sohta yo'l bilan yashil qilish taqiqlanadi: yangi sahifa — shu yerga haqiqiy uy yoziladi.
 */
const SUPER: NavKontekst = { superadmin: true, rol: 'superadmin' };
const src = (yol: string) => readFileSync(resolve(__dirname, '..', yol), 'utf8');

/** /q ostidagi haqiqiy marshrutlar: App.tsx `<Route path="/q">` ichidagi `path="..."` lar. */
function qMarshrutlar(): { aniq: Set<string>; prefiks: Set<string> } {
  const app = readFileSync(resolve(__dirname, '../App.tsx'), 'utf8');
  const i = app.indexOf('<Route path="/q"');
  expect(i, 'App.tsx da /q marshruti topilmadi').toBeGreaterThan(-1);
  const blok = app.slice(i, app.indexOf('path="*"', i));
  const aniq = new Set<string>(), prefiks = new Set<string>();
  for (const m of blok.matchAll(/path="([^"*]+?)(\/\*)?"/g)) (m[2] ? prefiks : aniq).add(m[1]);
  return { aniq, prefiks };
}

function joyXatosi(kalit: string, j: Joy, r: ReturnType<typeof qMarshrutlar>, sahifaKaliti: string | null): string | null {
  if (j.tur === 'asbob') {
    const a = ASBOB_KATALOG.asboblar.find((x) => x.kod === j.kod);
    if (!a) return `${kalit}: asbob yo'q: ${j.kod}`;
    if (sahifaKaliti && !a.sahifalar.includes(sahifaKaliti)) return `${kalit}: asbob ${j.kod} sahifalar ro'yxatida sahifa yo'q (ochilmaydi)`;
    return null;
  }
  if (j.tur === 'sozlama') {
    if (!QOBIQ_REESTR.sozlama.bolimlar.some((b) => b.qatlam === j.qatlam && b.kod === j.kod)) return `${kalit}: sozlama bo'limi yo'q: ${j.qatlam}.${j.kod}`;
    if (!r.prefiks.has(j.qatlam)) return `${kalit}: /q/${j.qatlam}/* marshruti yo'q`;
    return null;
  }
  if (j.tur === 'obyektTab') {
    const o = QOBIQ_REESTR.obyektSahifa;
    const tab = o.tablar.find((x) => x.kod === j.kod);
    if (!tab) return `${kalit}: obyekt tabi yo'q: ${j.kod}`;
    if (!sahifaKaliti) return null;
    const ochadi = tab.sahifa === sahifaKaliti
      || (j.kod === 'hujjatlar' && o.hujjatTugmalari.some((x) => x.sahifa === sahifaKaliti))
      || (j.kod === 'boshqa' && o.boshqaTugmalari.some((x) => x.sahifa === sahifaKaliti));
    return ochadi ? null : `${kalit}: obyekt tabi ${j.kod} bu sahifani ochmaydi`;
  }
  if (!r.aniq.has(j.kod) && !r.prefiks.has(j.kod)) return `${kalit}: /q/${j.kod} marshruti App.tsx da yo'q`;
  return null;
}

function yozuvXatolari(kalit: string, y: SahifaYozuv, r: ReturnType<typeof qMarshrutlar>, sahifaKaliti: string | null): string[] {
  const xato: string[] = [];
  if (!y.joy === !y.olibTashlandi) return [`${kalit}: aynan bittasi bo'lsin: joy yoki olibTashlandi (sabab)`];
  if (y.olibTashlandi) {
    if (y.olibTashlandi.trim().length < 20) xato.push(`${kalit}: olib tashlash sababi yozilmagan/juda qisqa`);
    if (y.qoshimcha?.length || y.keyinBitim) xato.push(`${kalit}: olib tashlangan sahifada qoshimcha/keyinBitim bo'lmasin`);
    return xato;
  }
  for (const j of [y.joy!, ...(y.qoshimcha ?? [])]) { const e = joyXatosi(kalit, j, r, sahifaKaliti); if (e) xato.push(e); }
  if (y.keyinBitim) {
    if (!y.bitimJoyi || y.bitimJoyi.length < 8) xato.push(`${kalit}: keyinBitim uchun bitimJoyi (kelajak joyi) yozilsin`);
    if (y.joy!.tur !== 'asbob' && y.joy!.tur !== 'obyektTab') xato.push(`${kalit}: keyinBitim vaqtincha uyi asbob yoki obyekt tabi bo'lsin`);
  } else if (y.bitimJoyi) xato.push(`${kalit}: bitimJoyi faqat keyinBitim bilan`);
  return xato;
}

describe('Sahifa uyi guard (eski /admin menyusi -> /q)', () => {
  const r = qMarshrutlar();

  it('eski menyuning har bir bandi sahifa reestrida; reestrning har bir sahifasi /q da uyga ega yoki sababi bilan olib tashlangan', () => {
    const yollar = new Set(SAHIFALAR.map((s) => s.yol));
    for (const n of NAV_SAHIFALAR) expect(yollar.has(n.yol), `menyu bandi sahifa reestrida yo'q: ${n.yol}`).toBe(true);
    const kalitlar = SAHIFALAR.map((s) => s.kalit);
    const uysiz = kalitlar.filter((k) => !SAHIFA_JOYI[k]);
    expect(uysiz, `eski menyuda bor, /q da uyi yo'q (sahifa-joyi.json ga yozing yoki sabab bilan olib tashlang): ${uysiz.join(', ')}`).toEqual([]);
    const ortiqcha = Object.keys(SAHIFA_JOYI).filter((k) => !kalitlar.includes(k));
    expect(ortiqcha, `sahifa-joyi.json da bor, eski menyuda yo'q: ${ortiqcha.join(', ')}`).toEqual([]);
  });

  it('har yozuv to‘g‘ri: uy haqiqiy /q yo‘liga, asbobga (ochadigan), sozlama bo‘limiga yoki obyekt tabiga ishora qiladi', () => {
    const xato = Object.entries(SAHIFA_JOYI).flatMap(([k, y]) => yozuvXatolari(k, y, r, k));
    expect(xato).toEqual([]);
  });

  it('ichki tablar (Kompaniya, Akkaunt, Boshqaruv): kodlar manbadagi bilan bir xil, har birining uyi yoki sababi bor', () => {
    const talab: Record<string, RegExp> = {
      kompaniya: /\{ key: '([a-z0-9-]+)', nom:/g,
      akkaunt: /\{ id: '([a-z0-9-]+)', nom:/g,
      boshqaruv: /\{ id: '([a-z0-9-]+)', nom:/g,
    };
    const fayl: Record<string, string> = {
      kompaniya: 'admin/pages/KompaniyaPage.tsx', akkaunt: 'admin/sahifalar/AkkauntMarkazi.tsx', boshqaruv: 'admin/sahifalar/BoshqaruvPanel.tsx',
    };
    expect(Object.keys(ICHKI_TABLAR).sort()).toEqual(Object.keys(talab).sort());
    for (const [nom, re] of Object.entries(talab)) {
      let matn = src(fayl[nom]);
      // Faqat tab ro'yxati bloki (const TABS / const BOLIMLAR) — boshqa `{ id: ...}` lar aralashmasin.
      const bosh = matn.search(/const (TABS|BOLIMLAR)\b/);
      expect(bosh, `${fayl[nom]}: tab ro'yxati topilmadi`).toBeGreaterThan(-1);
      matn = matn.slice(bosh, matn.indexOf('\n]', bosh) > 0 ? matn.indexOf('\n]', bosh) : matn.indexOf('] as const', bosh));
      const manba = [...matn.matchAll(re)].map((m) => m[1]).sort();
      expect(manba.length, `${fayl[nom]}: tablar o'qilmadi`).toBeGreaterThan(3);
      expect(Object.keys(ICHKI_TABLAR[nom].tablar).sort(), `${nom}: tab kodlari manbadan farq qiladi`).toEqual(manba);
      for (const [kod, y] of Object.entries(ICHKI_TABLAR[nom].tablar)) {
        expect(yozuvXatolari(`${nom}#${kod}`, y, r, null)).toEqual([]);
        if (y.joy) expect(y.joy.tur, `${nom}#${kod}: ichki tab faqat sozlama bo'limiga`).toBe('sozlama');
      }
    }
  });

  it('keyinBitim: faqat Bitim suhbatiga ketadigan sahifalar (08), vaqtincha uyi bor', () => {
    const bitim = Object.keys(SAHIFA_JOYI).filter((k) => SAHIFA_JOYI[k].keyinBitim).sort();
    expect(bitim.length).toBeGreaterThan(0);
    for (const k of bitim) expect(SAHIFA_JOYI[k].bitimJoyi, k).toBeTruthy();
  });

  it('qidiruv indeksi: superadmin uchun uyi bor har sahifa topiladi, manzil yaroqli /q yo‘li', () => {
    const idx = sahifaQidiruvIndeksi(SUPER);
    // tizim-xaritasi: superadmin bo'lsa ham faqat ruxsat berilgan odamga ko'rinadi (SUPERADMIN_ISTISNO) — menyu filtri qoidasi, bu PR emas.
    const kutilgan = Object.entries(SAHIFA_JOYI).filter(([k, y]) => y.joy && k !== 'tizim-xaritasi').map(([k]) => k).sort();
    expect(idx.map((x) => x.kalit).sort()).toEqual(kutilgan);
    for (const x of idx) {
      expect(x.qobiqYol.startsWith('/q/'), x.kalit).toBe(true);
      if (x.qobiqYol.startsWith('/q/a/')) expect(oynaManzili(x.qobiqYol.slice('/q/a/'.length)), x.kalit).toBeTruthy();
      expect(x.joyNomi.length, x.kalit).toBeGreaterThan(0);
    }
    expect(sahifaQidiruv('narx dalili', SUPER).map((x) => x.kalit)).toContain('narx-dalil');
    expect(sahifaQidiruv('', SUPER)).toEqual([]);
  });

  it('hisobot: sanoqlar jami bilan mos', () => {
    const h = sahifaJoyiHisobot();
    expect(h.jami).toBe(SAHIFALAR.length);
    expect(Object.values(h.turlar).reduce((a, b) => a + b, 0) + h.olibTashlandi).toBe(h.jami);
  });
});
