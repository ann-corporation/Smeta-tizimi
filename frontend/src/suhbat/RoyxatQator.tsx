/** Suhbatlar ro'yxatidagi bitta QATOR mazmuni: avatar, nom, oxirgi xabar, vaqt, o'qilmaganlar, qadalgan/ovozsiz belgisi, qoralama. Qatorlarni guruhlash — sahifaning ishi. */
import { useState } from 'react';
import { Archive, ArchiveRestore, Bell, BellOff, Check, CheckCheck, Pin, PinOff } from 'lucide-react';
import { t } from '../i18n/til';
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { oqilganGacha, sozlamasi, type RoyxatElement, type SuhbatHolat, type SuhbatSozlama } from './holat';
import { royxatVaqti } from './yordamchi';
import { Avatar, Menyu, useUzoqBosish, type Band, type MenyuJoy } from './Umumiy';

type Props = {
  h: SuhbatHolat; e: RoyxatElement; nom: string; tanlangan: boolean; qoralama?: string; onOch(): void;
  /** undefined — server bu imkoniyatni hali bilmaydi: menyu chiqmaydi. */
  onSozla?: (q: Partial<SuhbatSozlama>) => void;
  /** Bosh ekranda qadash alohida tugma bilan (obyektlar bilan umumiy) — menyuda takrorlanmaydi. */
  qadashsiz?: boolean;
};

export function sozlamaBandlari(s: SuhbatSozlama, onSozla: (q: Partial<SuhbatSozlama>) => void, qadashsiz?: boolean): Band[] {
  return [
    ...(qadashsiz ? [] : [{ nom: s.qadalgan ? t('Qadashni olib tashlash') : t('Qadab qo‘yish'), belgi: s.qadalgan ? <PinOff size={17} /> : <Pin size={17} />, bos: () => onSozla({ qadalgan: !s.qadalgan }) }]),
    { nom: s.ovozsiz ? t('Ovozini yoqish') : t('Ovozsiz qilish'), belgi: s.ovozsiz ? <Bell size={17} /> : <BellOff size={17} />, bos: () => onSozla({ ovozsiz: !s.ovozsiz }) },
    { nom: s.arxiv ? t('Arxivdan chiqarish') : t('Arxivga olish'), belgi: s.arxiv ? <ArchiveRestore size={17} /> : <Archive size={17} />, bos: () => onSozla({ arxiv: !s.arxiv }) },
  ];
}

export function SuhbatQator({ h, e, nom, tanlangan, qoralama, onOch, onSozla, qadashsiz }: Props) {
  const s = sozlamasi(h, e.suhbat);
  const [joy, setJoy] = useState<MenyuJoy | null>(null);
  const bosish = useUzoqBosish(setJoy);
  const meniki = e.oxirgi_muallif === h.men;
  /* Bir necha ish joyi bo'lsa: boshqa ish joyiga tegishli suhbat kompaniya nomi bilan. */
  const k = useKompaniya();
  const ishJoyi = e.kompaniya_id != null && e.kompaniya_id !== k.joriy?.id ? (k.kompaniyalar?.find((x) => x.id === e.kompaniya_id)?.nom ?? null) : null;
  const kim = e.turi === 'guruh' && e.oxirgi_muallif != null && !meniki ? h.profillar[String(e.oxirgi_muallif)]?.ism?.split(' ')[0] : null;
  const matn = e.oxirgi_korinish ?? (e.oxirgi_seq > 0 ? t('Xabar o‘chirildi') : t('Hali xabar yo‘q'));
  return (
    <>
      <button type="button" onClick={onOch} {...(onSozla ? bosish : {})} data-testid={`suhbat-qator-${e.suhbat}`} aria-current={tanlangan || undefined}
        className={`flex w-full min-w-0 flex-1 select-none items-center gap-3 px-3 py-2 text-left [-webkit-touch-callout:none] ${tanlangan ? 'bg-[var(--accent-soft)]' : 'hover:bg-surface-2'}`}>
        <Avatar nom={nom} guruh={e.turi === 'guruh'} id={e.hamroh ?? e.suhbat} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="min-w-0 truncate text-[15px] font-medium text-text">{nom}</span>
            {s.ovozsiz && <BellOff size={13} className="shrink-0 text-text-dim" aria-label={t('Ovozsiz')} />}
            <span className="ml-auto flex shrink-0 items-center gap-1 pl-2 text-xs text-text-dim">
              {meniki && e.oxirgi_korinish != null && (oqilganGacha(h, e.suhbat) >= e.oxirgi_seq
                ? <CheckCheck size={14} className="text-[var(--accent-text)]" aria-label={t('O‘qildi')} /> : <Check size={14} aria-label={t('Yuborildi')} />)}
              {royxatVaqti(e.oxirgi_vaqt)}
            </span>
          </span>
          {ishJoyi && <span className="block truncate text-[12px] font-medium text-[var(--accent-text)]" data-testid="suhbat-ish-joyi">{ishJoyi}</span>}
          <span className="mt-0.5 flex items-center gap-2">
            <span className={`min-w-0 flex-1 truncate text-[13px] text-text-dim ${e.oxirgi_korinish == null && !qoralama ? 'italic' : ''}`}>
              {qoralama ? <><span className="text-danger">{t('Qoralama:')} </span>{qoralama}</>
                : <>{e.oxirgi_korinish != null && (meniki || kim) && <span className="text-text">{meniki ? t('Siz') : kim}: </span>}{matn}</>}
            </span>
            {s.qadalgan && e.oqilmagan === 0 && <Pin size={13} className="shrink-0 rotate-45 text-text-dim" aria-label={t('Qadalgan')} />}
            {e.oqilmagan > 0 && (
              <span aria-label={t('{n} ta o‘qilmagan', { n: e.oqilmagan })} className={`min-w-5 shrink-0 rounded-full px-1.5 text-center text-xs font-semibold leading-5 ${s.ovozsiz ? 'bg-[var(--surface-3)] text-text-dim' : 'bg-accent text-[var(--on-accent)]'}`}>{e.oqilmagan > 999 ? '999+' : e.oqilmagan}</span>
            )}
          </span>
        </span>
      </button>
      {joy && onSozla && <Menyu joy={joy} onYop={() => setJoy(null)} bandlar={sozlamaBandlari(s, onSozla, qadashsiz)} />}
    </>
  );
}
