/**
 * «Tizim topdi» yopishlari: serverda (kim, qachon, sabab). Server funksiyasi yo'q bo'lsa — avvalgidek shu brauzerda.
 * Brauzerdagi eski yopishlar bir marta jim serverga ko'chiriladi; yozilmagani brauzerda qoladi.
 */
import { useEffect, useState } from 'react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { yangiOperationId } from '../../api/supabase';
import { buxTopilmaYopiqOl, buxTopilmaYopish } from '../../api/t2-bux-hisob';
import { yopilganlarOl, yopilganlarYoz, type Topilma, type Yopilgan } from '../../lib/buxgalteriya/topilma';

export type YopilganKim = Record<string, Yopilgan[string] & { kim?: string | null }>;

async function serverdan(kid: number): Promise<YopilganKim | null> {
  try {
    const r = await buxTopilmaYopiqOl(kid);
    if (!r.ok || !Array.isArray(r.natija?.qatorlar)) return null;
    return Object.fromEntries(r.natija.qatorlar.map((q) => [q.kalit, { sabab: q.sabab, imzo: q.imzo, vaqt: q.vaqt, kim: q.kim }]));
  } catch { return null; }
}

async function yoz(kid: number, kalit: string, imzo: string, sabab: string | null): Promise<boolean> {
  try {
    const r = await buxTopilmaYopish({ kompaniyaId: kid, kalit, imzo, sabab, operationId: yangiOperationId() });
    return !!r.ok;
  } catch { return false; }
}

export function useYopilganlar(kid: number) {
  const [lokal, setLokal] = useState<Yopilgan>(() => yopilganlarOl(kid));
  const [server, setServer] = useState<YopilganKim | null>(null);

  useEffect(() => {
    let tirik = true;
    void (async () => {
      let s = await serverdan(kid);
      if (!tirik) return;
      if (s) {
        const qoldi: Yopilgan = {};
        let kochdi = false;
        for (const [kalit, v] of Object.entries(yopilganlarOl(kid))) {
          if (s[kalit]) continue;
          if (await yoz(kid, kalit, v.imzo, v.sabab)) kochdi = true; else qoldi[kalit] = v;
        }
        yopilganlarYoz(kid, qoldi);
        if (kochdi) s = (await serverdan(kid)) ?? s;
        if (!tirik) return;
        setLokal(qoldi);
      }
      setServer(s);
    })();
    return () => { tirik = false; };
  }, [kid]);

  const lokalYoz = (y: Yopilgan) => { setLokal(y); yopilganlarYoz(kid, y); };

  const yopSaqla = async (x: Topilma, sabab: string): Promise<boolean> => {
    if (!server) { lokalYoz({ ...lokal, [x.id]: { sabab, imzo: x.imzo, vaqt: new Date().toISOString() } }); return true; }
    if (!(await yoz(kid, x.id, x.imzo, sabab))) { toast(t('Saqlab bo‘lmadi'), 'danger'); return false; }
    setServer((await serverdan(kid)) ?? { ...server, [x.id]: { sabab, imzo: x.imzo, vaqt: new Date().toISOString() } });
    return true;
  };

  const qaytar = async (kalit: string) => {
    if (server?.[kalit]) {
      if (!(await yoz(kid, kalit, server[kalit].imzo, null))) { toast(t('Saqlab bo‘lmadi'), 'danger'); return; }
      const s = { ...server }; delete s[kalit]; setServer(s);
    }
    if (lokal[kalit]) { const y = { ...lokal }; delete y[kalit]; lokalYoz(y); }
  };

  const yopilgan: YopilganKim = { ...lokal, ...(server ?? {}) };
  return { yopilgan, serverda: server != null, yopSaqla, qaytar };
}
