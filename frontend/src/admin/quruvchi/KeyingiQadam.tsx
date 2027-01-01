/**
 * Prorab «keyingi qadam»: yashirin ishga akt (AktKeyingiQadam) va bugun beton quyilgan bo'lsa — laboratoriyaga sinov so'rovi taklifi (ish, konstruksiya, tur oldindan to'lgan).
 * Mavjud SinovSorovYubor oqimi; shu ish uchun bugun so'rov bo'lsa qayta taklif qilinmaydi (takrorni oldindan ushlash).
 */
import { useEffect, useMemo, useState } from 'react';
import { FlaskConical } from 'lucide-react';
import { sorovlarOl } from '../../api/t2-lab-sorov';
import { betonQuyishmi } from '../../lib/laboratoriya/beton-fakt';
import { SinovSorovYubor } from '../laboratoriya/SinovSorovYubor';
import { AktKeyingiQadam } from './AktKeyingiQadam';
import { t } from '../../i18n/til';

export type FaktIsh = { qatorId: number; nom: string; birlik: string | null };

export function KeyingiQadam({ kompaniyaId, obyektId, bugun, fakt }: { kompaniyaId: number; obyektId: number; bugun: string; fakt: readonly FaktIsh[] }) {
  const ishlar = useMemo(() => [...new Map(fakt.filter((x) => betonQuyishmi(x.nom, x.birlik)).map((x) => [x.qatorId, x])).values()], [fakt]);
  const [sorovli, setSorovli] = useState<Set<number> | null>(null);
  const [ochiq, setOchiq] = useState<number | null>(null);
  const bor = ishlar.length > 0;
  useEffect(() => {
    if (!bor) return;
    let tirik = true;
    setSorovli(null);
    void sorovlarOl(kompaniyaId, { yonalish: 'yuborilgan', obyektId }).then((r) => {
      if (!tirik) return;
      /* O'qilmasa (ruxsat/server) taklif yashirilmaydi — yuborishni server baribir tekshiradi. */
      setSorovli(new Set(r.ok ? r.natija.filter((x) => x.holat !== 'bekor' && x.qator_id != null && x.yaratildi.slice(0, 10) >= bugun).map((x) => x.qator_id!) : []));
    }, () => { if (tirik) setSorovli(new Set()); });
    return () => { tirik = false; };
  }, [kompaniyaId, obyektId, bugun, bor]);
  const qolgan = sorovli ? ishlar.filter((x) => !sorovli.has(x.qatorId)) : [];
  const idlar = useMemo(() => fakt.map((x) => x.qatorId), [fakt]);
  const akt = <AktKeyingiQadam kompaniyaId={kompaniyaId} obyektId={obyektId} oy={bugun.slice(0, 7)} qatorIds={idlar} />;
  if (!qolgan.length) return akt;
  return (
    <>
    {akt}
    <section className="rounded-md border border-accent p-3" aria-label={t('Keyingi qadam')} data-testid="keyingi-qadam">
      <h3 className="m-0 mb-2 text-[16px] font-semibold">{t('Keyingi qadam: beton sinovi')}</h3>
      <ul className="flex flex-col gap-2">
        {qolgan.map((x) => (
          <li key={x.qatorId} className="text-[13px]">
            <p className="m-0">{x.nom}</p>
            {ochiq === x.qatorId ? (
              <SinovSorovYubor kompaniyaId={kompaniyaId} kontekst={{ obyektId, qatorId: x.qatorId, qatorNom: x.nom, sinovTuri: 'beton_kub', konstruksiya: x.nom.slice(0, 300) }}
                onYopish={() => setOchiq(null)} onYuborildi={() => { setOchiq(null); setSorovli((s) => new Set([...(s ?? []), x.qatorId])); }} />
            ) : (
              <button type="button" className="fz-btn mt-1 min-h-[48px] w-full justify-center" onClick={() => setOchiq(x.qatorId)}><FlaskConical size={16} aria-hidden="true" />{t('Laboratoriyaga sinov so‘rovi yuborish')}</button>
            )}
          </li>
        ))}
      </ul>
    </section>
    </>
  );
}
