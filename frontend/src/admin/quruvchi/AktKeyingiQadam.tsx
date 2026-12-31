/**
 * Fakt saqlangandan keyingi qadam: yashirin ishga akt yo'q bo'lsa — «AOSR tayyorlash» (mavjud taklif oynasi), akti bor, lekin fakt oshib ketgan
 * bo'lsa — qolgan hajm (ijro to'liqligi oynasi). Yashirin ish belgisi mavjud qamrovdan (`sbAosrCoverageOl` + `ishQamrovi`); o'qilmasa taklif chiqmaydi.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList } from 'lucide-react';
import { sbAosrCoverageOl, sbQatorMetaOl } from '../../api/t2-aosr';
import { sbAosrV2Ol } from '../../api/t2-ijro';
import { aosrBogHajmQatiy, eskiHajmOl } from '../../api/t2-aosr-hajm';
import { aktHajmlari, aosrQamrovi } from '../../lib/akt-hajm';
import { qoralamaSababi } from '../../lib/aosr-hayot';
import { ishQamrovi } from '../../lib/aosr-resurs';
import { hajmMatni } from '../../lib/ijro-toplam/qamrov';
import { t } from '../../i18n/til';

type AktTaklif = { qatorId: number; nom: string; birlik: string | null; /** null — akt umuman yo'q; son — aktsiz qolgan hajm. */ qolgan: number | null };

/** Saqlangan qatorlar ichidan akt kerak bo'lgan yashirin ishlar (material qatori saqlansa — turgan ishi). */
async function aktTakliflariOl(kompaniyaId: number, obyektId: number, qatorIds: readonly number[]): Promise<AktTaklif[]> {
  const [c, meta] = await Promise.all([sbAosrCoverageOl(obyektId), sbQatorMetaOl(obyektId)]);
  if (!c.ok || !Array.isArray(c.qatorlar)) return [];
  const metaX = new Map(meta.map((m) => [m.id, m] as const));
  const kerak = new Set<number>();
  for (const id of qatorIds) { kerak.add(id); const m = metaX.get(id); if (m && m.tur !== 'bl' && m.ota_id != null) kerak.add(m.ota_id); }
  let ishlar = ishQamrovi(c.qatorlar, meta).filter((x) => x.yashirin && kerak.has(x.qator_id) && Number(x.fakt_hajm) > 0).map((x) => ({ ...x, fakt_hajm: Number(x.fakt_hajm) }));
  const qolgan = new Map<number, number>();
  if (ishlar.some((x) => x.akt_bor)) {
    const a = await sbAosrV2Ol(kompaniyaId, obyektId);
    const aktlar = a.ok && Array.isArray(a.qatorlar) ? a.qatorlar : null;
    const hajm = aktlar && await aosrBogHajmQatiy(kompaniyaId, aktlar.map((x) => x.id));
    if (aktlar && hajm) {
      const eski = await eskiHajmOl(kompaniyaId, aktlar.map((x) => x.id));
      const qisqa = aktlar.map((x) => ({ id: x.id, holat: x.holat, tur: x.tur, qoralama: !!qoralamaSababi(x) }));
      const bog = new Map([...hajm].map(([id, q]) => [id, [...q.keys()]] as const));
      ishlar = aosrQamrovi(ishlar, qisqa, bog);
      for (const [q, h] of aktHajmlari({ aktlar: qisqa, bog, hajm, qamrov: ishlar, eski }).qator) if (h.holat === 'kam' && h.farq != null) qolgan.set(q, h.farq);
    }
  }
  return ishlar.filter((x) => !x.akt_bor || qolgan.has(x.qator_id)).map((x) => ({ qatorId: x.qator_id, nom: x.nom ?? `#${x.qator_id}`, birlik: x.birlik, qolgan: x.akt_bor ? qolgan.get(x.qator_id)! : null }));
}

const KORINADI = 3;
export function AktKeyingiQadam({ kompaniyaId, obyektId, oy, qatorIds }: { kompaniyaId: number; obyektId: number; /** YYYY-MM */ oy: string; qatorIds: readonly number[] }) {
  const [takliflar, setTakliflar] = useState<AktTaklif[]>([]);
  const kalit = useMemo(() => [...new Set(qatorIds)].sort((a, b) => a - b).join(','), [qatorIds]);
  useEffect(() => {
    setTakliflar([]);
    if (!kalit) return;
    let faol = true;
    void aktTakliflariOl(kompaniyaId, obyektId, kalit.split(',').map(Number)).then((r) => { if (faol) setTakliflar(r); }, () => undefined);
    return () => { faol = false; };
  }, [kompaniyaId, obyektId, kalit]);
  if (!takliflar.length) return null;
  return (
    <section className="rounded-md border border-accent p-3" aria-label={t('Keyingi qadam: yashirin ish akti')} data-testid="akt-keyingi-qadam">
      <h3 className="m-0 mb-2 text-[14px] font-semibold">{t('Keyingi qadam: yashirin ish akti')}</h3>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {takliflar.slice(0, KORINADI).map((x) => (
          <li key={x.qatorId} className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <span className="min-w-0 flex-1 basis-[200px]">{x.nom}{x.qolgan != null && <span className="block text-[12px] text-warn">{t('{x} {b} ga akt yo‘q', { x: hajmMatni(x.qolgan), b: x.birlik ?? '' })}</span>}</span>
            <Link className="fz-btn min-h-[44px] justify-center" to={x.qolgan == null ? `/admin/aosr?obyekt=${obyektId}&oy=${oy}&qator=${x.qatorId}&taklif=1` : `/admin/maydon?tab=ijro&obyekt=${obyektId}`}>
              <ClipboardList size={16} aria-hidden="true" />{x.qolgan == null ? t('AOSR tayyorlash') : t('Qolgan hajmga akt')}</Link>
          </li>
        ))}
      </ul>
      {takliflar.length > KORINADI && <Link className="mt-2 inline-flex min-h-[44px] items-center text-[13px] underline" to={`/admin/aosr?obyekt=${obyektId}&oy=${oy}&taklif=1`}>{t('Yana {n} ta yashirin ish', { n: takliflar.length - KORINADI })}</Link>}
    </section>
  );
}
