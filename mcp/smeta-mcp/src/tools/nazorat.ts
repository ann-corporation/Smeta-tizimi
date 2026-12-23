/**
 * NAZORAT o'qish toollari (faqat o'qish): sayt sahifalari va yordamchi bilan BITTA hisob (`frontend/src/lib/jarvis/nazorat`).
 * `t2_kesh_*` o'ramlari keshga yozadi, shuning uchun READ ONLY emas, lekin tranzaksiya har doim ROLLBACK qilinadi - bazada hech narsa qolmaydi.
 */
import { z } from 'zod';
import { nazoratOqi, type NazoratCtx, type NazoratNom } from '../frontend';
import { tranzaksiya, type Mijoz } from '../db';
import { tool } from '../tool';
import { azoTekshir } from './ish-oqimi';

const NOM = /^[a-z][a-z0-9_]*$/;
const toza = (s: string) => { if (!NOM.test(s)) throw new Error('NAZORAT: nom noto\'g\'ri.'); return s; };

/** PostgREST uslubidagi filtr (faqat eq/gt/gte/lte/in) -> parametrli SQL. Boshqa operator rad etiladi. */
export function nazoratSql(s: { jadval?: string; filtr?: string; ustunlar?: string; tartib?: string; limit?: number }): { sql: string; params: unknown[] } {
  const params: unknown[] = [];
  const shart = (s.filtr ?? '').split('&').filter(Boolean).map((f) => {
    const m = /^([a-z0-9_]+)=(eq|gt|gte|lte|in)\.(.*)$/.exec(f);
    if (!m) throw new Error('NAZORAT: filtr noto\'g\'ri.');
    const [, ustun, op, qiymat] = m;
    if (op === 'in') { params.push(qiymat.replace(/^\(|\)$/g, '').split(',')); return `${toza(ustun)}::text = any($${params.length}::text[])`; }
    params.push(qiymat);
    return `${toza(ustun)} ${{ eq: '=', gt: '>', gte: '>=', lte: '<=' }[op as 'eq']} $${params.length}`;
  });
  const ustunlar = (s.ustunlar ?? '').split(',').map(toza).join(', ');
  const [tu, yonalish] = (s.tartib ?? '').split('.');
  const tartib = tu ? ` order by ${toza(tu)} ${yonalish === 'desc' ? 'desc' : 'asc'}` : '';
  return { sql: `select ${ustunlar}, count(*) over() as jami_soni from public.${toza(s.jadval ?? '')} where ${shart.join(' and ')}${tartib} limit ${Math.min(Math.max(1, Math.trunc(s.limit ?? 5000)), 5000)}`, params };
}

function ctxYasa(m: Mijoz, kompaniyaId: number, actorId: number, ruxsatlar: ReadonlySet<string>): NazoratCtx {
  return {
    kompaniyaId, actorId, bugun: new Date(Date.now() + 5 * 3_600_000).toISOString().slice(0, 10), text: (uz, _ru, q) => (q ? uz.replace(/\{([a-z]+)\}/g, (t, n: string) => (n in q ? String(q[n]) : t)) : uz),
    ruxsat: (p) => ruxsatlar.has(p),
    rpc: async (fn, args) => {
      const kalitlar = Object.keys(args);
      const params = kalitlar.map((k) => { const v = args[k]; return v && typeof v === 'object' && !Array.isArray(v) ? JSON.stringify(v) : v; });
      try {
        const r = (await m.query<{ r: unknown }>(`select public.${toza(fn)}(${kalitlar.map((k, i) => `${toza(k)} => $${i + 1}`).join(', ')}) as r`, params)).rows[0]?.r;
        return { status: 200, data: r };
      } catch (e) {
        return { status: (e as { code?: string }).code === '42501' ? 403 : 502, data: null };
      }
    },
    oqi: async (s) => {
      // Jadval ruxsati sayt /api/sb dagi bilan bir xil bo'lishi ko'rinish funksiyasida tekshiriladi (NAZORAT_RUXSAT va arzon yopilgan shartlari).
      const { sql, params } = nazoratSql(s);
      const rows = (await m.query<Record<string, unknown>>(sql, params)).rows;
      const jami = rows.length ? Number(rows[0].jami_soni) : 0;
      const limit = s.limit ?? 5000;
      return { ok: true, qatorlar: rows.map(({ jami_soni: _j, ...x }) => x) as never[], soni: rows.length, jamiServerda: jami, toliq: rows.length >= jami || rows.length >= limit && s.limit != null };
    },
  };
}

const CAPABILITY = ['financial.read', 'document.read', 'smeta.read', 'narx.read', 'f2.read'] as const;
const nazoratTool = (nom: NazoratNom, tavsif: string) => tool({
  nom,
  tavsif: `${tavsif} Sayt sahifasi bilan bir xil raqamlar (ikkinchi formula yo'q). Javob: xulosa, raqamlar (noma'lum = null, 0 emas), qatorlar, izohlar, manba (sahifa va RPC). Faqat o'qish (tranzaksiya ROLLBACK). Aktor kerak.`,
  kirish: { kompaniya_id: z.number().int().positive() },
  yozadi: false,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(a.kompaniya_id)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
    return tranzaksiya(mu.hovuz(), { rollback: true, kontekst: { aktorId: aktor }, timeoutMs: mu.sozlama.timeoutMs, dbRol: mu.sozlama.dbRol }, async (m) => {
      await azoTekshir(m, a.kompaniya_id, aktor);
      const ruxsatlar = new Set<string>();
      for (const p of CAPABILITY) {
        if ((await m.query<{ ok: boolean }>('select public.t2_permission_allowed_v2($1::bigint, $2::bigint, $3::text) as ok', [a.kompaniya_id, aktor, p])).rows[0]?.ok === true) ruxsatlar.add(p);
      }
      return nazoratOqi(ctxYasa(m, a.kompaniya_id, aktor, ruxsatlar), nom);
    });
  },
});

export const NAZORAT_TOOLLAR = [
  nazoratTool('pul_qotgan', 'Pul qayerda qotib qolgan (F-2/F-3/to\'lanmagan/material/avans).'),
  nazoratTool('obyekt_zarar', 'Qaysi obyekt zararda va nega.'),
  nazoratTool('kim_kechiktiryapti', 'Kim ishni kechiktiryapti, nechta va necha kun.'),
  nazoratTool('material_farq', 'Material: smeta va haqiqat farqi, F-2 da haqiqiy kirim narxidan arzon yopilgan qatorlar.'),
  nazoratTool('oy_kerak', 'Bu oy qancha pul va nima kerak.'),
  nazoratTool('taminot_narx', 'Ta\'minot narx nazorati: narxli/narxsiz kirimlar va sababi, narxi oshgan ta\'minotchilar.'),
  nazoratTool('imzo_nazorat', 'Imzo nazorati: imzo kutayotganlar, chiqarilgandan keyin o\'zgargan va bekor qilingan nusxalar.'),
  nazoratTool('pto_qarz', 'PTO hujjat qarzi (AOSR va boshqalar: yo\'q, sanasiz, imzosiz, skansiz).'),
];
