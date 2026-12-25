/**
 * Avval faqat eski qobiqda bo'lgan imkoniyatlar (egasi 25.12: eski ko'rinish olib tashlandi, hech narsa yo'qolmasin).
 * Komponentlar AYNAN o'shalar; ular `/admin/...` yo'llarini kutadi, shuning uchun `SanalYonaltirgich` ichida turadi.
 */
import { AlertTriangle, Search } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useKeyinroq } from './useKeyinroq';
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { SanalYonaltirgich } from './nativ/SanalYonaltirgich';
import { Qongiroqcha } from '../components/hujjat-aylanish/Qongiroqcha';
import { NimaYangiBelgi } from '../components/qollanma/NimaYangiBelgi';
import { QollanmaBoshqaruv } from '../components/qollanma/QollanmaKarta';
import { KursYordam } from '../components/kurs/KursYordam';
import { KursYurish } from '../components/kurs/KursYurish';
import { SinovBelgisi } from '../components/sinov/SinovBelgisi';
import { HotkeyYordam } from '../lib/hotkeys/HotkeyYordam';
import { ModullarimBirinchi } from '../components/modullarim/ModullarimBirinchi';
import { AsosiyOqimYol } from '../components/modullarim/AsosiyOqimYol';
import { IsmQadam } from '../components/akkaunt/IsmQadam';
import { PredpisaniyaOgohlantirish } from '../admin/nazorat/PredpisaniyaOgohlantirish';
import { t } from '../i18n/til';

/* AdminShell bilan bir xil qoida: shu rollarda hech qanday yozish huquqi yo'q. */
const YOZA_OLMAYDIGAN_ROLLAR = new Set(['rahbar', 'buyurtmachi', 'pudratchi', 'kuzatuvchi']);

/** Yuqori paneldagi tugmalar: qidiruv (telefonda), yangiliklar, darslar, «?», sinov belgisi, qo'ng'iroqcha. */
export function UstPanelImkoniyatlari({ foydalanuvchi, bloklangan }: { foydalanuvchi: string | null | undefined; bloklangan: boolean }) {
  /* Tashqi (haqiqiy /q) manzil: SanalYonaltirgich tashqarisida o'qiladi. */
  const tayyor = useKeyinroq(!useLocation().pathname.startsWith('/q/a/'));
  return (
    <SanalYonaltirgich>
      <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('palitra:och'))} data-kurs="qidirish" data-testid="qobiq-izlash"
        aria-label={t('Sahifa yoki obyekt izlash...')} title={t('Sahifa yoki obyekt izlash...')}
        className="inline-flex h-10 w-10 flex-none items-center justify-center rounded-[10px] hover:bg-surface-3 sm:hidden">
        <Search size={18} aria-hidden="true" />
      </button>
      <span className="hidden items-center gap-0.5 lg:inline-flex">
        {tayyor && <NimaYangiBelgi />}<KursYordam /><QollanmaBoshqaruv foydalanuvchi={foydalanuvchi} bloklangan={bloklangan} />
      </span>
      <span className="hidden xl:contents"><SinovBelgisi /></span>
      <Qongiroqcha tayyor={tayyor} />
    </SanalYonaltirgich>
  );
}

/** Sahifa tepasidagi tasmalar (faqat ko'rish huquqi, asosiy oqim, predpisaniya) va suzuvchi oynalar. */
export function TasmaVaOynalar({ onModulOynasi }: { onModulOynasi: (ochiq: boolean) => void }) {
  const k = useKompaniya();
  const joriy = !k.globalRejim ? k.joriy : null;
  const tayyor = useKeyinroq(!useLocation().pathname.startsWith('/q/a/'));
  /* Ism allaqachon kompaniya konteksti bilan kelgan — ismi bor odam uchun profil so'ralmaydi. */
  const ismsiz = (k.foydalanuvchi?.ism ?? '').trim().length < 2;
  const faqatKorish = !!joriy && (joriy.permissions
    ? !joriy.permissions.some((p) => /\.write$|f2\.(import|prepare|approve|cancel|correct)$/.test(p))
    : YOZA_OLMAYDIGAN_ROLLAR.has(k.superadmin ? 'superadmin' : (joriy.rol ?? '')));
  return (
    <SanalYonaltirgich>
      {faqatKorish && (
        <div role="status" data-testid="faqat-korish" className="flex flex-shrink-0 items-center gap-2 border-b border-warn/30 bg-warn/15 px-4 py-2 text-sm text-text">
          <AlertTriangle size={16} className="flex-shrink-0 text-warn" aria-hidden="true" />
          <span className="flex-1">{t('«{nom}» kompaniyasida sizga hozir faqat ko‘rish huquqlari berilgan.', { nom: joriy!.nom })}</span>
        </div>
      )}
      {joriy && tayyor && <AsosiyOqimYol kompaniyaId={joriy.id} />}
      {joriy && tayyor && <PredpisaniyaOgohlantirish kompaniyaId={joriy.id} />}
      {joriy && tayyor && <ModullarimBirinchi kompaniyaId={joriy.id} onOchiqOzgar={onModulOynasi} />}
      <HotkeyYordam />
      {tayyor && ismsiz && <IsmQadam />}
      <KursYurish />
    </SanalYonaltirgich>
  );
}
