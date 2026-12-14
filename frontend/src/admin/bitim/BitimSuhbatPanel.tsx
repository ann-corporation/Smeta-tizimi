/**
 * BitimSuhbatPanel.tsx — ochilgan bitimning SUHBATI (F7, E10): kartalar lentasi (KartaLenta) + ikkinchi tomonni chaqirish (taklif havolasi /
 * Telegram havolasi; yaratish superadmin eshigi orqasida) + kirgan mehmonlar. Ko'rinish/ruxsat serverda; summa yo'q.
 */
import { useCallback, useEffect, useState } from 'react';
import { bitimYoz, suhbatOl, yangiOperatsiya } from '../../api/t2-bitim';
import { ROL_NOMI, type BitimTomon, type Suhbat } from '../../lib/bitim/bitim';
import { t } from '../../i18n/til';
import { KartaLenta, type KartaYozuv } from './KartaLenta';

type Havola = { havola: string; telegram_havola: string };

export function BitimSuhbatPanel({ kompaniyaId, bitimId, tomonlar, superadmin }: { kompaniyaId: number; bitimId: number; tomonlar: BitimTomon[]; superadmin: boolean }) {
  const [s, setS] = useState<Suhbat | null>(null);
  const [xato, setXato] = useState('');
  const [havola, setHavola] = useState<Havola | null>(null);
  const kutayotgan = tomonlar.find((x) => x.holat === 'kutilmoqda');

  const yukla = useCallback(async () => {
    const r = await suhbatOl(kompaniyaId, bitimId);
    if (r.ok) { setS(r.natija); setXato(''); } else setXato(r.error);
  }, [kompaniyaId, bitimId]);
  useEffect(() => { setS(null); setHavola(null); void yukla(); }, [yukla]);

  const onAmal = async (kartaId: number, amal: 'imzola' | 'korildi'): Promise<string | null> => {
    const r = await bitimYoz({ amal: 'karta_amal', kompaniya_id: kompaniyaId, bitim_id: bitimId, karta_id: kartaId, amal_turi: amal });
    if (!r.ok) return r.error;
    await yukla(); return null;
  };
  const onYoz = async (k: KartaYozuv): Promise<string | null> => {
    const r = await bitimYoz({ amal: 'karta', kompaniya_id: kompaniyaId, bitim_id: bitimId, operation_id: yangiOperatsiya(), qadam: k.qadam, turi: k.turi,
      sarlavha: k.sarlavha, matn: k.matn, kutilgan_rol: k.kutilgan_rol ?? null, ota_karta_id: k.ota_karta_id ?? null });
    if (!r.ok) return r.error;
    await yukla(); return null;
  };
  const taklifYarat = async (usul: 'havola' | 'telegram') => {
    const r = await bitimYoz<Havola>({ amal: 'taklif', kompaniya_id: kompaniyaId, bitim_id: bitimId, kirish_usuli: usul, soat: 168, operation_id: yangiOperatsiya() });
    if (!r.ok) { setXato(r.error); return; }
    setHavola({ havola: r.natija.havola, telegram_havola: r.natija.telegram_havola }); await yukla();
  };
  const taklifBekor = async () => {
    const r = await bitimYoz({ amal: 'taklif_bekor', kompaniya_id: kompaniyaId, bitim_id: bitimId });
    if (!r.ok) { setXato(r.error); return; }
    setHavola(null); await yukla();
  };

  const mehmonChiqar = async (mehmonId: number) => {
    const r = await bitimYoz({ amal: 'mehmon_chiqar', kompaniya_id: kompaniyaId, bitim_id: bitimId, mehmon_id: mehmonId });
    if (!r.ok) { setXato(r.error); return; }
    await yukla();
  };

  const faolTaklif = s?.takliflar.some((x) => x.faol) ?? false;
  return (
    <section data-testid="bitim-suhbat-panel" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
      <strong>{t('Bitim suhbati')}</strong>
      {xato && <div role="alert">{xato}</div>}
      {kutayotgan && superadmin && (
        <div data-testid="bitim-taklif" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <div>{t('{rol} hali tizimda yo‘q: {nom}', { rol: t(ROL_NOMI[kutayotgan.rol]), nom: kutayotgan.nom ?? '—' })}</div>
          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            <button type="button" className="fz-btn fz-btn--primary" onClick={() => void taklifYarat('havola')}>{t('Taklif havolasi yaratish')}</button>
            <button type="button" className="fz-btn" onClick={() => void taklifYarat('telegram')}>{t('Telegram havolasi')}</button>
            {faolTaklif && <button type="button" className="fz-btn" onClick={() => void taklifBekor()}>{t('Takliflarni bekor qilish')}</button>}
          </div>
          {havola && (
            <div data-testid="bitim-taklif-havola">
              <input readOnly aria-label={t('Havola')} value={havola.havola} onFocus={(e) => e.currentTarget.select()} style={{ width: '100%' }} />
              <input readOnly aria-label={t('Telegram havolasi')} value={havola.telegram_havola} onFocus={(e) => e.currentTarget.select()} style={{ width: '100%' }} />
              <small>{t('Havola 7 kun amal qiladi. Uni faqat shu tomonga yuboring.')}</small>
            </div>
          )}
        </div>
      )}
      {s && s.mehmonlar.some((m) => m.holat === 'faol') && (
        <div data-testid="bitim-mehmonlar" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <small>{t('Kirganlar')}</small>
          {s.mehmonlar.filter((m) => m.holat === 'faol').map((m) => (
            <div key={m.id} style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
              <span>{m.ism}</span>
              {superadmin && <button type="button" className="fz-btn" onClick={() => void mehmonChiqar(m.id)}>{t('Chiqarish')}</button>}
            </div>
          ))}
        </div>
      )}
      {s && <KartaLenta kartalar={s.kartalar} rol={s.mening_rolim} onAmal={onAmal} onYoz={onYoz} />}
      {!s && !xato && <div>{t('Yuklanmoqda…')}</div>}
    </section>
  );
}
