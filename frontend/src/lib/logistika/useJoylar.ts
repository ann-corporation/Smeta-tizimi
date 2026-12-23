/** Joylar daftari: server ro'yxati; server hali yangilanmagan bo'lsa — obyektlarning o'zi (nuqtasi bilan). Loyiha › shartnoma › obyekt guruhi shu yerda. */
import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { lgJoylar } from '../../api/t2-logistika';
import { obyektlarKeshdan } from '../../api/t2-obyektlar-kesh';
import { guruhYorligi, ierarxiyaOl, obyektGuruhla, type IerarxiyaManba } from '../obyekt-ierarxiya';
import { obyektlardanJoylar, type Joy } from './joylar';

export type JoyGuruhi = { kalit: string; nom: string; tur: 'obyekt' | 'ombor' | 'yetkazuvchi' | 'boshqa'; joylar: Joy[] };
type Ob = { id: number; nom: string | null; loyiha_id?: number | null; lat?: number | null; lng?: number | null };

export function joyGuruhlari(joylar: readonly Joy[], obyektlar: readonly Ob[], ier: IerarxiyaManba | null): JoyGuruhi[] {
  const ob = joylar.filter((j) => j.obyekt_id != null && (j.tur === 'obyekt' || j.tur === 'darvoza'));
  const ids = new Set(ob.map((j) => j.obyekt_id as number));
  const royxat: Ob[] = [...ids].map((id) => obyektlar.find((o) => o.id === id) ?? { id, nom: ob.find((j) => j.obyekt_id === id)?.nom ?? null });
  const r: JoyGuruhi[] = obyektGuruhla(royxat, ier).map((g) => ({
    kalit: 'g' + g.kalit, nom: guruhYorligi(g), tur: 'obyekt',
    joylar: g.obyektlar.flatMap((o) => ob.filter((j) => j.obyekt_id === o.id).sort((a, b) => (a.tur === b.tur ? a.nom.localeCompare(b.nom) : a.tur === 'obyekt' ? -1 : 1))),
  }));
  const qosh = (kalit: string, nom: string, tur: JoyGuruhi['tur'], f: (j: Joy) => boolean) => { const x = joylar.filter((j) => !ob.includes(j) && f(j)); if (x.length) r.push({ kalit, nom, tur, joylar: x }); };
  qosh('ombor', 'Omborlar', 'ombor', (j) => j.tur === 'ombor');
  qosh('yetkazuvchi', 'Yetkazuvchilar', 'yetkazuvchi', (j) => j.tur === 'yetkazuvchi');
  qosh('boshqa', 'Karyer, zavod va boshqa joylar', 'boshqa', (j) => j.tur !== 'ombor' && j.tur !== 'yetkazuvchi');
  return r;
}

type Holat = { joylar: Joy[]; obyektlar: Ob[]; ier: IerarxiyaManba | null; yozaOladi: boolean; server: boolean; yukl: boolean; xato: string | null };
export function useJoylar(kompaniyaId: number) {
  const qc = useContext(QueryClientContext) ?? null;
  const [h, setH] = useState<Holat>({ joylar: [], obyektlar: [], ier: null, yozaOladi: false, server: false, yukl: true, xato: null });
  const yangila = useCallback(async () => {
    if (!kompaniyaId) return;
    const [r, o, ier] = await Promise.all([lgJoylar(kompaniyaId), obyektlarKeshdan(qc, kompaniyaId), ierarxiyaOl(kompaniyaId)]);
    const obyektlar = (o.ok ? o.qatorlar ?? [] : []) as Ob[];
    setH({ joylar: r.ok ? r.natija.joylar : obyektlardanJoylar(obyektlar), obyektlar, ier, yozaOladi: r.ok && r.natija.yozaOladi, server: r.ok, yukl: false, xato: r.ok || r.code === 'SERVER_YANGILANMAGAN' ? null : r.code });
  }, [kompaniyaId, qc]);
  useEffect(() => { void yangila(); }, [yangila]);
  const guruhlar = useMemo(() => joyGuruhlari(h.joylar, h.obyektlar, h.ier), [h]);
  return { ...h, guruhlar, yangila };
}
