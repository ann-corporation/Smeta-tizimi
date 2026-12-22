/** Xavfsizlik → Sessiyalar: boshqa brauzerlarda kirilgan joylar (Telegram «Qurilmalar» kabi). Server yangilanmagan bo'lsa — hech narsa chizilmaydi. */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Globe, X } from 'lucide-react';
import { toast } from '../../umumiy/ui/Toast';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { t } from '../../i18n/til';
import { VEB_SESSIYALAR_KALIT, vebSessiyaYop, vebSessiyalarOl, type VebSessiya } from '../../api/veb-sessiyalar';
import { Nota } from './AkkauntUi';

export function useVebSessiyalar() {
  return useQuery({ queryKey: VEB_SESSIYALAR_KALIT, queryFn: vebSessiyalarOl, staleTime: 30_000, retry: false });
}

const vaqt = (ms: number | null) => (ms === null ? '—' : new Date(ms).toLocaleString());
export const qurilmaSarlavha = (s: Pick<VebSessiya, 'brauzer' | 'os'>) => [s.brauzer, s.os].filter(Boolean).join(' · ') || t('Noma‘lum qurilma');

/** Faqat BOSHQA sessiyalar (joriysi «Shu qurilma» qatorida ko'rinadi). */
export function VebSessiyalarRoyxati({ royxat }: { royxat: VebSessiya[] }) {
  const qc = useQueryClient();
  const [band, setBand] = useState<string | null>(null);
  const [xato, setXato] = useState(false);
  const boshqa = royxat.filter((s) => !s.joriy);

  const yop = async (s: VebSessiya) => {
    const ha = await tasdiqSora({
      sarlavha: t('Sessiyani yopish'), matn: t('Bu qurilmadagi sessiya yopiladi, u qayta kirishi kerak bo‘ladi. Davom etasizmi?'),
      tasdiqMatni: t('Chiqish'), bekorMatni: t('Bekor qilish'), xavfli: true,
    });
    if (!ha) return;
    setBand(s.id); setXato(false);
    const r = await vebSessiyaYop(s.id);
    setBand(null);
    if (!r.ok) { setXato(true); return; }
    toast(t('Sessiya yopildi.'), 'ok');
    void qc.invalidateQueries({ queryKey: VEB_SESSIYALAR_KALIT });
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="text-[13px] font-semibold text-text">{t('Kirilgan boshqa qurilmalar')}</span>
      {boshqa.length === 0 && <span className="text-[12px] text-text-dim">{t('Boshqa qurilmada kirilmagan.')}</span>}
      <ul className="m-0 p-0 list-none flex flex-col gap-2">
        {boshqa.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-2 flex-wrap rounded-md border border-border px-3 py-2">
            <span className="flex items-center gap-2 min-w-0 text-[13px] text-text">
              <Globe size={16} aria-hidden="true" className="text-text-dim shrink-0" />
              <span className="flex flex-col min-w-0">
                <span className="font-semibold">{qurilmaSarlavha(s)}</span>
                <span className="text-[12px] text-text-dim">{t('Oxirgi faollik')}: {vaqt(s.oxirgi_kirish ?? s.yaratildi)}</span>
              </span>
            </span>
            <button type="button" className="fz-btn fz-btn--sm fz-btn--danger" disabled={band !== null}
              aria-label={`${t('Sessiyani yopish')}: ${qurilmaSarlavha(s)}`} onClick={() => { void yop(s); }}>
              <X aria-hidden="true" />{band === s.id ? t('Bajarilmoqda…') : t('Sessiyani yopish')}
            </button>
          </li>
        ))}
      </ul>
      {xato && <Nota tur="danger">{t('Sessiyani yopib bo‘lmadi. Qayta urinib ko‘ring.')}</Nota>}
      <Nota tur="info">{t('Yangi qurilmadan kirilsa, sizga bildirishnoma keladi.')}</Nota>
    </div>
  );
}
