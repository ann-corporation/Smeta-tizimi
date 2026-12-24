/**
 * ParticipantsPage.tsx — canonical /admin/participants.
 * Wires Codex's ParticipantNetworkPage to the REAL ENT participant backend
 * (t2_loyiha_qatnashchilar_royxat via sbLoyihaQatnashchilarOl). No demo data.
 * EGALIK: Claude (integration lane).
 */
import { useEffect, useState } from 'react';
import { ParticipantNetworkPage } from '../participants/ParticipantNetworkPage';
import type { ProjectParticipant } from '../../components/participants';
import { usePTOWorkspace } from '../../umumiy/kontekst/PTOWorkspaceContext';
import { toast } from '../../umumiy/ui/Toast';
import { taklifYubor } from '../../api/t2-tomon';
import type { InviteParticipantInput } from '../../components/participants';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { t } from '../../i18n/til';
import { useTomonBoshqaradi } from '../../umumiy/kontekst/useTomonBoshqaradi';
import { sbT2LoyihalarOl, sbLoyihaQatnashchilarOl, type Loyiha, type LoyihaRol } from '../../api/t2-loyiha';

const ROL_MAP: Record<string, ProjectParticipant['role']> = {
  zakazchik: 'zakazchik', buyurtmachi: 'zakazchik',
  bosh_pudratchi: 'bosh_pudratchi', subpudratchi: 'subpudratchi',
  loyihachi: 'loyihachi', taminotchi: 'taminotchi',
};

/** Loyiha ishtirokchi roli: aloqa (handshake) rollari uchligi — mening rolim, qarshi tomon roli, aloqa turi. */
const TAKLIF_ROL: Record<string, [string, string, string]> = {
  zakazchik: ['pudratchi', 'zakazchik', 'shartnoma'], bosh_pudratchi: ['subpudratchi', 'pudratchi', 'shartnoma'],
  subpudratchi: ['pudratchi', 'subpudratchi', 'shartnoma'], loyihachi: ['zakazchik', 'loyihachi', 'loyiha'], taminotchi: ['pudratchi', 'taminotchi', 'ta‘minot'],
};

export default function ParticipantsPage() {
  const { joriy } = useKompaniya();
  const ws = usePTOWorkspace();
  const boshqaradi = useTomonBoshqaradi();
  const skopLoyiha = ws.scope.projectId;
  const [loyihalarYuk, setLoyihalarYuk] = useState(false);
  const [kod, setKod] = useState<string | null>(null);
  const [loyihalar, setLoyihalar] = useState<Loyiha[]>([]);
  const [loyihaId, setLoyihaId] = useState<number | null>(null);
  const [participants, setParticipants] = useState<ProjectParticipant[]>([]);
  const [loyihaNom, setLoyihaNom] = useState('');
  const [yuklanmoqda, setYuklanmoqda] = useState(false);
  const [xato, setXato] = useState<string | null>(null);

  /* Kontekst: tanlangan loyiha (URL ?loyiha= / PTO scope) ustun; yo'q bo'lsa — birinchisi. Ro'yxat sekin/xato bo'lsa ham tanlangan loyiha yo'qolmaydi. */
  useEffect(() => {
    if (!joriy?.id) return;
    let faol = true;
    setLoyihalarYuk(true); setLoyihalar([]);
    sbT2LoyihalarOl(joriy.id).then((r) => {
      if (!faol) return;
      const rows = (r.ok ? (r.qatorlar as Loyiha[]) : []) || [];
      setLoyihalar(rows);
      setLoyihaId(skopLoyiha ?? rows[0]?.id ?? null);
    }).catch(() => { /* jim: ro'yxat bo'sh qoladi, tanlangan loyiha ishlayveradi */ }).finally(() => { if (faol) setLoyihalarYuk(false); });
    return () => { faol = false; };
  }, [joriy?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (skopLoyiha != null) setLoyihaId(skopLoyiha); }, [skopLoyiha]);

  const taklif = async (v: InviteParticipantInput) => {
    if (!joriy?.id) return;
    const [men, qarshi, tur] = TAKLIF_ROL[v.role] ?? TAKLIF_ROL.subpudratchi;
    const inn = /^\d{9}$/.test(v.emailOrIdentifier.trim()) ? v.emailOrIdentifier.trim() : undefined;
    const r = await taklifYubor(joriy.id, { qabulInn: inn, qabulNom: inn ? undefined : v.company, taklifRol: men, qabulRol: qarshi, turi: tur,
      izoh: [v.project && `Loyiha: ${v.project}`, v.message].filter(Boolean).join(' — ') });
    if (!r.ok) { toast(r.error, 'danger'); return; }
    if (r.natija.kod) setKod(r.natija.kod); else toast(t('Taklif yuborildi — javob kutilmoqda'), 'ok');
  };

  useEffect(() => {
    if (loyihaId == null) { setParticipants([]); return; }
    setYuklanmoqda(true); setXato(null);
    sbLoyihaQatnashchilarOl(loyihaId).then((r) => {
      setYuklanmoqda(false);
      if (!r.ok) { setXato(r.error || t('Ishtirokchilar o‘qilmadi')); return; }
      const row = (r.qatorlar as any[])?.[0];
      setLoyihaNom(row?.loyiha_nom || '');
      const list: ProjectParticipant[] = (row?.qatnashchilar || []).map((q: any) => ({
        id: String(q.id),
        company: q.kompaniya_nom || q.kontragent_nom || ('Taraf #' + q.id),
        role: ROL_MAP[(q.rol as LoyihaRol) || ''] || 'subpudratchi',
        status: 'active',
        joinedAt: null,
        contact: null,
        contractRelation: q.izoh || null,
      }));
      setParticipants(list);
    });
  }, [loyihaId]);

  if (!joriy?.id) return <KompaniyaKerak nima="Loyiha ishtirokchilari" />;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 px-6 pt-5">
        <label className="flex items-center gap-2 text-[12px] font-medium text-text-dim">{t('Loyiha')}
          <select value={loyihaId ?? ''} onChange={(e) => setLoyihaId(Number(e.target.value))} className="input min-w-[220px] px-2.5 py-1.5 text-[13px]">
            {loyihalar.length === 0 && loyihaId == null && <option value="">{loyihalarYuk ? t('Yuklanmoqda…') : t('— loyiha yo‘q —')}</option>}
            {loyihaId != null && !loyihalar.some((l) => l.id === loyihaId) && <option value={loyihaId}>{loyihaNom || `#${loyihaId}`}</option>}
            {loyihalar.map((l) => <option key={l.id} value={l.id}>{l.nom}</option>)}
          </select>
        </label>
        <span className="fz-chip">{t('{n} ta ishtirokchi', { n: participants.length })}</span>
      </div>
      <ParticipantNetworkPage
        demo={false}
        projectName={loyihaNom || loyihalar.find((l) => l.id === loyihaId)?.nom || '—'}
        ownerCompany={joriy.nom}
        participants={participants}
        invitations={[]}
        readOnly={!boshqaradi}
        onInvite={(v) => void taklif(v)}
        loading={yuklanmoqda}
        error={xato}
      />
      {kod && <div role="alert" className="mx-6 mb-3 rounded border border-accent/50 bg-accent/5 p-3 text-sm"><div className="text-xs text-text-dim">{t('Taklif kodi — FAQAT HOZIR ko‘rinadi. Uni qarshi tomonga xavfsiz kanal orqali yuboring (7 kun amal qiladi, bir marta ishlatiladi).')}</div><code className="mt-1 inline-block rounded bg-surface-2 px-2 py-1 text-base tracking-widest">{kod}</code></div>}
      {boshqaradi && <p className="px-6 pb-6 text-[11.5px] text-text-mute">
        {t('Ishtirokchini taklif qilish: kompaniya STIR/nomini kiriting — taklif aloqa sifatida yuboriladi, qabul qilingach loyihaga biriktirasiz.')}
      </p>}
    </div>
  );
}
