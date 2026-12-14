import { kalitBormi, type Sess } from './auth';

/** /api/men ichidagi `sessiya` bo`lagi: /api/sessiya javobi bilan BIR XIL maydonlar (sessiya.ts qo`riqchi testi uchun o`z manbasida qoladi — o`zgartirsangiz ikkalasini yangilang). */
export function sessiyaJavob(sess: Sess, secret: string) {
  /* gas.ts dagi bilan BIR XIL ro'yxat bo'lishi shart — aks holda UI bir narsa
   * ko'rsatib, server boshqacha qaror qiladi. */
  const yozaOladi = sess.permissionsByCompany?Object.values(sess.permissionsByCompany).some(ps=>ps.some(p=>/\.write$|f2\.(import|prepare|approve|cancel|correct)$/.test(p))):sess.rol !== 'rahbar'; // Affordance only; tenant command uses fresh DB authority.

  return {
    ok: true,
    rol: sess.rol,
    platform_role: sess.rol === 'superadmin' ? 'superadmin' : 'none',
    email: sess.email || '',
    yozaOladi,
    tugaydi: sess.exp,
    /* ⚠️ Ochiq xavf ko'rsatkichi. `true` bo'lsa sessiyalar repozitoriyda
       yozilgan zaxira kalit bilan imzolanyapti — uni bilgan har kim
       admin bo'lib kira oladi. Bu ataylab qoldirilgan vaqtinchalik
       holat; ko'zdan yo'qolmasligi uchun shu yerda ochiq turadi. */
    zaxira_kalit: !kalitBormi(secret),
    /* ⚡ 2026-08-27: "Auth Session -> User -> Tenant" poydevori — sess
     * endi (yangi kirishlardan keyin) foydalanuvchi a'zo bo'lgan
     * kompaniyalarni biladi. Eski sessiyalarda bu `undefined` (frontend
     * buni "hammasi ko'rinadi, hali eski sessiya" deb talqin qilishi
     * mumkin — UI o'zgarishi hozircha qilinmadi, faqat ma'lumot
     * uzatiladi). */
    foydalanuvchi_id: sess.foydalanuvchi_id,
    kompaniyalar: sess.kompaniyalar,
  };
}
