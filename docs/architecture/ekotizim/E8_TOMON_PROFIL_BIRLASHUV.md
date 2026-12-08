# E8 — Ikki profil modeli qanday birlashadi (Tomonlar katalogi)

Holat: qabul qilingan v1 · 2026-12-08 · migratsiya `20270212001200_t2_tomon_katalog_v1`

**Qaror:** yangi profil jadvali YO'Q, ma'lumot nusxalanmaydi. Bitta o'qish modeli — `t2_tomon_ochiq_profil_v` (view) — mavjud jadvallarni «ochiq tomon» sifatida birlashtiradi. Katalog (`t2_katalog_qidir_v1`) va profil (`t2_tomon_profil_ol_v1`) faqat shu viewdan o'qiydi.

| Tomon | Manba | Ko'rinish sharti (rozilik) | Faoliyat/yo'nalish |
|---|---|---|---|
| Tashkilot | `t2_kompaniya` (`turi='tashkilot'`) | `ochiq_profil = true` (kompaniya direktori; default yopiq) | `t2_kompaniya_faoliyat` (faol) — muharrir: Kompaniya → Profil → Faoliyat |
| Shaxs / mutaxassis | shaxsiy ish joyi `t2_kompaniya` (`turi='shaxsiy'`, `shaxsiy_egasi_id`) + `t2_mutaxassis_profil` | `t2_mutaxassis_profil.ochiq = true` (egasi o'zi; default yopiq) | `t2_shaxs_yonalish` (faol, ochiq) + mutaxassis `kasb` (agar `t2_yonalish` kaliti bo'lsa; `bugalter` → `buxgalter`) |
| Bozor shaxsi | `t2_bz_profil` | — | **Katalogga kirmaydi**: telefon/tur bozor bitimi uchun, yopiq. Kelajakda bozor profili ochiq qilinsa, faqat `nom/tavsif/hudud` shu viewga qo'shiladi (telefon hech qachon). |

- `ochiq_profil` — endi «katalogda ko'rinsin» yagona roziligi (avval faqat «xizmat takliflarini qabul qilaman»); mavjud tugma o'zgarmadi.
- Maxfiylik: telefon, email, INN, rekvizit, narx view'da yo'q. Blok qilingan shaxs (Suhbat) ko'rinmaydi; o'z ish joylari ro'yxatda chiqmaydi.
- **Ulanish** — mavjud `t2_tomon_aloqa` handshake, `turi='kontakt'` (E7 §2): INN shart emas, lekin qabul qiluvchi OCHIQ profilda bo'lishi shart; kuniga 50, rad etilganga 30 kun. Grant bermaydi. Javob — mavjud `t2_tomon_javob_v1`.
- **Yozish** — Suhbat DM. Kontaktlar jadvali Suhbatniki (`t2_suhbat_kontakt`, #943): odam↔odam adres kitobi o'sha yerda qoladi; bu yerda yangi kontakt modeli yo'q. `yozish_id` = shaxsiy ish joyi egasi yoki tashkilotning birinchi faol rahbari.
- Ikki taklif oqimi (`kompaniya_taklif` — odamni a'zo qilish; tomon taklifi — kompaniyalararo aloqa) turli maqsadli va birlashtirilmaydi; katalog faqat ikkinchisiga ulanadi.
- Shlyuz: mavjud `/api/tomon` (yangi API yo'q): o'qish `katalog`, `tomon_profil`, `hamkorlar`, `faoliyat`; yozish `hamkor`, `faoliyat_saqla`.
