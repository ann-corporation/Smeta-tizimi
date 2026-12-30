/** So'rov holati - oddiy so'z bilan (so'ragan odam uchun; t() kaliti). */
export const SOROV_HOLATI: Readonly<Record<string, string>> = {
  draft: 'Qoralama', submitted: 'Tasdiq kutilmoqda', approved: 'Tasdiqlandi, sotib olinadi', procurement: 'Sotib olinmoqda',
  ordered: 'Sotib olindi, kelishi kutilmoqda', partially_delivered: 'Qisman keldi', delivered: 'Keldi', closed: 'Yopildi', cancelled: 'Rad etildi',
};
