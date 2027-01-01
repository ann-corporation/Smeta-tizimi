/**
 * ISH_TOP — bitta so'rov bilan ish/resurs topish (MCP 2-bosqich, faqat o'qish).
 * Manbalar: smeta (shu obyekt t2_qator) → boshqa smetalar (kompaniya, nusxa uchun) → ish turi katalogi → ShNK/normativ bo'laklari.
 * Nom, shifr (kod), oddiy tavsif; lotin/kirill, qisqartma, xato yozuv (src/qidiruv.ts). Natijada ball va «nima uchun mos».
 * Hech narsa yozilmaydi; summa hisoblanmaydi (faqat hajm/holat ustunlari).
 */
import { z } from 'zod';
import type { Mijoz } from '../db';
import { son } from '../format';
import { obyektBormi } from '../malumot';
import { xatoMatni } from '../maxfiy';
import { avlodlar } from '../pto';
import { baholash, kodKalit, likeAndozalar, matnKalit, sorovTayyorla, type Mos, type SorovTayyor } from '../qidiruv';
import { obyektIdS, tool } from '../tool';
import { jadvalBor, qisqa } from './ish-oqimi';

type DQ = { id: number; ota_id: number | null; tur: string; nom: string | null; qoshimcha: boolean | null; zamena: boolean | null };

/** SQL: nom/kod andozalardan biriga mos (KATTA harf, Ё→Е — likeAndozalar bilan bir xil). */
const UPPER = (ustun: string) => `upper(replace(coalesce(${ustun}, ''), 'Ё', 'Е'))`;
export const andozaShart = (nomUstun: string, kodUstun: string, param: string) => `(${UPPER(nomUstun)} like any(${param}::text[]) or ${UPPER(kodUstun)} like any(${param}::text[]))`;

/** Obyekt daraxti (faol): bo'lim yo'li va resurs sanog'i uchun. */
export async function faolDaraxt(m: Mijoz, obyektId: number): Promise<DQ[]> {
  return (await m.query<DQ>("select id, ota_id, tur, nom, qoshimcha, zamena from public.t2_qator where obyekt_id = $1 and coalesce(versiya_holat, 'faol') = 'faol'", [obyektId])).rows
    .map((r) => ({ ...r, id: Number(r.id), ota_id: r.ota_id == null ? null : Number(r.ota_id) }));
}

/** Bo'lim yo'li (ildizdan): «Bo'lim › Ichki bo'lim». */
export function bolimYoli(byId: Map<number, DQ>, id: number): string {
  const yol: string[] = [];
  let k: DQ | undefined = byId.get(id);
  for (let i = 0; k && i < 20; i++) {
    if (k.tur === 'rz') yol.unshift(qisqa(k.nom, 50));
    k = k.ota_id == null ? undefined : byId.get(k.ota_id);
  }
  return yol.join(' › ');
}

const TURLAR: Record<string, string[]> = { ish: ['bl'], resurs: ['rs', 'mat', 'ob'], hammasi: ['rz', 'bl', 'rs', 'mat', 'ob'] };
const MANBALAR = ['smeta', 'boshqa_smeta', 'katalog', 'normativ'] as const;

type Holat = { smeta_hajm: number | null; fakt_hajm: number | null; f2_hajm: number | null; qoldiq_hajm: number | null; f2_mumkin_hajm: number | null; almashtirilgan_hajm: number | null };

export const ishTop = tool({
  nom: 'ish_top',
  tavsif: 'ISH/RESURS TOPISH (faqat o\'qish): bitta so\'rov bilan smeta (shu obyekt) + boshqa smetalar + ish turi katalogi + ShNK/normativ. Nom, SHIFR (kod: «Е3-1», «310-1005»), oddiy tavsif («beton poydevor», «g\'isht devor»); '
    + 'o\'zbek lotin ↔ ruscha kirill, qisqartma (жб, гпс), xato yozuvga chidamli. Natija: qator_id, kod, nom, birlik, bo\'lim yo\'li, smeta hajmi, fakt/F-2 holati, resurs soni, ball (1–100) va «nima uchun mos». '
    + '`tur`: "ish" (standart) | "resurs" | "hammasi"; `manba` — qaysi manbalar (standart: hammasi); `bolim_id` — faqat shu bo\'lim ichida; `akt_id` — F-2 qoralamadagi hajm ham ko\'rsatiladi. '
    + 'Keyingi qadam: topilgan smeta qator_id → zamena/ish_olib_tashla/norma_ozgartir/narx_tuzat; boshqa smeta/katalog qatori → `ish_qosh nusxa_qator_id` yoki `zamena nusxa_qator_id`.',
  kirish: {
    obyekt_id: obyektIdS, matn: z.string().min(2).max(300).describe('nom, shifr yoki tavsif (lotin yoki kirill)'),
    tur: z.enum(['ish', 'resurs', 'hammasi']).optional(), manba: z.array(z.enum(MANBALAR)).min(1).max(4).optional(),
    bolim_id: z.number().int().positive().optional(), akt_id: z.number().int().positive().optional(),
    limit: z.number().int().min(1).max(50).optional(),
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const ob = await obyektBormi(m, a.obyekt_id);
    const q = sorovTayyorla(a.matn);
    if (!q.sozlar.length) throw new Error('matn bo\'sh yoki faqat belgilardan iborat.');
    const limit = a.limit ?? 15;
    const tur = a.tur ?? 'ish';
    const turlar = TURLAR[tur];
    const manba = new Set<string>(a.manba ?? MANBALAR);
    const andoza = likeAndozalar(q);
    const ogoh: string[] = [];
    const natija: Record<string, unknown[]> = {};
    const hisob: Record<string, number> = {};

    if (manba.has('smeta')) {
      const daraxt = await faolDaraxt(m, a.obyekt_id);
      const byId = new Map(daraxt.map((x) => [x.id, x]));
      const resSoni = new Map<number, number>();
      for (const x of daraxt) if (x.ota_id != null && ['rs', 'mat', 'ob'].includes(x.tur)) resSoni.set(x.ota_id, (resSoni.get(x.ota_id) ?? 0) + 1);
      const ichida = a.bolim_id != null ? avlodlar(daraxt, a.bolim_id) : null;
      if (a.bolim_id != null && !byId.has(a.bolim_id)) throw new Error(`bolim #${a.bolim_id} bu obyektda yo'q`);
      const r = await m.query<Record<string, unknown>>(
        `select q.id, q.ota_id, q.tur, q.kod, q.nom, q.birlik, q.kat, q.hajm, q.narx, q.qoshimcha, q.zamena, q.replaces_line_id,
                h.smeta_hajm, h.fakt_hajm, h.f2_hajm, h.qoldiq_hajm, h.f2_mumkin_hajm, h.almashtirilgan_hajm
           from public.t2_qator q left join public.t2_qator_holat h on h.qator_id = q.id and h.obyekt_id = $1
          where q.obyekt_id = $1 and coalesce(q.versiya_holat, 'faol') = 'faol' and q.tur = any($2::text[]) and ${andozaShart('q.nom', 'q.kod', '$3')}
          limit 4000`, [a.obyekt_id, turlar, andoza]);
      type Nomzod = { row: Record<string, unknown>; mos: Mos };
      const nomzodlar: Nomzod[] = [];
      for (const row of r.rows) {
        const id = Number(row.id);
        if (ichida && !ichida.has(id)) continue;
        const mos = baholash(q, row.kod as string | null, row.nom as string | null);
        if (mos) nomzodlar.push({ row, mos });
      }
      const uz = (r: Record<string, unknown>) => String(r.nom ?? '').length;
      nomzodlar.sort((x, y) => y.mos.ball - x.mos.ball || uz(x.row) - uz(y.row) || Number(x.row.id) - Number(y.row.id));
      hisob.smeta = nomzodlar.length;
      const top = nomzodlar.slice(0, limit);
      let aktHajm = new Map<number, number | null>();
      if (a.akt_id != null && top.length) {
        const ar = await m.query<{ qator_id: number; hajm: number | null }>('select qator_id, coalesce(certified_quantity, hajm) as hajm from public.t2_akt_qator where akt_id = $1 and qator_id = any($2::bigint[])', [a.akt_id, top.map((x) => Number(x.row.id))]);
        aktHajm = new Map(ar.rows.map((x) => [Number(x.qator_id), son(x.hajm)]));
      }
      natija.smeta = top.map(({ row, mos }) => {
        const id = Number(row.id); const turi = String(row.tur);
        const ota = row.ota_id == null ? null : byId.get(Number(row.ota_id));
        const holat: Holat = { smeta_hajm: son(row.smeta_hajm ?? row.hajm), fakt_hajm: son(row.fakt_hajm), f2_hajm: son(row.f2_hajm), qoldiq_hajm: son(row.qoldiq_hajm), f2_mumkin_hajm: son(row.f2_mumkin_hajm), almashtirilgan_hajm: son(row.almashtirilgan_hajm) };
        return {
          manba: 'smeta', qator_id: id, tur: turi, kod: row.kod, nom: qisqa(row.nom as string, 160), birlik: row.birlik, ball: mos.ball, nima_uchun: mos.sabab.slice(0, 5), ...(mos.yetishmaydi.length ? { topilmadi_sozlar: mos.yetishmaydi } : {}),
          bolim: bolimYoli(byId, id), ...(turi !== 'bl' && turi !== 'rz' && ota ? { ish: { qator_id: ota.id, nom: qisqa(ota.nom, 80) } } : {}),
          ...(turi === 'bl' ? { resurs_soni: resSoni.get(id) ?? 0 } : {}), narx: son(row.narx), kat: row.kat ?? undefined, holat,
          ...(row.qoshimcha || row.zamena || row.replaces_line_id != null ? { belgi: row.zamena || row.replaces_line_id != null ? 'zamena' : 'qoshimcha' } : {}),
          ...(a.akt_id != null ? { f2_qoralamada_hajm: aktHajm.has(id) ? aktHajm.get(id) : null } : {}),
        };
      });
    }

    const kompaniya = ob.kompaniya_id == null ? null : Number(ob.kompaniya_id);
    if (manba.has('boshqa_smeta') && tur !== 'hammasi' && kompaniya != null) {
      const r = await m.query<Record<string, unknown>>(
        `select q.id, q.obyekt_id, o.nom as obyekt_nom, q.tur, q.kod, q.nom, q.birlik, q.kat, q.narx,
                (select count(*) from public.t2_qator c where c.ota_id = q.id and c.tur in ('rs','mat','ob')) as resurs_soni
           from public.t2_qator q join public.t2_obyekt o on o.id = q.obyekt_id
          where q.kompaniya_id = $1 and q.obyekt_id <> $2 and not o.namuna and coalesce(q.versiya_holat, 'faol') = 'faol' and q.tur = any($3::text[]) and ${andozaShart('q.nom', 'q.kod', '$4')}
          limit 2500`, [kompaniya, a.obyekt_id, turlar, andoza]);
      type G = { rep: Record<string, unknown>; mos: Mos; soni: number; obyektlar: Set<string> };
      const guruh = new Map<string, G>();
      for (const row of r.rows) {
        const mos = baholash(q, row.kod as string | null, row.nom as string | null);
        if (!mos) continue;
        const kalit = `${row.tur}|${kodKalit(row.kod as string | null)}|${matnKalit(row.nom as string | null)}|${matnKalit(row.birlik as string | null)}`;
        const g = guruh.get(kalit);
        if (!g) guruh.set(kalit, { rep: row, mos, soni: 1, obyektlar: new Set([String(row.obyekt_id)]) });
        else {
          g.soni++; g.obyektlar.add(String(row.obyekt_id));
          if (Number(row.resurs_soni) > Number(g.rep.resurs_soni) || (Number(row.resurs_soni) === Number(g.rep.resurs_soni) && son(row.narx) != null && son(g.rep.narx) == null)) g.rep = row;
        }
      }
      const royxat = [...guruh.values()].sort((x, y) => y.mos.ball - x.mos.ball || y.soni - x.soni || String(x.rep.nom ?? '').length - String(y.rep.nom ?? '').length || Number(x.rep.id) - Number(y.rep.id));
      hisob.boshqa_smeta = royxat.length;
      natija.boshqa_smeta = royxat.slice(0, limit).map((g) => ({
        manba: 'boshqa_smeta', nusxa_qator_id: Number(g.rep.id), tur: g.rep.tur, kod: g.rep.kod, nom: qisqa(g.rep.nom as string, 160), birlik: g.rep.birlik, ball: g.mos.ball, nima_uchun: g.mos.sabab.slice(0, 5),
        resurs_soni: Number(g.rep.resurs_soni), narx: son(g.rep.narx), nechta_smetada: g.obyektlar.size, namuna_obyekt: qisqa(g.rep.obyekt_nom as string, 50),
      }));
    }

    if (manba.has('katalog') && tur !== 'resurs' && tur !== 'hammasi' && kompaniya != null) {
      if (await jadvalBor(m, 'public.t2_ish_turi')) {
        const r = await m.query<Record<string, unknown>>(`select t.id, t.kod, t.nomi, t.birligi, t.narx from public.t2_ish_turi t where t.kompaniya_id = $1 and ${andozaShart('t.nomi', 't.kod', '$2')} limit 500`, [kompaniya, andoza]);
        const royxat = r.rows.map((row) => ({ row, mos: baholash(q, row.kod as string | null, row.nomi as string | null) })).filter((x): x is { row: Record<string, unknown>; mos: Mos } => x.mos != null)
          .sort((x, y) => y.mos.ball - x.mos.ball || Number(x.row.id) - Number(y.row.id));
        hisob.katalog = royxat.length;
        natija.katalog = royxat.slice(0, limit).map(({ row, mos }) => ({ manba: 'katalog', ish_turi_id: Number(row.id), kod: row.kod, nom: qisqa(row.nomi as string, 160), birlik: row.birligi, ball: mos.ball, nima_uchun: mos.sabab.slice(0, 4), narx: son(row.narx) }));
      }
    }

    if (manba.has('normativ') && tur !== 'resurs' && kompaniya != null) {
      if (mu.aktorId == null) ogoh.push('normativ manbasi o\'tkazib yuborildi: aktor o\'rnatilmagan (aktor_tanla).');
      else {
        const matnlar = [...new Set([a.matn, q.sozlar.map((s) => s.ru[s.ru.length - 1] ?? s.asl).join(' ')].map((x) => x.trim()).filter((x) => x.length >= 2))];
        const yig = new Map<string, Record<string, unknown>>();
        for (const mt of matnlar) {
          await m.query('savepoint ish_top_norm');
          try {
            const rr = (await m.query<{ r: { ok?: boolean; natijalar?: Array<Record<string, unknown>> } }>('select public.t2_normativ_qidir_v1($1::bigint, $2::bigint, $3::text, null, null, null, $4::int) as r', [mu.aktorId, kompaniya, mt, Math.max(limit, 10)])).rows[0]?.r;
            if (rr && rr.ok !== false) for (const x of rr.natijalar ?? []) yig.set(`${x.norma_kod}|${x.jadval_kod}|${x.hujjat_id}`, x);
            await m.query('release savepoint ish_top_norm');
          } catch (e) {
            await m.query('rollback to savepoint ish_top_norm');
            ogoh.push(`normativ qidiruvi bajarilmadi: ${qisqa(xatoMatni(e), 120)}`);
          }
        }
        const royxat = [...yig.values()].map((x) => ({ x, mos: baholash(q, x.norma_kod as string | null, x.nom as string | null) }))
          .sort((p, r2) => (r2.mos?.ball ?? 15) - (p.mos?.ball ?? 15));
        hisob.normativ = royxat.length;
        natija.normativ = royxat.slice(0, limit).map(({ x, mos }) => ({ manba: 'normativ', norma_kod: x.norma_kod, nom: qisqa(x.nom as string, 200), birlik: x.unit, tahrir: x.tahrir, bob_punkt: x.bob_punkt, jadval_kod: x.jadval_kod, sahifa_pdf: x.sahifa_pdf, hujjat_id: x.hujjat_id, ball: mos?.ball ?? 15, nima_uchun: mos?.sabab.slice(0, 4) ?? ['normativ bazasi o\'zi topdi'] }));
      }
    }

    const eng = Object.values(natija).flat().map((x) => x as { manba: string; ball: number; qator_id?: number; nusxa_qator_id?: number; kod?: string; nom: string })
      .sort((x, y) => y.ball - x.ball).slice(0, 3).map((x) => ({ manba: x.manba, id: x.qator_id ?? x.nusxa_qator_id ?? null, kod: x.kod ?? null, nom: qisqa(x.nom, 80), ball: x.ball }));
    return {
      matn: a.matn, tur, tushunildi: q.sozlar.map((s) => ({ soz: s.asl, ...(s.kod ? { shifr: true } : {}), muqobil: [...s.ru, ...s.yaqin].filter((x) => x !== matnKalit(s.asl)).slice(0, 4) })),
      sanoq: hisob, eng_yaxshi: eng, ...natija, ...(ogoh.length ? { ogohlantirishlar: ogoh } : {}),
      eslatma: 'Ball 90+ — ishonchli; 60 dan past — tekshiring (foydalanuvchidan so\'rang, taxmin qilmang). Smeta qator_id — zamena/ish_olib_tashla/norma_ozgartir/narx_tuzat uchun; nusxa_qator_id — ish_qosh/zamena nusxa_qator_id uchun.',
    };
  }),
});

export const QIDIRUV_TOOLLAR = [ishTop];
export type { SorovTayyor };
