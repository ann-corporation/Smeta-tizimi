# Shartnoma shablonlari kutubxonasi (2 va 3 tomonli)

Sana: 22.12.2026. Holat: birinchi bosqich (shablonlar, tomonlar modeli, kirish nuqtasi). Yuridik kuchga ega
ekanligi da'vo qilinmaydi — har bir shablon yurist tekshiruvidan o'tishi kerak (pastda ro'yxat).

## 1. Inventarizatsiya — mahsulotda shartnoma qayerda tuziladi / tuzilishi kerak

| Joy | Bugun nima bor | Nima yetishmaydi |
|---|---|---|
| Shartnomalar kartasi (`admin/sahifalar/ShartnomaLiniya.tsx`, `t2_shartnoma`, `t2_shartnoma_tomon`, RPC `shartnoma_liniya_v1`, `shartnoma_saqla_v2`) | Shartnoma yozuvi, tomonlar (rol erkin matn, nom, INN, rekvizit jsonb), obyektlar, summa (kiritilganicha) | Shartnoma **matni** yo'q edi — endi «Shartnoma tuzish» shu kartada |
| Shartnoma hujjatlari (`ShartnomaHujjatlar.tsx`, `t2_shartnoma_hujjat` tur `asosiy/ds/ilova/boshqa`, `/api/hujjat-yukla`, `shartnoma_hujjat_bogla_v1`) | Tayyor faylni yuklash va biriktirish | Faylni tizimning o'zi tuzmas edi |
| Qo'shimcha kelishuvlar (`t2_shartnoma_ds`, sverka/Nakopitelniy orqali) | DS yozuvi: raqam, sana, summa | DS matni — endi shablon, DS yozuvidan avtomatik to'ldiriladi |
| Shartnoma narx shartlari, oylik paket, qator qamrovi (`t2_shartnoma_narx_shart`, `t2_shartnoma_oylik_paket`, `t2_shartnoma_qator_qamrov`, `t2_shartnoma_qoshimcha_bog`) | Pul shartlari (hisob yadrosida) | Matnga bog'lanmagan (shablon pulni hisoblamaydi — ataylab) |
| Bitimlar reestri (`api/t2-bitim.ts`, `t2_bitim`, `t2_bitim_tomon`, `t2_bitim_turi`, karta/taklif/mehmon/obyekt, kafolat/nuqson/topshirish) | Kelishuv (bitim) yozuvi, tomonlar; pudrat bitimi `manba_jadval/manba_id` orqali `t2_shartnoma` ga ishora qiladi | Bitim ekranidan to'g'ridan-to'g'ri kirish yo'q (keyingi bosqich); pudrat bitimlari shartnoma orqali qamraladi |
| Shartnoma zanjiri / quvur / Forma-3 paneli (`ShartnomaZanjir`, `ShartnomaQuvur`, `Forma3ShartnomaPanel`) | Bosh pudrat → subpudrat zanjiri, pul oqimi | Zanjirdagi 3 tomonli to'g'ridan-to'g'ri to'lov matni — endi `subpudrat/3_togridan` sxemasi |
| Subpudrat akti (`sub_akt`) | Subpudratchi akti (pul) | Subpudrat shartnomasi matni — endi shablon |
| Akt-sverka (buxgalteriya `HisobKitob`, AKT SVERKI) | Bor, ishlaydi | Takrorlanmadi |
| HR mehnat shartnomasi (`lib/hr/hujjat`) | Bor (token kaliti yo'q → yopiq) | Takrorlanmadi; brigada bilan fuqarolik-huquqiy pudrat — yangi `brigada` turi |
| Tender → subpudrat qoralamasi (`?yangi=1`) | Shartnoma yozuvi yaratiladi | Matn — endi shu yozuvdan «Shartnoma tuzish» |
| Hujjat aylanishi shablonlari (`lib/hujjat-aylanish/shablon.ts`) | Ijro hujjatlari | Shartnoma turlari yo'q edi; `HujjatAylanish.tsx` ga tegilmadi |
| Logistika (yuk tashish) | Boshqa agent egasi | Tegilmadi; `yetkazib_berish/3_tashuvchi` sxemasi tayyor, logistika undan foydalanishi mumkin |

Shartnoma turlari bo'yicha (✓ — endi bor, 3T — uch tomonli variant bor):

| Tur | Kalit | 2 tomonli | 3 tomonli | DS / bekor / qabul / pretenziya |
|---|---|---|---|---|
| Bosh pudrat | `bosh_pudrat` | ✓ | 3T buyurtmachi–injiniring–pudratchi | ✓ (qabul: akt KS-2 o'rnida F-2 uslubida) |
| Subpudrat (zanjir) | `subpudrat` | ✓ | 3T buyurtmachi–bosh pudratchi–subpudratchi, to'lov buyurtmachidan to'g'ridan-to'g'ri | ✓ |
| Yetkazib berish | `yetkazib_berish` | ✓ | 3T xaridor–yetkazuvchi–tashuvchi | ✓ (qabul-topshirish dalolatnomasi) |
| Xizmat | `xizmat` | ✓ | — | ✓ |
| Texnika ijarasi, ekipaj bilan | `texnika_ekipaj` | ✓ | — | ✓ |
| Texnika ijarasi, ekipajsiz | `texnika_ekipajsiz` | ✓ | — | ✓ |
| Brigada (mehnat) pudrati | `brigada` | ✓ | — | ✓ |
| Loyihalash | `loyihalash` | ✓ | — | ✓ |
| Texnik nazorat | `texnik_nazorat` | ✓ | 3T buyurtmachi–texnik nazorat–pudratchi | ✓ |
| Laboratoriya | `laboratoriya` | ✓ | 3T buyurtmachi–pudratchi–laboratoriya (pudratchi to'laydi) | ✓ |
| Saqlash | `saqlash` | ✓ | — | ✓ |
| Ijara (bino, maydon) | `ijara` | ✓ | — | ✓ |
| Agentlik | `agentlik` | ✓ | — | ✓ |
| Komissiya | `komissiya` | ✓ | — | ✓ |

Jami 14 tur, 19 sxema, har biri uchun 5 hujjat (shartnoma, DS, bekor qilish kelishuvi, qabul akti, pretenziya xati).
Solishtirma akt — buxgalteriyada bor, takrorlanmadi.

## 2. Tomonlar modeli

Kod: `frontend/src/lib/shartnoma-shablon/turlar.ts`, `katalog.ts`, `tomonlar.ts`.

- **Rol** (`RolKalit`, 20 ta): buyurtmachi, pudratchi, bosh_pudratchi, subpudratchi, injiniring, xaridor,
  yetkazuvchi, tashuvchi, ijrochi, ijaraga_beruvchi, ijarachi, texnik_nazorat, laboratoriya, loyihachi, saqlovchi,
  topshiruvchi, principal, agent, komitent, komissioner. Har rolning ruscha kelishik shakllari bor (матн учун).
- **Sxema**: `tomonSoni` (2|3), `rollar`, `imzolaydi` (kim imzolaydi), `tolovlar` (kim → kimga, izoh).
  Masalan subpudrat 3T: buyurtmachi → subpudratchi «bosh pudratchi oldidagi qarz hisobiga, bosh pudratchi tasdiqlagan
  akt bo'yicha»; uchala tomon imzolaydi.
- **Rollarni moslash**: shartnoma yozuvidagi tomonlar (rol erkin matn) sxema rollariga kalit so'zlar bo'yicha
  avtomatik bog'lanadi (eng kuchli moslik birinchi, tartibga bog'liq emas). Foydalanuvchi har rol uchun boshqa
  tomonni, «O'z kompaniyamiz (profil)» ni yoki «qo'lda» ni tanlashi mumkin.
- **Bir marta kiritish** — rekvizit ustunligi: shu hujjatda yozilgan > shartnoma tomoni yozuvi (`rekvizit` jsonb) >
  kompaniya profili (faqat o'z kompaniyamiz uchun) / kontragentlar reestri (kontragent_id yoki INN bo'yicha) >
  sukut (asos «Устава»). Har maydon tagida manba ko'rsatiladi, qiymat bo'lsa faqat «O'zgartirish» tugmasi.
  Yetishmagani «to'ldirilmagan» belgisi bilan bir marta so'raladi va «Shartnoma tomoniga saqlash» bilan mavjud
  `shartnoma_saqla_v2` orqali tomon `rekvizit` iga yoziladi (faqat bo'sh kalitlar to'ldiriladi; imzolangan /
  imzolashdagi / yopilgan / bekor shartnomada saqlash yopiq — rekvizit faqat shu hujjatda qoladi).

## 3. Shablonlar va variantlar

Kod: `katalog.ts` (turlar, variantlar), `matn.ts` (ruscha rasmiy matn modeli), `hujjat.ts` (xlsx — hujjat
dvigatelining `RasmiyVaraq` yozuvchisi orqali). Dvigatel reestrida yangi `shartnoma` hujjat turi.

Variant guruhlari (faqat matnni va so'raladigan maydonlarni o'zgartiradi, **pulni hisoblamaydi**):

| Guruh | Qiymatlar | Qo'shimcha maydon |
|---|---|---|
| Narx | qat'iy / smeta bo'yicha / birlik narxi-tarif / bitim summasidan foiz | smeta asosi, birlik narxi (matn), mukofot foizi |
| Avans | avanssiz / avans bilan | avans foizi, muddati (bank kuni) |
| To'lov muddati | akt imzolangandan N bank kuni / har oy N-sanagacha / 100% oldindan | N |
| Kafolat ushlab qolish | yo'q / har aktdan foiz | foiz |
| Javobgarlik | qonunchilik bo'yicha / kunlik penya | penya foizi, eng ko'pi (%) |
| Tashish haqi (faqat tashuvchili sxemada) | xaridor to'laydi / yetkazuvchi to'laydi (narx ichida) | — |

Summa shartnoma kartasidagi kiritilgan qiymatdan **o'zgartirmasdan** formatlanadi (`summa_bez_nds`, `nds`,
`jami_nds_bilan`); noma'lum (null) bo'lsa 0 yozilmaydi — chiziq va «yetishmaydi» ro'yxati.

## 4. Kirish nuqtasi

Shartnomalar kartasida (yangi menyu sahifasi yo'q) «Shartnoma tuzish» → 1) hujjat va tur (tur shartnoma turidan
taxmin qilinadi), sxema, kim imzolaydi / kim kimga to'laydi → 2) tomonlar (oldindan to'ldirilgan, manbasi bilan) →
3) shartlar (variantlar, maydonlar; DS uchun mavjud DS yozuvi) → 4) ko'rish (matn ekranda) va hujjat
(«Excel hujjatni yuklash», «Shartnomaga biriktirish» — `t2_shartnoma_hujjat` ga `asosiy/ds/ilova` turi bilan).

## 5. Token

Yuklab olish va biriktirish faqat `hujjatTokenBilan` orqali. Narx jadvalida (`t2_token_narx_tolovchi`) shartnoma
hujjati uchun kalit yo'q, shuning uchun tugmalar o'chiq va sababi ko'rsatiladi (HR hujjatlari pretsedenti).
Kerakli kalitlar (egasi tasdiqlashi kerak): `SHARTNOMA`, `SHARTNOMA_DS`, `SHARTNOMA_BEKOR`, `SHARTNOMA_QABUL_AKT`,
`PRETENZIYA`. Yoqish — `lib/shartnoma-shablon/index.ts` dagi `SHARTNOMA_HUJJAT_TOKEN` ga kalit yozish (bir qator).

## 6. Qaysi normalarga tayanildi

Modda raqamlari ataylab yozilmagan (tahrirlar o'zgaradi) — bob nomi bilan:

- O'zbekiston Respublikasi Fuqarolik kodeksi: umumiy qism (shartnoma, majburiyatlarni ta'minlash — neustoyka),
  maxsus qism boblari: pudrat (qurilish pudrati, loyiha-qidiruv ishlari), oldi-sotdi (yetkazib berish), haq evaziga
  xizmat ko'rsatish, ijara (transport vositasi ekipaj bilan / ekipajsiz, bino-inshoot), tashish, saqlash, komissiya,
  topshiriq (agentlik).
- «Xo'jalik yurituvchi subyektlar faoliyatining shartnomaviy-huquqiy bazasi to'g'risida»gi qonun (penya va jarima).
- Soliq kodeksi — QQS va elektron hisob-faktura (ESF).
- Qurilish: ShNQ/QMQ bo'yicha yashirin ishlar dalolatnomasi, ijro hujjatlari — havola sifatida.

## 7. Yurist nimani tekshirishi kerak

Umumiy: tur va bob havolalari amaldagi tahrirga mosligi; penya/jarima chegaralari; imzolovchi vakolati va muhr;
davlat buyurtmachisi bo'lsa davlat tilidagi matn, xarid tartibi, g'aznachilik ro'yxati; nizolar sudi va
pretenziya muddati; QQS bandi. Har tur uchun alohida ro'yxat katalogda (`yurist`) va ekranda «Yurist tekshirsin»
bo'limida. Ayniqsa: 3 tomonli to'g'ridan-to'g'ri to'lovni o'zaro hisob (zachyot) sifatida rasmiylashtirish;
brigada bilan shartnomaning mehnat shartnomasi deb qayta tasniflanish xavfi; ko'chmas mulk ijarasini ro'yxatdan
o'tkazish; komissiyada delkreder.

## 8. Hali yo'q (keyingi bosqich)

- Bitim (kelishuv) ekranidan to'g'ridan-to'g'ri kirish (hozir pudrat bitimlari shartnoma orqali).
- Yaratilgan shartnomani elektron imzolash (imzo marshruti) — dvigatelda `taqdim: null`.
- O'zbek tilidagi (davlat tili) matn varianti.
- Server tomonda shablon saqlash / kompaniya o'z bandlarini qo'shishi (migratsiya kerak bo'ladi).
- Token kalitlari (5-bo'lim) — egasi qarori.
