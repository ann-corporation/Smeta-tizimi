/**
 * AMAL IJROCHILARI — xarid: kelgan kirimni bekor qilish va so'rovni smeta qatoriga bog'lash (20270303131000).
 * Qoidalar amal-ijro-tomonlar.ts dagi bilan bir xil: faqat mavjud API klientlari, oldindan ko'rish + tasdiqdan keyin yozish, server — oxirgi qo'riqchi.
 * Bitta nomzod qolsa ham u ko'rinishda to'liq nomi bilan aytiladi — foydalanuvchi tasdiqlamaguncha hech narsa yozilmaydi.
 */
import { kelganXaridlarOl, xaridKirimStorno, zayavkaQatorBogla, type KelganXarid } from '../../api/t2-xarid-storno';
import { xaridNavbatOl } from '../../api/t2-xarid';
import { sbOqi } from '../../api/supabase';
import { t2ToliqOqi } from '../../api/t2-toliq-oqish';
import { boglashRadMatni, SABAB_KAMIDA, stornoRadMatni } from '../xarid-storno';
import { mosTanla } from './amal-ijro-tomonlar';
import type { AmalNatija, AmalSessiya, Ijrochi, Nomzod } from './amal-motor';

const KOMPANIYA_YOQ: AmalNatija = { ok: false, xabar: 'Kompaniya tanlanmagan.' };
const nomi = (s: AmalSessiya | undefined, param: string, zaxira: string): string => (s?.malumot[`${param}Nom`] as string | undefined) ?? zaxira;
const miqdor = (v: number | null): string => (v == null ? 'miqdori noma‘lum' : String(v));
/** Buyruq so'zlari material nomi sifatida qidirilmaydi. */
const BUYRUQ = /\b(kelgan|xarid\p{L}*|kirim\p{L}*|bekor|qaytar\p{L}*|qilish|smeta\p{L}*|qator\p{L}*|so.?rov\p{L}*|bog.?la\p{L}*|отмен\p{L}*|приход\p{L}*|закуп\p{L}*|привяз\p{L}*|заявк\p{L}*|смет\p{L}*|строк\p{L}*)/giu;
const material = (matn: string): string => matn.replace(BUYRUQ, ' ');
const top3 = <T>(rs: readonly T[], matn: string, nomFn: (x: T) => string, idFn: (x: T) => number): Nomzod[] => mosTanla(rs, material(matn), nomFn).slice(0, 3).map((x) => ({ id: idFn(x), nom: nomFn(x) }));
const kelganNomi = (x: KelganXarid): string => `${x.nomi}, ${miqdor(x.keldi_miqdor)} ${x.birligi} (${x.obyekt ?? '—'}, ${x.yetkazuvchi}${x.keldi_vaqt ? `, ${x.keldi_vaqt.slice(0, 10)}` : ''})`;

type Sorov = { id: number; obyekt_id: number; obyekt: string | null; nomi: string; miqdor: number; birligi: string | null };
type Qator = { qator_id: number; kod: string | null; nom: string | null; birlik: string | null; kat: string | null; smeta_hajm: number | null };

export const IJROCHILAR_XARID: Readonly<Record<string, Ijrochi>> = {
  'xarid.kirim_storno': {
    nomzod: {
      xarid: async (_p, ctx, s) => {
        if (ctx.kompaniyaId == null) return [];
        const r = await kelganXaridlarOl(ctx.kompaniyaId, ctx.obyektId);
        return r.ok ? top3(r.kirimlar, s.matn, kelganNomi, (x) => x.id) : [];
      },
    },
    tekshir: async (p) => (String(p.sabab ?? '').trim().length < SABAB_KAMIDA ? { param: 'sabab', tozala: ['sabab'], savol: `Kirim nega bekor qilinadi? Yozing (kamida ${SABAB_KAMIDA} belgi).` } : null),
    korinish: (p, _ctx, s) => ({ matn: `Kelgan xarid kirimi BEKOR QILINADI: ${nomi(s, 'xarid', `xarid #${String(p.xarid)}`)}\nSabab: ${String(p.sabab)}\nMiqdor obyekt ombori qoldig‘idan chiqadi, xarid yana «sotib olindi, kelishi kutilmoqda» bo‘ladi. Mol ishlatilgan yoki hisobga olingan bo‘lsa server rad etadi.` }),
    ijro: async (p, ctx, operationId) => {
      if (ctx.kompaniyaId == null) return KOMPANIYA_YOQ;
      const r = await xaridKirimStorno({ kompaniyaId: ctx.kompaniyaId, xaridId: Number(p.xarid), sabab: String(p.sabab).trim(), operationId });
      return r.ok ? { ok: true, xabar: 'Kirim bekor qilindi, xarid yana kutilayotganlar ro‘yxatida.', havola: '/admin/xarid' } : { ok: false, xabar: stornoRadMatni(r) };
    },
  },
  'xarid.smeta_bogla': {
    nomzod: {
      zayavka: async (_p, ctx, s) => {
        if (ctx.kompaniyaId == null) return [];
        const r = await xaridNavbatOl(ctx.kompaniyaId);
        if (!r.ok) return [];
        const bor = new Map<number, Sorov>();
        for (const z of [...r.natija.sotib_olish, ...r.natija.tasdiqlash, ...r.natija.meniki]) if (!bor.has(z.id) && (ctx.obyektId == null || z.obyekt_id === ctx.obyektId)) bor.set(z.id, z);
        s.malumot.sorovlar = bor;
        return top3([...bor.values()], s.matn, (z) => `№${z.id} ${z.nomi}, ${z.miqdor} ${z.birligi ?? ''} (${z.obyekt ?? '—'})`, (z) => z.id);
      },
      qator: async (p, _ctx, s) => {
        const z = (s.malumot.sorovlar as Map<number, Sorov> | undefined)?.get(Number(p.zayavka));
        if (!z) return [];
        const r = await t2ToliqOqi<Qator>(sbOqi, { jadval: 't2_qator_holat', filtr: `obyekt_id=eq.${z.obyekt_id}&tur=in.(mat,rs)`, ustunlar: 'qator_id,kod,nom,birlik,kat,smeta_hajm', limit: 50000 }, 'qator_id');
        const rs = (r?.ok && Array.isArray(r.qatorlar) ? r.qatorlar : []).filter((q) => q.smeta_hajm !== 0 && !/^(ЧЕЛ|МАШ|CHEL|MASH)$/i.test((q.kat ?? '').trim()));
        const nom = (q: Qator) => `${q.kod ?? ''} ${q.nom ?? ''} (${q.birlik ?? '—'}; smeta ${miqdor(q.smeta_hajm)})`.trim();
        // Faqat foydalanuvchi YOZGAN so'zlar bo'yicha (so'rov nomidan taxmin qilinmaydi). Hech biri mos kelmasa butun smetadan tasodifiy uchtasi taklif qilinmaydi.
        return mosTanla(rs, material(s.matn), nom).length < rs.length ? top3(rs, s.matn, nom, (q) => q.qator_id) : [];
      },
    },
    korinish: (p, _ctx, s) => ({ matn: `So‘rov smeta qatoriga BOG‘LANADI: ${nomi(s, 'zayavka', `so‘rov #${String(p.zayavka)}`)} → ${nomi(s, 'qator', `qator #${String(p.qator)}`)}\nSmeta va so‘rov miqdori o‘zgarmaydi. Noto‘g‘ri bo‘lsa bekor qiling va qatorni «Xarid» sahifasida o‘zingiz tanlang.` }),
    ijro: async (p, ctx, operationId) => {
      if (ctx.kompaniyaId == null) return KOMPANIYA_YOQ;
      const r = await zayavkaQatorBogla({ kompaniyaId: ctx.kompaniyaId, zayavkaId: Number(p.zayavka), qatorId: Number(p.qator), operationId });
      return r.ok ? { ok: true, xabar: 'So‘rov smeta qatoriga bog‘landi.', havola: '/admin/xarid' } : { ok: false, xabar: boglashRadMatni(r) };
    },
  },
};
