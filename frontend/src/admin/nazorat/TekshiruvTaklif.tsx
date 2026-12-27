/**
 * Tekshiruv formasi uchun bazadagi ma'lumotdan takliflar: shu kun/kechagi fakt (ish → checklist turi), oldingi joylar,
 * qayta tekshiriladigan predpisaniya, va saqlashdan oldin takror tekshiruv ogohlantirishi. Hech narsa o'zi saqlanmaydi.
 * Fakt ko'rinmasa (boshqa kompaniya obyekti/ruxsat) — bo'lim chiqmaydi.
 */
import { useEffect, useRef, useState } from 'react';
import { faktOl } from '../../api/t2-ish-jurnali';
import { tekshiruvlarOl, type TekshiruvQisqa } from '../../api/t2-nazorat';
import { murojaatTafsilotOl, type ZakazchikObyekt } from '../../api/t2-tomon';
import { shablonTaklif } from '../../lib/nazorat/taklif';
import { kunQosh } from '../../lib/quruvchi/umumiy';
import { t } from '../../i18n/til';

type Ish = { qatorId: number; nom: string; sana: string };

export function TekshiruvTaklif({ kompaniyaId, obyekt, obyektlar, sana, ishTuri, joy, yangi, qaytaId, onJoy, onIsh, onQayta }: {
  kompaniyaId: number; obyekt: ZakazchikObyekt | null; obyektlar: readonly ZakazchikObyekt[]; sana: string; ishTuri: string; joy: string; yangi: boolean; qaytaId: number | null;
  onJoy: (joy: string) => void; onIsh: (nom: string, shablon: string | null) => void; onQayta: (q: { tanlov: string; joy: string | null; nom: string }) => void;
}) {
  const [ishlar, setIshlar] = useState<Ish[]>([]);
  const [oldin, setOldin] = useState<TekshiruvQisqa[]>([]);
  const obyektId = obyekt?.obyekt_id ?? null;

  useEffect(() => {
    setIshlar([]); setOldin([]);
    if (obyektId == null || !/^\d{4}-\d{2}-\d{2}$/.test(sana)) return;
    let tirik = true;
    void faktOl(obyektId, kunQosh(sana, -1), sana).then((r) => {
      if (!tirik || !r.ok) return;
      const m = new Map<number, Ish>();
      for (const x of r.qatorlar) if (x.hajm > 0) m.set(x.qatorId, { qatorId: x.qatorId, nom: x.nom, sana: x.sana });
      setIshlar([...m.values()].slice(0, 6));
    }).catch(() => undefined);
    void tekshiruvlarOl(kompaniyaId, { obyektId, limit: 50 }).then((r) => { if (tirik && r.ok && Array.isArray(r.natija)) setOldin(r.natija); }).catch(() => undefined);
    return () => { tirik = false; };
  }, [kompaniyaId, obyektId, sana]);

  const qaytaQoyildi = useRef(false);
  useEffect(() => {
    if (!qaytaId || qaytaQoyildi.current || !obyektlar.length) return;
    let tirik = true;
    void murojaatTafsilotOl(kompaniyaId, qaytaId).then((r) => {
      const m = r.ok ? r.natija?.murojaat : null;
      if (!tirik || !m) return;
      const o = obyektlar.find((x) => x.aloqa_id === m.aloqa_id && x.obyekt_nom === m.obyekt_nom);
      if (!o) return;
      qaytaQoyildi.current = true;
      onQayta({ tanlov: `${o.aloqa_id}:${o.obyekt_id}`, joy: m.joy, nom: `${t('Qayta tekshiruv')}: ${m.sarlavha}` });
    }).catch(() => undefined);
    return () => { tirik = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kompaniyaId, qaytaId, obyektlar]);

  const joylar = [...new Set(oldin.map((x) => (x.joy ?? '').trim()).filter(Boolean))].filter((x) => x !== joy.trim()).slice(0, 4);
  const takror = yangi && oldin.some((x) => x.holat === 'yakunlandi' && x.sana.slice(0, 10) === sana && x.ish_turi === ishTuri && (x.joy ?? '').trim() === joy.trim());
  if (!ishlar.length && !joylar.length && !takror) return null;
  return (
    <div className="fz-card space-y-2 p-3 text-[13px]" data-testid="tekshiruv-taklif">
      {takror && <p role="alert" className="fz-note fz-note--warn m-0">{t('Shu kun shu ish turi va joy bo‘yicha tekshiruv allaqachon yakunlangan. Takror yozmayotganingizni tekshiring.')}</p>}
      {ishlar.length > 0 && (
        <div className="space-y-1">
          <p className="m-0 text-text-dim">{t('Faktdan: shu kunlarda bajarilgan ishlar — bosing, ro‘yxat o‘zi mos turga o‘tadi')}</p>
          <div className="flex flex-col gap-1">
            {ishlar.map((x) => <button key={x.qatorId} type="button" className="fz-btn min-h-[44px] justify-start !whitespace-normal text-left" onClick={() => onIsh(x.nom, shablonTaklif(x.nom))}>{x.nom}</button>)}
          </div>
        </div>
      )}
      {joylar.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-text-dim">{t('Oldingi joylar')}:</span>
          {joylar.map((j) => <button key={j} type="button" className="fz-chip min-h-[32px] cursor-pointer" onClick={() => onJoy(j)}>{j}</button>)}
        </div>
      )}
    </div>
  );
}
