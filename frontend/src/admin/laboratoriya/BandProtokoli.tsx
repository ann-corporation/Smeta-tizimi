/**
 * Navbatdagi sinovning protokoli («Bugun» va «Sinov navbati» uchun bitta): so'rov bo'yicha olingan namuna — o'sha so'rovning protokoli,
 * qolgani — yangi protokol. Quyish sanasi, klass, kub soni va konstruksiya namunadan tayyor keladi.
 */
import { namunaAmal, type LabNamuna } from '../../api/t2-lab-namuna';
import { kutayotganSorov, type NavbatBandi } from '../../lib/laboratoriya/sinov-navbat';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import { LabProtokolYuklash } from './LabProtokolYuklash';
import { ProtokolForma } from './ProtokolForma';

export type Band = NavbatBandi<LabNamuna>;

export function BandProtokoli({ kompaniyaId, labNom, uid, band, onYopish, onTayyor }: { kompaniyaId: number; labNom?: string | null; uid?: number | null; band: Band; onYopish: () => void; onTayyor: () => void }) {
  const n = band.namuna;
  const sorov = kutayotganSorov(n, band.kun);
  return (
    <section className="tz-forma fz-card space-y-2 p-3">
      <b className="text-sm">{n.konstruksiya} · {band.kun} {t('kun')}</b>
      {sorov != null ? <>
        <ProtokolForma kompaniyaId={kompaniyaId} uid={uid} id={sorov} namuna={{ quymaSana: n.quyish_sana.slice(0, 10), klass: n.klass, kubSoni: n.kub_soni }} onTayyor={onTayyor} />
        <button type="button" className="fz-btn min-h-[44px]" onClick={onYopish}>{t('Yopish')}</button>
      </> : (
        <LabProtokolYuklash kompaniyaId={kompaniyaId} uid={uid} labNom={labNom} onYopish={onYopish}
          oldindan={{ kubSoni: n.kub_soni, aloqaId: n.aloqa_id, obyektId: n.obyekt_id, namuna: n.konstruksiya, quymaSana: n.quyish_sana.slice(0, 10), klass: n.klass, namunaId: n.id, kun: band.kun }}
          onTayyor={(y) => {
            if (!y) { onTayyor(); return; }
            void namunaAmal(kompaniyaId, n.id, 'bog', { kun: band.kun, murojaatId: y.id }).then((r) => { if (!r.ok) toast(r.error, 'danger'); onTayyor(); });
          }} />)}
    </section>
  );
}
