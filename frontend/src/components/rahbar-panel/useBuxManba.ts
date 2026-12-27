/**
 * «4 raqam», «Tizim topdi» va oy yopish uchun mavjud o'qishlar (react-query siz: buxgalteriya sahifasi provayderisiz ham chiziladi).
 * Har manba alohida keladi: undefined — yuklanmoqda, null — o'qib bo'lmadi.
 */
import { useEffect, useState } from 'react';
import { buxHolatOl, buxJurnalOl, buxKompaniyaPnlOl, buxKontragentOl, buxOsvOl, buxTolovMuddatOl, buxTolovOl, type BuxTolovMuddat } from '../../api/t2-bux-hisob';
import { buxFakturalanmaganOl } from '../../api/t2-bux-yangi';
import { davrTekshirOl } from '../../api/t2-bux-kuchli';
import { rahbarPanelOl } from '../../api/t2-rahbar-panel';
import { solishtiruvOl } from '../../api/t2-solishtiruv';
import { bugunToshkent } from '../../lib/aosr-sana';
import { oldingiOy, type TopilmaKirish } from '../../lib/buxgalteriya/topilma';
import { oxirgiOylar } from '../../lib/raqam-manba/tort-raqam';
import { pnlHisoblanmoqdami, type KompaniyaPnlJavob } from '../../lib/buxgalteriya/kompaniya-pnl';
import type { RahbarPanel } from '../../api/t2-rahbar-panel';
import type { BuxJurnal } from '../../api/t2-bux-hisob';

export type BuxManba = Omit<TopilmaKirish, 'diqqat'> & {
  panel?: RahbarPanel | null;
  /** 6010 to'lov muddatlari. */
  tolovMuddat?: BuxTolovMuddat | null;
  /** Oxirgi 6 oy jurnali (trendlar). */
  jurnalTrend?: BuxJurnal | null;
  /** Shu oy foyda/zarari. */
  pnl?: KompaniyaPnlJavob | null;
};

const kunOldin = (bugun: string, n: number) => new Date(Date.parse(`${bugun}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

export function useBuxManba(kid: number, qism: { raqam?: boolean; topilma?: boolean; solishtiruv?: boolean }): { d: BuxManba; qayta: () => void } {
  const [versiya, setVersiya] = useState(0);
  const bugun = bugunToshkent();
  const kalit = `${kid}:${versiya}`;
  const [h, setH] = useState<{ kalit: string; d: Partial<BuxManba> }>({ kalit: '', d: {} });
  const { raqam = false, topilma = false, solishtiruv = false } = qism;
  useEffect(() => {
    let bekor = false;
    const yoz = (nom: keyof BuxManba, qiymat: unknown) => { if (!bekor) setH((o) => ({ kalit, d: { ...(o.kalit === kalit ? o.d : {}), [nom]: qiymat } })); };
    const ol = <T,>(nom: keyof BuxManba, f: () => Promise<T | null>) => {
      try { void f().then((r) => yoz(nom, r ?? null), () => yoz(nom, null)); } catch { yoz(nom, null); }
    };
    const natija = async <T,>(r: Promise<{ ok: true; natija: T } | { ok: false; error: string }>, shakl: (x: T) => boolean) => {
      const j = await r;
      return j.ok && shakl(j.natija) ? j.natija : null;
    };
    const dan90 = kunOldin(bugun, 90);
    const oyBoshi = `${bugun.slice(0, 7)}-01`;
    ol('osv', () => natija(buxOsvOl(kid, { dan: '2000-01-01', gacha: bugun }), (x) => Array.isArray(x.qatorlar)));
    ol('kontragent', () => natija(buxKontragentOl(kid, { dan: oyBoshi, gacha: bugun }), (x) => Array.isArray(x.qatorlar)));
    ol('panel', async () => { const r = await rahbarPanelOl({ kompaniyaId: kid }); return r.ok && r.natija.kartalar?.debitor ? r.natija : null; });
    if (raqam) {
      ol('tolovMuddat', () => natija(buxTolovMuddatOl(kid, bugun), (x) => typeof x.muddatli_soni === 'number' && (x.hafta_summa === null || typeof x.hafta_summa === 'number')));
      ol('jurnalTrend', () => natija(buxJurnalOl(kid, { dan: `${oxirgiOylar(bugun, 6)[0]}-01`, gacha: bugun, limit: 1000 }), (x) => Array.isArray(x.qatorlar)));
      ol('pnl', () => natija(buxKompaniyaPnlOl(kid, { dan: oyBoshi, gacha: bugun }), (x) => !!x));
    }
    if (topilma) {
      ol('holat', () => natija(buxHolatOl(kid), (x) => Array.isArray(x.davrlar)));
      ol('osvDavr', () => natija(buxOsvOl(kid, { dan: dan90, gacha: bugun }), (x) => Array.isArray(x.qatorlar)));
      ol('jurnal', () => natija(buxJurnalOl(kid, { dan: dan90, gacha: bugun, limit: 500 }), (x) => Array.isArray(x.qatorlar)));
      ol('tolov', () => natija(buxTolovOl(kid, { dan: dan90, gacha: bugun }), (x) => Array.isArray(x.tolovlar)));
      ol('fakturalanmagan', () => buxFakturalanmaganOl(kid));
      ol('davr', () => davrTekshirOl(kid, oldingiOy(bugun)));
    }
    if (solishtiruv) ol('solishtiruv', async () => { const r = await solishtiruvOl({ kompaniyaId: kid }); return r.ok ? r.natija.royxat : null; });
    return () => { bekor = true; };
  }, [kid, kalit, bugun, raqam, topilma, solishtiruv]);
  const d = h.kalit === kalit ? h.d : {};
  return { d: { ...d, bugun }, qayta: () => setVersiya((v) => v + 1) };
}

/** Shu oy natijasi (A — buxgalteriya daftaridan). */
export function oyFoydasi(pnl: KompaniyaPnlJavob | null | undefined): { qiymat: number | null; hisoblanmoqda: boolean } {
  if (!pnl) return { qiymat: null, hisoblanmoqda: false };
  if (pnlHisoblanmoqdami(pnl)) return { qiymat: null, hisoblanmoqda: true };
  return { qiymat: pnl.pnl?.jami?.foyda_A ?? null, hisoblanmoqda: false };
}
