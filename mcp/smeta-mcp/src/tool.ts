import { z } from 'zod';
import { lokalAudit } from './audit';
import { xatoMatni } from './maxfiy';
import { maslahatQosh } from './xato-maslahat';
import type { Muhit } from './muhit';
import { argImzo, dryRunBor, javobCheklash, operationIdOzida, tasdiqOzida, yozishKirish, yozishSiyosati } from './xavfsiz';

export type ToolTarif<S extends z.ZodRawShape = z.ZodRawShape> = {
  nom: string;
  tavsif: string;
  kirish: S;
  yozadi: boolean;
  bajar: (a: z.infer<z.ZodObject<S>>, mu: Muhit) => Promise<unknown>;
};

export const tool = <S extends z.ZodRawShape>(t: ToolTarif<S>): ToolTarif => t as unknown as ToolTarif;

/** Umumiy maydonlar. */
export const dryRun = z.boolean().optional().describe('true — preview qaytaradi va ROLLBACK (bazaga yozilmaydi). Standart: true (preview). Haqiqiy yozish: dry_run:false + tasdiq:true.');
export const obyektIdS = z.number().int().positive().describe('t2_obyekt.id');

export type ToolJavob = { content: Array<{ type: 'text'; text: string }>; isError?: boolean };

/** Natijani matnga: satr — o'zi (markdown), qolgani — ixcham JSON. */
export function matnga(x: unknown): string {
  if (typeof x === 'string') return x;
  return JSON.stringify(x, (_k, v) => (typeof v === 'bigint' ? v.toString() : v instanceof Map ? Object.fromEntries(v) : v instanceof Set ? [...v] : v));
}

export type ChaqiruvOpsiya = {
  /** true — yozish siyosati (dry_run standart + tasdiq) chaqiruvchi tomonidan allaqachon qo'llangan (masofaviy server). */
  siyosatTekshirilgan?: boolean;
};

/** Tool chaqiruvi: zod tekshiruvi → yozish siyosati → bajarish → javob hajmi chegarasi → lokal audit; xato matni maxfiy qiymatsiz. Server ham, testlar ham shuni ishlatadi. */
export async function toolChaqir(t: ToolTarif, mu: Muhit, xom: unknown, opsiya: ChaqiruvOpsiya = {}): Promise<ToolJavob> {
  const t0 = Date.now();
  let args: unknown = xom;
  try {
    let a = z.object(yozishKirish(t)).strict().parse(xom ?? {}) as Record<string, unknown>;
    let haqiqiy = false;
    if (t.yozadi && !opsiya.siyosatTekshirilgan) {
      const y = yozishSiyosati(t, a);
      if ('xato' in y) {
        const msg = maslahatQosh(y.xato);
        await lokalAudit(mu.sozlama.auditFayl, { vaqt: new Date().toISOString(), tool: t.nom, args: a, ok: false, natija: msg, ms: Date.now() - t0 });
        return { content: [{ type: 'text', text: msg }], isError: true };
      }
      a = y.args; haqiqiy = y.haqiqiy;
    } else if (t.yozadi) haqiqiy = a.dry_run === false || !dryRunBor(t);
    args = a;
    // operation_id: tool o'zida operation_id bo'lmasa — shu sessiyada takror chaqiruv qayta yozmaydi (bir xil argument → avvalgi natija).
    const opId = typeof a.operation_id === 'string' ? a.operation_id : null;
    const kalit = t.yozadi && haqiqiy && opId && !operationIdOzida(t) ? `${t.nom}:${opId}` : null;
    if (kalit) {
      const eski = mu.amalKesh.get(kalit);
      if (eski) {
        if (eski.imzo !== argImzo(a)) {
          const msg = maslahatQosh(`OPERATION_ID_BOSHQA — ${t.nom}: bu operation_id boshqa argumentlar bilan ishlatilgan. Yangi amal uchun yangi uuid bering; qayta yuborish uchun argumentlar bir xil bo'lsin.`);
          return { content: [{ type: 'text', text: msg }], isError: true };
        }
        return { content: [{ type: 'text', text: eski.matn }] };
      }
    }
    // Tool o'zida bo'lmagan `tasdiq` ni bajar'ga uzatmaymiz (u faqat shlyuz maydoni).
    const bajarArgs = !tasdiqOzida(t) && 'tasdiq' in a ? Object.fromEntries(Object.entries(a).filter(([k]) => k !== 'tasdiq')) : a;
    const natija = await t.bajar(bajarArgs as never, mu);
    const ch = javobCheklash(matnga(natija));
    const text = ch.text;
    if (kalit && !ch.toliq_emas) {
      let belgi = text;
      try { const j = JSON.parse(text); if (j && typeof j === 'object' && !Array.isArray(j)) belgi = JSON.stringify({ ...j, takror_chaqiruv: true }); } catch { /* matn — o'zi */ }
      mu.amalKesh.set(kalit, { imzo: argImzo(a), matn: belgi });
    }
    const sid = natija && typeof natija === 'object' && 'snapshot_id' in natija ? (natija as { snapshot_id: number | null }).snapshot_id : undefined;
    const dry = natija && typeof natija === 'object' && 'dry_run' in natija ? (natija as { dry_run: boolean }).dry_run : undefined;
    await lokalAudit(mu.sozlama.auditFayl, { vaqt: new Date().toISOString(), tool: t.nom, args, ok: true, natija: text, snapshot_id: sid, dry_run: dry, ms: Date.now() - t0 });
    return { content: [{ type: 'text', text }] };
  } catch (e) {
    const msg = maslahatQosh(e instanceof z.ZodError ? `ARGUMENT_XATO — Argument xatosi: ${e.issues.map((i) => `${i.path.join('.') || '(ildiz)'}: ${i.message}`).join('; ')}` : xatoMatni(e));
    await lokalAudit(mu.sozlama.auditFayl, { vaqt: new Date().toISOString(), tool: t.nom, args, ok: false, natija: msg, ms: Date.now() - t0 });
    return { content: [{ type: 'text', text: msg }], isError: true };
  }
}
