# EKOTIZIM: tomonlar tarmog'i haqiqatda qayerda turibdi

Sana: 23.12.2026. Asos: `origin/main` @ dd352f424 kodi, `supabase/migrations`, mavjud hujjatlar. **Prod o'qilmadi**: qaysi migratsiya qo'llangani va haqiqiy foydalanish bu yerda da'vo qilinmaydi.

Dalil darajasi: **[kod]** shu auditda koddan yoki pglite sinovidan tekshirildi; **[hujjat]** avvalgi tadqiqot hujjatidan olindi, qayta tekshirilmadi (manba yonida).

## 1. Xulosa

1. Tomonlar mexanizmi bor: aloqa, grant, taqdim, texnik nazorat, murojaat, to'lov xabari. Lekin ular **bir oqimga ulanmagan edi**. Taklif bo'sh kabinet ochardi, texnadzor bosqichida ekran yo'q edi, «mendan nima kutilyapti» navbatni bilmasdi. [kod]
2. Natija: buyurtmachi texnadzor tayinlasa, F-2 veb orqali **qabul qilinmas edi**. Server `TEXNIK_QAROR_KERAK` qaytarar, texnik qarorni yozadigan tugma esa hech qayerda yo'q edi. [kod]
3. Shu ishda bitta oqim oxirigacha tuzatildi: aniq obyektga taklif → doirali kabinet → navbat → texnik qaror → yakuniy qabul → to'lov xabari → quruvchi yo'lni ko'radi (4-bo'lim).
4. Hali ekotizim emas: ta'minot zanjiri, laboratoriya, loyihachi va tashuvchi o'z bo'limida ishlaydi, lekin hujjati quruvchida **qayta teriladi** (3-bo'lim).

## 2. Tomonlar: bugun nima bor

| Tomon | Kabineti | Nima ko'radi va qiladi | Qanday kiradi | Buzuq yoki chala |
|---|---|---|---|---|
| Quruvchi (bosh pudratchi) | Butun tizim | Smeta, fakt, AOSR, F-2, F-3, taqdim, sub-akt qabuli | O'zi ochadi | Yuborgan hujjati kimda turganini bosqichma-bosqich ko'rmasdi [kod] → **tuzatildi** |
| Buyurtmachi / direksiya | `/admin/zakazchik` | Ochilgan obyektlar, F-2/F-3/AOSR qarori, texnadzor tayinlash, to'lov xabari | Kompaniya taklifi | Taklifda doira yo'q edi [kod] → **tuzatildi**. Buxgalteri to'lov xabarini yoza olmaydi; smeta granti yo'q [hujjat: NAZORAT_TOMONI] |
| Texnadzor | Nazorat uyi, tekshiruv, predpisaniye, АОСР ko'rigi | Buyurtmachi vakolati bilan ishlaydi | Buyurtmachi tayinlaydi | Texnik qaror tugmasi vebda yo'q edi; vakil roli serverda to'liq tekshirilmasdi [kod] → **ikkalasi tuzatildi** |
| Loyihachi | `/admin/loyihachi` | Chizma, murojaat | Kompaniya taklifi | Doira shabloni yo'q edi [kod] → obyekt holati va АОСР **qo'shildi**. O'zgarish smetaga o'zi o'tmaydi |
| Yetkazib beruvchi | Bozor kabineti, tender | Narx taklifi, buyurtma | Kompaniya taklifi yoki ochiq tender | O'z ish oqimi yo'q; tender g'olibi aloqa va shartnoma yaratmaydi [kod]. «Bugun» kataklari xaridor sahifalariga olib boradi [hujjat: TAMINOT_LOGISTIKA] |
| Subpudratchi | `/admin/subpudratchi` | Ishlari, hajm → akt, holat, to'lov | Kompaniya taklifi | To'lov faqat shartnoma bog'langan bo'lsa ko'rinadi [hujjat: SUBPUDRATCHI]. 3-daraja `ZANJIR_QABUL_QAROR_KERAK` bilan to'xtaydi [kod] |
| Tashuvchi | `/admin/haydovchi`, yuk birjasi | Yuk, qadamlar, foto va imzo isboti | Haydovchi profili | Tashuvchiga to'lov va qarz yuritilmaydi [hujjat: YUK_TAKSI] |
| Laboratoriya | `/admin/laboratoriya` | Sinov so'rovi, protokol | Kompaniya taklifi | Obyekt doirasi shabloni yo'q: faqat o'ziga yuborilganini ko'radi [kod] |

Umumiy kamchiliklar [kod]:

- **Rol nomlari uch xil lug'atda** (a'zolik, aloqa, hujjat imzochisi). Taklifda rol erkin matn edi; yangi formada yopiq ro'yxat.
- **Ikki parallel tasdiq mexanizmi**: `t2_tomon_taqdim` va `t2_hujjat_zanjir`. Yangi oqim faqat birinchisidan foydalanadi, uchinchisi yaratilmadi.
- **ERI (elektron raqamli imzo) yo'q.** Bizdagi imzo — kod va QR.
- Androidda tomonlar navbati faqat texnadzor uchun.

## 3. Quruvchi nimani qayta teradi

| Kim allaqachon kiritgan | Quruvchi nima qiladi | Holat |
|---|---|---|
| Texnadzor kamchilik sababi | Buyurtmachi uni rad izohiga ko'chirardi | **Tuzatildi**: izoh tayyor turadi |
| Buyurtmachining to'lov xabari | Tasdiqlanganda `t2_tolov` ga o'zi yoziladi, lekin xabar ro'yxatda ko'rinmasdi | **Tuzatildi** |
| Tender g'olibining narxi va rekviziti | Aloqa va shartnoma qo'lda ochiladi | Yetishmaydi |
| Yetkazib beruvchi hisob-fakturasi | Kirim narxi qayta kiritiladi yoki bo'sh qoladi [hujjat: TAMINOT_NAZORAT] | Yetishmaydi |
| Laboratoriya protokoli | АОСР ga qo'lda bog'lanadi | Qisman |
| Loyihachi o'zgarishi | Smeta o'zgarishi alohida kiritiladi | Yetishmaydi |

## 4. Matritsa: tomon × hujjat × amal

Belgilar: **✓** bor, **◐** qisman, **✗** yo'q, **—** bu tomonga tegishli emas. **✓\*** shu ishda qo'shildi yoki tuzatildi (migratsiya qo'llangach ishlaydi).

| Tomon | Hujjat | Ko'rish | Izoh | Tasdiq / imzo | Rad / tuzatish | To'lov |
|---|---|---|---|---|---|---|
| Buyurtmachi | F-2 | ✓ | ✓ | ✓\* (texnadzordan keyin) | ✓\* (sabab tayyor) | ✓\* (navbatda ko'rinadi) |
| Buyurtmachi | АОСР | ✓\* | ✓ | ✓ | ✓ | — |
| Buyurtmachi | Forma-3 | ✓ | ◐ | ✗ (taqdim qilib bo'lmaydi) | ✗ | ◐ |
| Texnadzor | F-2 | ✓\* (summasiz) | ✓ | ✓\* | ✓\* | — |
| Texnadzor | АОСР | ✓ | ✓ | ✓\* | ✓ | — |
| Texnadzor | Laboratoriya protokoli | ✓ | ◐ | ◐ | ◐ | — |
| Loyihachi | Chizma, murojaat | ✓ | ✓ | ◐ | ◐ | — |
| Loyihachi | АОСР | ✓\* | ◐ | ◐ | ✗ | — |
| Subpudratchi | Sub-akt | ✓ | ✓ | ✓ (yuboradi) | ✓ (qayta yuboradi) | ◐ |
| Yetkazib beruvchi | Zayavka / so'rov | ✓ | ◐ | ✓ (taklif) | ◐ | — |
| Yetkazib beruvchi | Buyurtma, yuk xati | ◐ | ✗ | ◐ | ✗ | ✗ (o'z qarzini ko'rmaydi) |
| Tashuvchi | Reys, TTN | ✓ | ◐ | ✓ (foto, imzo) | ◐ (nizo) | ✗ |
| Laboratoriya | Sinov so'rovi, protokol | ✓ | ◐ | ✓ | ◐ | ✗ |

## 5. Ikki jarayonni oxirigacha yurgizib ko'rish

**F-2 → texnadzor → buyurtmachi → to'lov** (pglite, `supabase/tests/tomon-doira-navbat-pglite.mjs`, 27 guruh):

| Qadam | Avval | Endi |
|---|---|---|
| Buyurtmachini taklif qilish | Havola → bo'sh kabinet, grantlar qo'lda | Obyekt tanlanadi, qabul bilan birga ochiladi |
| Quruvchi F-2 yuboradi | Ishlaydi | Ishlaydi, yo'l ko'rinadi |
| Texnadzor hajmni tekshiradi | Navbatda yo'q, tugma yo'q | «... nomidan tekshiring», 2 bosish |
| Buyurtmachi qabul qiladi | `TEXNIK_QAROR_KERAK` xatosi | «Texnik nazorat ma'qulladi», qabul |
| Qaytgan hujjat | Quruvchi navbatida yo'q | «Tuzatib, qayta yuboring» |
| To'lov xabari | Navbatda yo'q | «Pul keldi, tasdiqlayman» |

**Yetkazib beruvchi taklifi → buyurtma → yetkazish → kirim → qarz** (kod va hujjat o'qildi, **ishga tushirib sinalmadi**): taklif va buyurtma server tomonda bor; g'olib bilan aloqa ochilmaydi; yetkazib beruvchi kirim qabul qilinganini va o'z qarzini ko'rmaydi; narx kirimga avtomatik o'tmaydi. Zanjir to'rtinchi qadamda uziladi.

## 6. Eng qimmat uch uzilish

1. **Doirali taklif va navbat** (F-2/АОСР → texnadzor → buyurtmachi → to'lov). Har oy, har obyektda. **Shu ishda qurildi.**
2. **Yetkazib beruvchi zanjiri**: tender g'olibi → aloqa va shartnoma → buyurtma → kirimda narx o'zi → yetkazib beruvchi qarzini ko'radi. Kirim narxi muammosini manbasida yopadi. Keyingi ish.
3. **Forma-3 va akt-sverka**: F-3 ni shu taqdim yo'lidan o'tkazish, to'lovni aniq hujjatga bog'lash, ikki tomon bir xil qarzni ko'rishi.

## 7. Qurilgan oqim

- **Taklif**: rol → kim → qaysi obyekt(lar) yoki shartnoma → «U nimani ko'radi» → havola. Ulangan hamkorga yangi havolasiz ochiladi. Ro'yxat oddiy: umumiy iyerarxiya daraxti alohida branchda (`claude/wt22-iyerarxiya`).
- **Doira serverda**: mijoz faqat obyekt yoki shartnoma id yuboradi. Resurs va amal ro'yxati `t2_tomon_rol_shablon` dan olinadi.
- **«Mendan nima kutilyapti»**: xulosa birinchi, hujjat shu yerda ochiladi, qaror 2–3 bosish.
- **«Men kutyapman»**: yuborilgan hujjat kimda va necha kundan beri. Oynaga qaytilganda yangilanadi; doimiy so'rov yo'q.
- **Suhbat**: hujjat ichidagi mavjud izoh va hodisalar tarixi ishlatildi. Suhbatlardagi hujjat kartasi shu hujjatni ochadi (`/admin/taqdimlar?id=`). Hujjatdan suhbatga qaytish tugmasi hali yo'q.
- **Xavfsizlik sinovi**: begona kompaniya, obyekt va shartnoma rad etiladi; summa ko'rmasligi kerak bo'lgan rolga `null` qaytadi; to'xtatilgan aloqada qaror yo'q.

Migratsiya `20270219130000_t2_tomon_doira_navbat_v1` **qo'llanmagan**. Usiz ekranlar avvalgidek ishlaydi.

## 8. Egasiga savollar

1. Tashqi tomon amallari (taqdim, texnik qaror, qabul) uchun kim va qancha token to'laydi? Hozir bu ishda narx qo'yilmadi.
2. Texnadzor kompaniyasining rahbari F-2 summasini ko'rsinmi? Hozir taqdim summasi yashirin, lekin «obyekt holati» granti tasdiqlangan F-2 jamini ko'rsatadi.
3. Buyurtmachi buxgalteri to'lov xabarini yoza olsinmi?
4. Subpudratning 3-darajasida aktni kim qabul qiladi?
5. Texnadzor kamchilik topsa, buyurtmachi baribir qabul qila olsinmi? Hozir yo'q.
