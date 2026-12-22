/**
 * Bildirishnoma sozlamasi (Sozlamalar → Men → Bildirishnomalar ichida): tur guruhi x kanal almashtirgichlari va tinch soat.
 * Ilova ichidagi xabar har doim yoziladi (o'chirib bo'lmaydi). Server hali yangilanmagan bo'lsa — karta ko'rsatilmaydi (ekran bugungidek).
 */
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { t } from '../../i18n/til';
import { bildirishSozlamaOl, bildirishSozlamaYoz, type SozlamaJavob } from '../../api/t2-bildirish-sozlama';
import { GURUHLAR, KANALLAR, TINCH_STANDART, vaqtYaroqli, type Kanal, type Sozlama } from '../../lib/bildirishnoma-sozlama';
import { INPUT_SINF, INPUT_STIL, Karta, Nota, Skelet, XatoQayta } from './AkkauntUi';

const KANAL_NOMI: Record<Kanal, string> = { push: 'Push', telegram: 'Telegram' };
const KALIT = ['bildirish-sozlama'] as const;

export function BildirishnomaSozlamaKarta() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KALIT, queryFn: bildirishSozlamaOl, staleTime: 60_000, retry: false });
  const javob: SozlamaJavob | undefined = q.data;
  const [vaqt, setVaqt] = useState({ boshi: TINCH_STANDART.boshi, oxiri: TINCH_STANDART.oxiri });
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState<string | null>(null);
  const joriy = javob?.ok ? javob.sozlama : null;
  const tinch = joriy?.tinch ?? null;
  useEffect(() => { if (tinch) setVaqt({ boshi: tinch.boshi, oxiri: tinch.oxiri }); }, [tinch?.boshi, tinch?.oxiri]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.isLoading) return <Skelet qatorlar={3} />;
  // Server yangilanmagan yoki javob yaroqsiz bo'lsa — karta umuman chiqmaydi: boshqa kartalar avvalgidek ishlaydi.
  if (javob && !javob.ok && javob.yangilanmagan) return null;
  if (q.isError || !javob || !joriy) return <XatoQayta matn={t('Bildirishnoma sozlamasini o‘qib bo‘lmadi.')} onQayta={() => { void q.refetch(); }} />;

  const saqla = async (yangi: Sozlama, ochiqVaqt = vaqt) => {
    setBand(true); setXato(null);
    const r = await bildirishSozlamaYoz(yangi, ochiqVaqt);
    setBand(false);
    if (!r.ok) { setXato(t('Saqlab bo‘lmadi. Qayta urinib ko‘ring.')); return; }
    qc.setQueryData(KALIT, r);
  };
  const yoqiq = (g: string, k: Kanal) => joriy.guruhlar[g]?.[k] !== false;
  const kanalAlmashtir = (g: string, k: Kanal) => {
    const guruhlar = { ...joriy.guruhlar, [g]: { ...joriy.guruhlar[g] } };
    if (yoqiq(g, k)) guruhlar[g][k] = false; else delete guruhlar[g][k];
    if (!Object.keys(guruhlar[g]).length) delete guruhlar[g];
    void saqla({ ...joriy, guruhlar });
  };
  const tinchAlmashtir = () => void saqla({ ...joriy, tinch: tinch ? null : { yoqilgan: true, boshi: vaqt.boshi, oxiri: vaqt.oxiri } });
  const vaqtOzgardi = (maydon: 'boshi' | 'oxiri', qiymat: string) => {
    const yangi = { ...vaqt, [maydon]: qiymat };
    setVaqt(yangi);
    if (tinch && vaqtYaroqli(yangi.boshi) && vaqtYaroqli(yangi.oxiri) && yangi.boshi !== yangi.oxiri) void saqla({ ...joriy, tinch: { yoqilgan: true, ...yangi } }, yangi);
  };
  const tinchMatni = t('Tinch soat {boshi}–{oxiri}', { boshi: vaqt.boshi, oxiri: vaqt.oxiri });

  return (
    <>
      <Karta sarlavha="Tinch soat" tavsif="Shu vaqtda push va Telegram yuborilmaydi — tugagach bitta xabar bo‘lib keladi. Ilova ichida hammasi yoziladi.">
        <label className="flex cursor-pointer items-center justify-between gap-3 text-[13px] text-text">
          <span>{tinchMatni}</span>
          <input type="checkbox" role="switch" data-testid="tinch-soat" checked={!!tinch} disabled={band} onChange={tinchAlmashtir} />
        </label>
        {tinch && (
          <div className="flex flex-wrap gap-3">
            <label className="flex flex-col gap-1 text-[12px] text-text-dim">{t('Boshlanishi')}
              <input type="time" className={INPUT_SINF} style={INPUT_STIL} value={vaqt.boshi} disabled={band} onChange={(e) => vaqtOzgardi('boshi', e.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-[12px] text-text-dim">{t('Tugashi')}
              <input type="time" className={INPUT_SINF} style={INPUT_STIL} value={vaqt.oxiri} disabled={band} onChange={(e) => vaqtOzgardi('oxiri', e.target.value)} />
            </label>
          </div>
        )}
        <p className="text-[12px] text-text-mute m-0">{t('Vaqt Toshkent bo‘yicha. Kirish kodi, parol va yangi qurilma xabarlari tinch soatda ham darhol keladi.')}</p>
      </Karta>
      <Karta sarlavha="Qaysi xabar qayerga keladi" tavsif="Ilova ichida hamma xabar doim bor. Push va Telegramni tur bo‘yicha o‘chirishingiz mumkin.">
        <div className="flex flex-col">
          {Object.entries(GURUHLAR).map(([g, info]) => (
            <div key={g} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-[var(--border)] last:border-0 py-2">
              <span className="text-[13px] text-text min-w-0 flex-1" style={{ minWidth: 'min(100%, 160px)' }}>{t(info.nom)}</span>
              <span className="flex gap-4">
                {KANALLAR.map((k) => (
                  <label key={k} className="flex cursor-pointer items-center gap-2 text-[12px] text-text-dim">
                    <input type="checkbox" role="switch" data-testid={`kanal-${g}-${k}`} checked={yoqiq(g, k)} disabled={band} onChange={() => kanalAlmashtir(g, k)} />
                    {KANAL_NOMI[k]}
                  </label>
                ))}
              </span>
            </div>
          ))}
        </div>
        {xato && <Nota tur="danger">{xato}</Nota>}
      </Karta>
    </>
  );
}
