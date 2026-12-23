/**
 * Odam o'z akkauntlarini birlashtirmoqchi, lekin server rad etdi (RAD_ETILDI): har sabab odam tilida va keyin nima qilish kerak.
 * Qoidalar superadmin yo'li bilan bir xil (_t2_akkaunt_birlashtir_yadro_v1). Pul sabablari bitta qatorda, summasiz.
 */
import { MessageCircle } from 'lucide-react';
import { t } from '../../i18n/til';
import { useMen } from '../../api/t2-men';
import type { BirlashtirRad } from '../../api/profil';
import { adminHavola } from '../../lib/sayt/rekvizit';
import { Nota } from './AkkauntUi';

const PUL = 'Ikkinchi akkauntingizda obuna, bonus, token yoki to‘lov bor. Ular qo‘shib yuborilmaydi. Rahbariyatga murojaat qiling.';
const NIMA_QILISH: Record<string, string> = {
  AZOLIK_IKKALASIDA: 'Ikkala akkauntingiz ham «{k}» kompaniyasida. Rahbaridan ikkinchi akkauntingizni chiqarishni so‘rang.',
  OCHIQ_REYS_IKKALASIDA: 'Ikkala akkauntingizda ham tugamagan reys bor. Avval bittasini yakunlang.',
  YUK_TAKLIF_IKKALASIDA: 'Ikkala akkauntingizdan bitta yukka taklif berilgan. Bittasini qaytarib oling.',
  TASHUVCHI_PROFIL_FARQLI: 'Haydovchi profillaringiz har xil kompaniyaga tegishli. Rahbariyatga murojaat qiling.',
  GUVOHNOMA_FARQLI: 'Haydovchilik guvohnomasi raqamlari har xil. Xato yozilgan bo‘lsa tuzating, bo‘lmasa rahbariyatga murojaat qiling.',
  BOZOR_PROFIL_FARQLI: 'Bozor profillaringiz har xil kompaniyaga tegishli. Rahbariyatga murojaat qiling.',
  BOZOR_TAKLIF_IKKALASIDA: 'Ikkala akkauntingizdan bozordagi bitta so‘rovga taklif berilgan. Bittasini qaytarib oling.',
  KADR_KARTA_IKKALASIDA: 'Bitta kompaniyada ikkita xodim kartangiz bor. Kadrlar bo‘limidan bittasini yopishni so‘rang.',
  MODDIY_JAVOBGAR: 'Ikkinchi akkauntingiz ombor uchun javobgar. Avval topshirish aktini imzolang.',
  FAYL_NOMI_BIR_XIL: 'Shaxsiy fayllaringizda bir xil nomlilari bor. Bittasining nomini o‘zgartiring.',
  OBUNA_SHAXSIY: PUL, OBUNA_LIMIT: PUL, SINOV_BONUS: PUL, REFERAL: PUL, TOLOV_OCHIQ: PUL, SHAXSIY_TOKEN: PUL,
};

export function BirlashtirTosiq({ rad }: { rad: BirlashtirRad[] }) {
  const men = useMen();
  const kompaniya = (id: number | undefined) => men.data?.azoliklar?.find((a) => a.kompaniya_id === id)?.nom ?? `№ ${id ?? ''}`;
  const qatorlar = [...new Set(rad.map((x) => t(NIMA_QILISH[x.kod] ?? 'Bu holatni o‘zingiz hal qila olmaysiz. Rahbariyatga murojaat qiling.', { k: kompaniya(x.kompaniya_id) })))];
  const yordam = adminHavola();
  return (
    <div data-testid="birlashtir-tosiq">
      <Nota tur="danger">
        <p className="m-0 font-semibold">{t('Hozir birlashtirib bo‘lmaydi. Hech narsa o‘zgarmadi.')}</p>
        <ul className="my-2 list-disc space-y-1 pl-5">{qatorlar.map((x) => <li key={x}>{x}</li>)}</ul>
        <p className="m-0">{t('Hal qilgach, qaytadan urinib ko‘ring.')}</p>
        {yordam && <a className="fz-btn fz-btn--sm mt-2 inline-flex" href={yordam} target="_blank" rel="noreferrer noopener"><MessageCircle size={14} aria-hidden="true" />{t('Rahbariyatga yozish')}</a>}
      </Nota>
    </div>
  );
}
