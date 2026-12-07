# -*- coding: utf-8 -*-
"""
QURAI (qurai.uz) monetizatsiya SIMULYATSIYASI: 36 oy, 3 stsenariy, sezgirlik jadvali.

Faqat standart kutubxona (math, csv, os, copy). Ishga tushirish:
    python qurai_monetizatsiya_sim.py
CSV natijalar shu papkaga yoziladi. Baza/tarmoqqa HECH QACHON ulanmaydi.

Belgilar (sharhlarda):
  [F: ...]  manbali fakt (repo yoki ommaviy narx sahifasi)
  [R: ...]  tadqiqot hisoboti (QURILISH_MUAMMOLAR_TADQIQOT_2026-12.md) dagi taxmin/faktga tayanadi
  [T]       tasdiqlanmagan taxmin (egasi/pilot bilan tekshirilishi shart)
Egasi qarorlari modelga kiritilgan: har pulli harakat = token; narx QQS 12% BILAN ko'rsatiladi; hisobga bitta sinov;
foydalanuvchi-foydalanuvchi referral bonusi; qaytarish faqat isbotlangan tizim xatosida; OBUNA YO'Q; bepul tomonlar
(ishchi, haydovchi, sub, texnadzor, davlat, kommunal, buyurtmachi, xaridor); pulli tomonlar (GP, loyihachi,
yetkazuvchi premium, bank/sug'urta, UK, auditor, bozor harakatlari: tender taklifi, kontakt ochish, RFQ, yuk e'loni).
"""
import copy
import csv
import math
import os

OUT_DIR = os.path.dirname(os.path.abspath(__file__))
MONTHS = 36

# ============================================================================
# 1. UMUMIY PARAMETRLAR
# ============================================================================
VAT = 0.12                      # [F: egasi qarori] QQS 12%; token narxi QQS bilan ko'rsatiladi
USD_UZS = 12700                 # [F: repo t2_token_sozlama.usd_kurs default 12700] [T: haqiqiy kurs farq qilishi mumkin]
TOKEN_LIST_UZS = 100            # [F: repo t2_token_sozlama.token_som = 100] 1 token = 100 so'm; QQS bilan ekani [T: repoda aniq yozilmagan]
# Token paketlari (repo t2_token_paket): (token, narx so'm, sotuvdagi ulush [T] token hajmi bo'yicha)
PACKAGES = [(500, 50000, 0.40), (1100, 100000, 0.30), (3450, 300000, 0.20), (12000, 1000000, 0.10)]  # [F: repo narxlari] ulush [T]
TOKEN_EFF_UZS = sum(s * (p / t) for t, p, s in PACKAGES)   # o'rtacha samarali narx (QQS bilan), ~93 so'm/token
TRIAL_TOKENS = 500              # [F: repo t2_token_sozlama.royxat_bonus_token = 500] hisobga bitta sinov
TRIAL_USE_RATE = 0.90           # [T] to'lovchi yangi hisob sinov tokenining qancha qismini sarflaydi
TRIAL_ABUSE_RATE = 0.08         # [T] bitta sinovni aldab ko'p hisob ochish (pulli turdagi hisoblarga nisbatan)
REF_BONUS_TOKENS = 200          # [T] taklif qilgan foydalanuvchiga bonus (yangi hisob faollashganda), 20 000 so'm
REF_ACTIVATION = 0.70           # [T] taklif qilingan hisobning faollashish ulushi (bonus shundan so'ng beriladi)
REF_REDEEM_PAID = 0.85          # [T] pulli turdagi taklif qiluvchi bonusni sarflash ulushi
REF_REDEEM_FREE = 0.25          # [T] bepul turdagi taklif qiluvchi (haydovchi, ishchi) bonusni sarflash ulushi
REF_DISPLACE_PAID = 0.80        # [T] bonus sarfi qaysi qismi baribir to'lanadigan harakatni almashtiradi (yo'qotilgan tushum)
REF_DISPLACE_FREE = 0.0         # [T] bepul taklif qiluvchi baribir to'lamas edi -> yo'qotilgan tushum 0
FORGONE_CAP = 0.60              # [T] sinov+referral bonus bir tomon tushumining ko'pi bilan 60% ini yeya oladi
REFUND_RATE = 0.01              # [T] qaytarish faqat isbotlangan tizim xatosida; tushumga nisbatan 1%
PAY_FEE_RATE = 0.015            # [T] Payme/Click komissiyasi (tarif sahifasi tekshirilmagan) yalpi tushumdan
AI_COGS_SHARE = 0.77            # [F: repo formulasi: AI narxi = tannarx x 1,30 -> tannarx ulushi 1/1,3] AI amallari uchun
SMS_UZS = 40                    # [T] bitta SMS-kod narxi (Eskiz va b.; tekshirilmagan)
SMS_PER_FREE_ACTIVE = 1.5       # [T] bepul tashqi tomon oyiga SMS-kod soni (havola orqali bir harakatli kirish)
PRICE_ELASTICITY = 0.6          # [T] narx +10% -> faollik -6%; narx knobi shu orqali ishlaydi
PRICE_CHURN_SENS = 0.5          # [T] narx +10% -> churn +5% (nisbiy)
OWNER_OBJECTS = 25              # [R: egasi ~10-40 obyekt Navoiyda; o'rtacha 25] [T]
OWNER_ONBOARD_MONTHS = 3        # [T] egasi mavjud obyektlarining tashqi tomonlarini shuncha oyda ulaydi
OWNER_PAYS = True               # [T] egasining o'z kompaniyasi ham token to'laydi (tushum alohida hisoblanadi)

PARTIES = ['gp', 'designer', 'supplier', 'bank', 'uk', 'auditor',
           'customer', 'texnadzor', 'sub', 'worker', 'driver', 'state', 'utility', 'homebuyer']
LABEL = {'gp': 'Bosh pudratchi (GP)', 'designer': 'Loyihachi', 'supplier': 'Yetkazuvchi (premium)',
         'bank': 'Bank/sug\'urtachi', 'uk': 'UK/boshqaruvchi', 'auditor': 'Auditor/buxgalter',
         'customer': 'Buyurtmachi', 'texnadzor': 'Texnadzor', 'sub': 'Subpudratchi/brigada',
         'worker': 'Ishchi', 'driver': 'Haydovchi', 'state': 'Davlat organi', 'utility': 'Kommunal',
         'homebuyer': 'Xaridor/ijarachi'}
PAYING = ['gp', 'designer', 'supplier', 'bank', 'uk', 'auditor']          # [F: egasi qarori]
FREE = [p for p in PARTIES if p not in PAYING]                             # [F: egasi qarori]

# Bozor sig'imi (butun O'zbekiston, hamma hudud ochilganda), hisoblar soni. Statistika topilmagan -> [T]
TAM = {'gp': 4000, 'designer': 900, 'supplier': 6000, 'bank': 40, 'uk': 3000, 'auditor': 700,
       'customer': 6000, 'texnadzor': 1800, 'sub': 25000, 'worker': 700000, 'driver': 60000,
       'state': 300, 'utility': 400, 'homebuyer': 300000}                # hammasi [T] (tadqiqotda rasmiy son topilmadi)

# Oylik churn (faol hisobning ketishi) [T]
CHURN = {'gp': 0.025, 'designer': 0.03, 'supplier': 0.04, 'bank': 0.005, 'uk': 0.01, 'auditor': 0.025,
         'customer': 0.03, 'texnadzor': 0.03, 'sub': 0.05, 'worker': 0.08, 'driver': 0.06,
         'state': 0.01, 'utility': 0.02, 'homebuyer': 0.04}
EARLY_CHURN_MULT = 2.0          # [T] 1-3 oylik hisobda churn ikki baravar
EARLY_MONTHS = 3

# Pulli sarflovchi hisoblar ulushi (ro'yxatdan o'tganlardan token sarflaydiganlar) [T]; [R: 5-bo'lim to'lovga tayyorlik]
PAYER_SHARE = {'gp': 0.65, 'designer': 0.60, 'supplier': 0.25, 'bank': 1.0, 'uk': 1.0, 'auditor': 0.70,
               'customer': 0.0, 'texnadzor': 0.0, 'sub': 0.08, 'worker': 0.02, 'driver': 0.02,
               'state': 0.0, 'utility': 0.0, 'homebuyer': 0.02}
# Sarf "birligi" soni bir hisobga: GP/loyihachi - obyekt/loyiha; bank - kuzatuvdagi obyekt; UK - bino; auditor - mijoz fayli [T]
UNITS_PER_USER = {'gp': 6.3, 'designer': 5.0, 'supplier': 1.0, 'bank': 60.0, 'uk': 3.0, 'auditor': 15.0,
                  'customer': 1.0, 'texnadzor': 1.0, 'sub': 1.0, 'worker': 1.0, 'driver': 1.0,
                  'state': 1.0, 'utility': 1.0, 'homebuyer': 1.0}
# GP: kichik 2 obyekt (55%), o'rta 6 (35%), katta 20 (10%) = 5,2-6,3 [T] ([R: kichik GP 300 ming-1,5 mln, yirik 3-15 mln/oy])
RAMP_MONTHS = {'gp': 6, 'designer': 4, 'supplier': 3, 'bank': 6, 'uk': 4, 'auditor': 3,
               'customer': 3, 'texnadzor': 3, 'sub': 3, 'worker': 2, 'driver': 2, 'state': 3, 'utility': 3, 'homebuyer': 2}
RAMP_START = 0.25               # [T] ro'yxatdan o'tgan oyda sarf to'liq darajaning 25%i, keyin chiziqli o'sadi

# ============================================================================
# 2. TOKEN HARAKATLARI VA NARXLARI (token soni; 1 token = TOKEN_LIST_UZS so'm, QQS bilan)
# ============================================================================
# amal: (token, manba, AI tannarx ulushi)
ACTIONS = {
    'f2_hujjat':        (450, '[F: repo formulasi (20 000 + 1 000 x ceil(yacheyka/100)) x 1,3; ~1 500 yacheyka = 45 500 so\'m]', 0.0),
    'hujjat':           (140, '[F: repo formulasi (10 000 + 500 x ceil(yacheyka/100)) x 1,3; ~200 yacheyka (AOSR, M-29, F3) = 14 300 so\'m]', 0.0),
    'smeta_import':     (130, '[F: repo formulasi (5 000 + 500 x ceil(yacheyka/1000)) x 1,3; ~10 000 yacheyka]', 0.0),
    'ai_query':         (4,   '[F: repo AI formulasi: 3 000 kirish + 1 000 chiqish LLM-token ~ 396 so\'m]', AI_COGS_SHARE),
    'ai_agent_task':    (25,  '[T] ko\'p bosqichli Jarvis topshirig\'i (Claude-Code uslubida)', AI_COGS_SHARE),
    'f2_ai_check':      (60,  '[T] F-2 avtomatik tekshiruv + qizil bayroqlar', 0.5),
    'hujjat_paket':     (400, '[T] obyekt hujjat paketi (ZIP/arxiv)', 0.0),
    'sverka':           (80,  '[T] akt-sverka', 0.0),
    'pereraschet':      (150, '[T] qayta narxlash taklifi', 0.0),
    'transport_check':  (40,  '[T] t-km / yo\'l varaqasi tekshiruvi', 0.0),
    'tender_bid':       (100, '[T] tender taklifi yuborish', 0.0),
    'tender_package':   (200, '[T] tender hujjat paketi (tajriba, F-2, litsenziya)', 0.0),
    'contact_unlock':   (20,  '[T] kontakt ochish', 0.0),
    'rfq_post':         (30,  '[T] material/xizmat RFQ e\'lon qilish', 0.0),
    'rfq_lead_unlock':  (25,  '[T] RFQ lead ochish (yetkazuvchi)', 0.0),
    'price_list_upload': (30, '[T] prays yuklash/normalizatsiya', 0.0),
    'freight_post':     (10,  '[T] yuk e\'loni (yuk birjasi)', 0.0),
    'boost':            (100, '[T] e\'lon/profilni ko\'tarish (7 kun)', 0.0),
    'verified_badge':   (600, '[T] "tekshirilgan" nishon, 12 oyga bir martalik (obuna emas)', 0.0),
    'drawing_version':  (40,  '[T] chizma versiyasini tarqatish', 0.0),
    'rfi_card':         (15,  '[T] RFI kartasi', 0.0),
    'author_journal':   (20,  '[T] mualliflik nazorati yozuvi', 0.0),
    'object_evidence':  (500, '[T] bank uchun obyekt dalil hisoboti', 0.0),
    'bank_api_query':   (5,   '[T] bank API so\'rovi', 0.0),
    'tranche_check':    (300, '[T] transh ijro dalili tekshiruvi', 0.0),
    'passport_unit':    (100, '[T] UK: xonadon raqamli pasportini ochish (bir martalik)', 0.0),
    'defect_card':      (10,  '[T] nuqson kartasi yo\'naltirish', 0.0),
    'audit_paket':      (400, '[T] audit paketi (shartnoma-F-2-ESF-to\'lov)', 0.0),
    'eri_imzo_so_rov':  (15,  "[T; R: 9.8-bolim: ERI/E-IMZO alohida token xizmati] kuchaytirilgan ERI bilan imzo sorovi (sorov yuboruvchi tolaydi, imzolovchi bepul)", 0.0),
    'shaffof_yuklash':  (150, "[T; R: 9.5/9.8-bolim: Shaffof qurilishga yuklash ko'prigi paketi]", 0.0),
    'buyer_inspection': (800, '[T] xaridor uchun mustaqil tekshiruv (ixtiyoriy)', 0.0),
}

# Asosiy (obyekt/birlik) bo'yicha oylik harakatlar soni: party -> {amal: soni / birlik / oy}  [T]
CORE_USAGE = {
    'gp': {'f2_hujjat': 1.0, 'hujjat': 10, 'f2_ai_check': 1.0, 'hujjat_paket': 0.4, 'sverka': 0.5,
           'pereraschet': 0.15, 'smeta_import': 0.05, 'ai_query': 30, 'ai_agent_task': 3, 'transport_check': 4,
           'eri_imzo_so_rov': 6, 'shaffof_yuklash': 0.3},
    'designer': {'drawing_version': 3, 'rfi_card': 4, 'author_journal': 2, 'ai_query': 20, 'hujjat': 2},
    'supplier': {'price_list_upload': 4, 'hujjat': 3, 'ai_query': 5},
    'bank': {'object_evidence': 0.5, 'bank_api_query': 10, 'tranche_check': 0.2},
    'uk': {'defect_card': 15, 'passport_unit': 4, 'ai_query': 10, 'hujjat': 1},   # passport_unit: bino ~120 xonadon ~30 oyda ochiladi => ~4/oy [T]
    'auditor': {'audit_paket': 0.7, 'ai_query': 5, 'hujjat': 0.5},
    'sub': {'ai_query': 10}, 'homebuyer': {'buyer_inspection': 0.15},   # xaridor tekshiruvi ~7 oyda 1 marta, to'lovchi 2% [T; R: 0-200 ming bir martalik]
}
# Bozor (marketplace) harakatlari: hisobga (birlik emas) oyiga; bozor ochilgach ishga tushadi [T]
MP_USAGE = {
    'gp': {'tender_bid': 1.0, 'tender_package': 0.5, 'contact_unlock': 6, 'rfq_post': 3, 'freight_post': 3,   # R 9.1E/9.8: UzTender va LoadMe (bepul) bor -> tender/yuk faolligi past [T]
          
           'boost': 0.3, 'verified_badge': 1 / 12},
    'designer': {'tender_bid': 0.6, 'contact_unlock': 4, 'verified_badge': 1 / 12},
    'supplier': {'rfq_lead_unlock': 20, 'boost': 0.5, 'verified_badge': 1 / 12},
    'auditor': {'contact_unlock': 2},
    'sub': {'tender_bid': 1.0, 'contact_unlock': 5, 'boost': 0.1},
    'driver': {'boost': 0.2, 'verified_badge': 1 / 12},
    'worker': {'verified_badge': 1 / 12},
}
MP_RAMP_MONTHS = 6              # [T] bozor ochilgach to'liq faollikka chiqish muddati

# "Quyi oqim": bepul tomon qaysi pulli harakatni keltiradi (pulli harakat tokenining ulushi) [T]
PULL = {
    'f2_hujjat': {'customer': 0.30, 'sub': 0.20, 'state': 0.05},
    'f2_ai_check': {'customer': 0.50},
    'hujjat': {'texnadzor': 0.35, 'sub': 0.15, 'supplier': 0.10, 'driver': 0.10, 'state': 0.05, 'utility': 0.05},
    'hujjat_paket': {'state': 0.30, 'customer': 0.30, 'texnadzor': 0.10},
    'sverka': {'customer': 0.30, 'sub': 0.30},
    'pereraschet': {'customer': 0.50},
    'transport_check': {'driver': 1.0},
    'eri_imzo_so_rov': {'customer': 0.50, 'texnadzor': 0.50}, 'shaffof_yuklash': {'state': 0.50, 'customer': 0.20},
    'tender_bid': {'customer': 0.70}, 'tender_package': {'customer': 0.50},
    'contact_unlock': {'sub': 0.40, 'driver': 0.20, 'worker': 0.10},
    'rfq_post': {}, 'freight_post': {'driver': 1.0},
    'rfq_lead_unlock': {'customer': 0.0},
    'defect_card': {'homebuyer': 1.0}, 'passport_unit': {'homebuyer': 0.5},
    'object_evidence': {'customer': 0.3}, 'tranche_check': {'customer': 0.3},
    'audit_paket': {'customer': 0.2},
}

# ============================================================================
# 3. TARMOQ O'SISHI (viral)
# ============================================================================
# Egasi/GP har YANGI obyektda tashqi tomonlarni bepul havola bilan qo'shadi; [R: 8-15 tashqi, 10-20% hisob ochadi].
# Yangi obyekt boshiga OCHILADIGAN hisoblar (taklif x konversiya) [T]
NEWACC_PER_OBJ = {'customer': 0.30, 'texnadzor': 0.25, 'designer': 0.10, 'sub': 0.60, 'supplier': 0.45,
                  'driver': 0.75, 'worker': 0.90, 'state': 0.03, 'utility': 0.05, 'homebuyer': 0.20,
                  'auditor': 0.01, 'uk': 0.01, 'bank': 0.0, 'gp': 0.0}
OBJ_START_RATE = 0.10           # [T] faol obyektlarning oyiga yangi obyekt boshlash ulushi (obyekt ~10 oy yashaydi)
# Hisoblararo taklif: (kim, kimga): oyiga bitta faol hisob keltiradigan yangi hisoblar [T]
PEER = {
    ('gp', 'gp'): 0.030, ('texnadzor', 'gp'): 0.015, ('customer', 'gp'): 0.020, ('supplier', 'gp'): 0.008,
    ('sub', 'gp'): 0.004, ('bank', 'gp'): 1.0, ('auditor', 'gp'): 0.40, ('utility', 'gp'): 0.01,
    ('texnadzor', 'designer'): 0.010, ('customer', 'designer'): 0.020, ('gp', 'designer'): 0.020,
    ('texnadzor', 'texnadzor'): 0.020, ('customer', 'texnadzor'): 0.040, ('supplier', 'supplier'): 0.030,
    ('driver', 'driver'): 0.040, ('worker', 'worker'): 0.050, ('sub', 'sub'): 0.030, ('sub', 'worker'): 0.15,
    ('driver', 'supplier'): 0.005, ('worker', 'sub'): 0.005, ('homebuyer', 'homebuyer'): 0.020,
    ('homebuyer', 'uk'): 0.0005, ('uk', 'homebuyer'): 6.0, ('state', 'customer'): 0.10,
    ('customer', 'utility'): 0.02, ('auditor', 'auditor'): 0.01,
}
# Organik o'sish (SEO, Telegram, katalog): party: (boshlanish oyi, boshlang'ich oyiga yangi hisob, oylik o'sish) [T]
ORGANIC = {'gp': (3, 2.0, 0.03), 'designer': (6, 0.8, 0.02), 'supplier': (6, 1.5, 0.03), 'worker': (6, 3.0, 0.03),
           'driver': (6, 2.0, 0.03), 'sub': (6, 1.5, 0.03), 'customer': (6, 0.5, 0.02), 'texnadzor': (6, 0.5, 0.02),
           'auditor': (9, 0.2, 0.02), 'uk': (12, 0.1, 0.02), 'homebuyer': (9, 2.0, 0.03), 'state': (12, 0.1, 0.0),
           'utility': (12, 0.2, 0.0), 'bank': (99, 0.0, 0.0)}
ORGANIC_MP = {'gp': 2, 'sub': 4, 'driver': 6, 'supplier': 3, 'worker': 4, 'designer': 1}   # [T] bozor ochilgach qo'shimcha/oy

# ============================================================================
# 4. INFRA (Supabase / Cloudflare) - narxlar ommaviy sahifalardan, o'qilgan 2026-12-04
# ============================================================================
# [F: https://supabase.com/pricing] Free: 500 MB DB, 5 GB egress, 50 000 MAU. Pro: $25/oy, 8 GB DB, 250 GB egress,
#   100 000 MAU, $10 compute kredit; ortiqcha DB $0.125/GB, egress $0.09/GB; compute: Micro $10, Small $15, Medium $60.
# [F: https://developers.cloudflare.com/r2/pricing/] R2: $0.015/GB-oy, 10 GB bepul; Class A $4,50/mln (1 mln bepul),
#   Class B $0,36/mln (10 mln bepul); egress bepul.
# [F: https://developers.cloudflare.com/workers/platform/pricing/] Workers Free 100 000 so'rov/kun; Paid $5/oy,
#   10 mln so'rov kiritilgan, ortig'i $0,30/mln.
FREE_DB_MB = 500
FREE_EGRESS_GB = 5
FREE_WORKERS_REQ_MONTH = 100000 * 30
FREE_TRIGGER = 0.85             # [T] limitning 85% ida Pro'ga o'tish (xavfsizlik zaxirasi)
FREE_MAU_PRACTICAL = 1500       # [T] Free'da cheklangan IO/umumiy compute: amaliy MAU chegarasi (egasi kuzatuvi bilan tekshirilsin)
PRO_BASE_USD = 25
PRO_INCLUDED_DB_GB = 8
DB_OVER_USD_GB = 0.125
PRO_INCLUDED_EGRESS_GB = 250
EGRESS_OVER_USD_GB = 0.09
# compute pog'onalari: (MAU gacha, oylik compute USD, kredit ayiriladi) - Micro/Small/Medium [F], Large/XL [T]
COMPUTE_TIERS = [(4000, 10), (10000, 15), (40000, 60), (100000, 110), (10 ** 9, 210)]
COMPUTE_CREDIT_USD = 10         # [F: Pro $10 kredit]
WORKERS_PAID_USD = 5
WORKERS_INCLUDED_REQ = 10_000_000
WORKERS_OVER_USD_PER_M = 0.30
R2_USD_GB = 0.015
R2_FREE_GB = 10
R2_A_FREE, R2_A_USD_M = 1_000_000, 4.50
R2_B_FREE, R2_B_USD_M = 10_000_000, 0.36
MISC_FIXED_USD = 15             # [T] domen, monitoring, zaxira, SMS-shlyuz abonent to'lovi va h.k. (Pro'dan keyin)
BASELINE_DB_MB = 250            # [T] hozirgi bazaning hajmi (norma katalogi, mavjud smetalar); HAQIQIY HAJM Dashboard'dan tekshirilsin
DB_MB_PER_NEW_OBJECT = 12       # [T] yangi obyekt: smeta qatorlari + indekslar (egasining mavjud obyektlari bazada allaqachon)
DB_MB_PER_ACCOUNT = 0.15        # [T] profil, audit, token yozuvlari
DB_MB_PER_OBJECT_MONTH = 1.5    # [T] fakt, F-2, AOSR, ombor satrlari
ACTIVE_RATIO = {'gp': 0.8, 'designer': 0.6, 'supplier': 0.5, 'bank': 0.7, 'uk': 0.6, 'auditor': 0.6, 'customer': 0.5,
                'texnadzor': 0.6, 'sub': 0.5, 'worker': 0.4, 'driver': 0.5, 'state': 0.3, 'utility': 0.3, 'homebuyer': 0.2}  # [T] MAU/ro'yxatdan o'tgan
DB_MB_USER_MONTH = {'gp': 0.5, 'designer': 0.2, 'supplier': 0.2, 'bank': 0.2, 'uk': 0.2, 'auditor': 0.2, 'customer': 0.05,
                    'texnadzor': 0.1, 'sub': 0.1, 'worker': 0.05, 'driver': 0.2, 'state': 0.02, 'utility': 0.02, 'homebuyer': 0.02}  # [T]
R2_MB_USER_MONTH = {'gp': 150, 'designer': 60, 'supplier': 10, 'bank': 5, 'uk': 20, 'auditor': 20, 'customer': 5,
                    'texnadzor': 60, 'sub': 20, 'worker': 20, 'driver': 30, 'state': 2, 'utility': 5, 'homebuyer': 5}  # [T] foto/PDF
R2_MB_PER_UPLOAD = 0.8          # [T] bitta fayl o'rtacha hajmi (Class A hisobi uchun)
R2_READS_PER_UPLOAD = 10        # [T] har yuklangan faylni o'qish soni (Class B)
REQ_USER_MONTH = {'gp': 4000, 'designer': 1200, 'supplier': 800, 'bank': 1500, 'uk': 800, 'auditor': 1500, 'customer': 400,
                  'texnadzor': 300, 'sub': 500, 'worker': 300, 'driver': 800, 'state': 200, 'utility': 150, 'homebuyer': 150}  # [T] API so'rov/MAU/oy
WORKERS_SHARE = 0.5             # [T] so'rovlarning Cloudflare Workers/Pages Functions orqali o'tadigan ulushi
EGRESS_MB_USER_MONTH = {'gp': 300, 'designer': 100, 'supplier': 50, 'bank': 100, 'uk': 50, 'auditor': 100, 'customer': 30,
                        'texnadzor': 30, 'sub': 30, 'worker': 20, 'driver': 40, 'state': 10, 'utility': 10, 'homebuyer': 10}  # [T] Supabase API egress (fayllar R2 dan)

# ============================================================================
# 5. STSENARIYLAR
# ============================================================================
SCENARIOS = {
    'pessimistik': dict(viral=0.5, churn=1.5, usage=0.6, payer=0.75, conv=0.6, organic=0.5, mp=0.5, tam=1.0,
                        reach=(0.03, 0.25, 24, 5), mp_launch=15, bank_schedule={24: 1, 36: 1}),
    'baza': dict(viral=1.0, churn=1.0, usage=1.0, payer=1.0, conv=1.0, organic=1.0, mp=1.0, tam=1.0,
                 reach=(0.04, 0.60, 20, 5), mp_launch=9, bank_schedule={12: 1, 18: 2, 24: 3, 30: 5, 36: 6}),
    'optimistik': dict(viral=1.5, churn=0.7, usage=1.2, payer=1.1, conv=1.3, organic=1.5, mp=1.5, tam=1.0,
                       reach=(0.05, 0.90, 15, 4), mp_launch=6, bank_schedule={9: 1, 15: 2, 21: 4, 27: 7, 33: 10}),
}
# reach=(boshlang'ich ulush [Navoiy ~ milliy bozorning 3-5% i], 36-oy chegarasi, o'rta oy, qiyalik) [T]
# Qolgan scenariy parametrlari hammasi [T]; ko'paytiruvchilar (1.0 = parametr jadvalidagi qiymat).
KNOB_DEFAULTS = dict(price=1.0, owner_obj=1.0, obj_start=1.0, obj_per_gp=1.0, trial=1.0, ref=1.0, ai_cogs=1.0, pull=1.0, mp_launch_shift=0)


def reach_fn(t, r):
    r0, rmax, mid, s = r
    return r0 + (rmax - r0) / (1 + math.exp(-(t - mid) / s))


def ramp(age, p):
    return min(1.0, RAMP_START + (1 - RAMP_START) * age / RAMP_MONTHS[p])


def tpp(p, tok_mult):
    """Bir birlikka / bir hisobga token (core, mp) va amal bo'yicha taqsimot."""
    core = {a: n * ACTIONS[a][0] * tok_mult for a, n in CORE_USAGE.get(p, {}).items()}
    mp = {a: n * ACTIONS[a][0] * tok_mult for a, n in MP_USAGE.get(p, {}).items()}
    return core, mp


def compute_tier(mau):
    for lim, usd in COMPUTE_TIERS:
        if mau <= lim:
            return usd, lim
    return COMPUTE_TIERS[-1][1], COMPUTE_TIERS[-1][0]


def run(scn, knobs=None, collect=True):
    k = dict(KNOB_DEFAULTS)
    if knobs:
        k.update(knobs)
    sc = dict(scn)
    pm = k['price']
    elastic = pm ** (-PRICE_ELASTICITY)
    churn_price = 1 + PRICE_CHURN_SENS * (pm - 1)
    mp_launch = max(1, sc['mp_launch'] + k['mp_launch_shift'])
    owner_obj = OWNER_OBJECTS * k['owner_obj']
    price_eff = TOKEN_EFF_UZS * pm
    # kohortalar: cohorts[p][start_month] = {src: count}
    cohorts = {p: {} for p in PARTIES}
    cohorts['gp'][0] = {'seed': 1.0}
    state = dict(db_mb=BASELINE_DB_MB, r2_gb=0.0, upgraded=False, upgrade_month=None, upgrade_reason=None)
    rows, prow = [], []
    acq_rev = {}      # (pulli tomon, manba) -> yig'ma sof tushum
    pull_rev = {p: 0.0 for p in PARTIES}
    cum = dict(net=0.0, contrib=0.0, owner_net=0.0)
    affordable_streak, afford_month = 0, None
    gap_cost = 0.0
    action_tokens_total = {}
    # oldindan: amal bo'yicha token
    tp = {p: tpp(p, 1.0) for p in PARTIES}
    cap_bank_sched = sorted(sc['bank_schedule'].items())

    def total_n(p):
        return sum(sum(d.values()) for d in cohorts[p].values())

    for t in range(1, MONTHS + 1):
        N = {p: total_n(p) for p in PARTIES}
        reach = reach_fn(t, sc['reach'])
        sat = {p: max(0.0, 1 - N[p] / max(1e-9, TAM[p] * sc['tam'] * reach)) for p in PARTIES}
        # GP birliklari (obyektlar)
        units_gp = 0.0
        for st, d in cohorts['gp'].items():
            c = sum(d.values())
            units_gp += c * (owner_obj if st == 0 else UNITS_PER_USER['gp'] * k['obj_per_gp'])
        burst = owner_obj / OWNER_ONBOARD_MONTHS if t <= OWNER_ONBOARD_MONTHS else 0.0
        new_obj_regular = OBJ_START_RATE * k['obj_start'] * units_gp
        new_obj = new_obj_regular + burst
        # yangi hisoblar: new[p][src]
        new = {p: {} for p in PARTIES}
        for p in PARTIES:
            v = new_obj * NEWACC_PER_OBJ[p] * sc['conv'] * sc['viral'] * sat[p]
            if v > 0:
                new[p]['gp'] = new[p].get('gp', 0) + v
        for (i, j), rate in PEER.items():
            if N[i] > 0:
                v = N[i] * rate * sc['viral'] * sat[j]
                if v > 0:
                    new[j][i] = new[j].get(i, 0) + v
        for p, (st, base, g) in ORGANIC.items():
            if t >= st and base > 0:
                v = base * ((1 + g) ** (t - st)) * sc['organic'] * sat[p]
                new[p]['organic'] = new[p].get('organic', 0) + v
        mp_r = 0.0 if t < mp_launch else min(1.0, (t - mp_launch + 1) / MP_RAMP_MONTHS)
        if mp_r > 0:
            for p, base in ORGANIC_MP.items():
                v = base * mp_r * sc['organic'] * sat[p]
                new[p]['organic'] = new[p].get('organic', 0) + v
        target_bank = 0
        for m, cnt in cap_bank_sched:
            if t >= m:
                target_bank = cnt
        gap_b = max(0.0, target_bank - N['bank'])
        if gap_b > 0:
            new['bank']['sales'] = gap_b
        # churn
        for p in PARTIES:
            base_ch = CHURN[p] * sc['churn'] * churn_price
            for st, d in cohorts[p].items():
                if p == 'gp' and st == 0:
                    continue  # egasi ketmaydi
                age = t - st
                ch = min(0.95, base_ch * (EARLY_CHURN_MULT if age <= EARLY_MONTHS else 1.0))
                for s in d:
                    d[s] *= (1 - ch)
        for p in PARTIES:
            if new[p]:
                cohorts[p][t] = dict(new[p])
        Nn = {p: total_n(p) for p in PARTIES}
        new_tot = {p: sum(new[p].values()) for p in PARTIES}
        # ---- sarf ----
        pot_tokens = {p: 0.0 for p in PARTIES}
        tok_by_action = {p: {} for p in PARTIES}
        owner_tokens = 0.0
        age0_tokens = {p: 0.0 for p in PARTIES}
        src_weight = {p: {} for p in PARTIES}   # manba -> sarf ulushi
        for p in PARTIES:
            share = min(1.0, PAYER_SHARE[p] * sc['payer'])
            if share <= 0:
                continue
            core, mpv = tp[p]
            core_pp = sum(core.values())
            mp_pp = sum(mpv.values())
            Wu = Wn = 0.0
            Wu0 = Wn0 = 0.0
            for st, d in cohorts[p].items():
                age = t - st
                c = sum(d.values())
                pay = c * (1.0 if (p == 'gp' and st == 0 and OWNER_PAYS) else share)
                if p == 'gp' and st == 0 and not OWNER_PAYS:
                    pay = 0.0
                r = ramp(age, p) if not (p == 'gp' and st == 0) else min(1.0, 0.5 + 0.5 * age / OWNER_ONBOARD_MONTHS)
                units = (owner_obj if (p == 'gp' and st == 0) else UNITS_PER_USER[p] * (k['obj_per_gp'] if p == 'gp' else 1.0))
                wu, wn = pay * r * units, pay * r
                Wu += wu
                Wn += wn
                if age == 0:
                    Wu0 += wu
                    Wn0 += wn
                if p == 'gp' and st == 0:
                    owner_tokens = (wu * core_pp * sc['usage'] + wn * mp_pp * mp_r * sc['mp']) * elastic
                tk = (wu * core_pp * sc['usage'] + wn * mp_pp * mp_r * sc['mp']) * elastic
                if c > 0:
                    for s, cnt in d.items():
                        src_weight[p][s] = src_weight[p].get(s, 0) + tk * cnt / c
            for a, v in core.items():
                tok_by_action[p][a] = tok_by_action[p].get(a, 0) + Wu * v * sc['usage'] * elastic
            for a, v in mpv.items():
                tok_by_action[p][a] = tok_by_action[p].get(a, 0) + Wn * v * mp_r * sc['mp'] * elastic
            pot_tokens[p] = Wu * core_pp * sc['usage'] * elastic + Wn * mp_pp * mp_r * sc['mp'] * elastic
            age0_tokens[p] = Wu0 * core_pp * sc['usage'] * elastic + Wn0 * mp_pp * mp_r * sc['mp'] * elastic
        # ---- sinov va referral (yo'qotilgan tushum) ----
        trial_tok = {p: 0.0 for p in PARTIES}
        ref_tok = {p: 0.0 for p in PARTIES}
        abuse_cogs_tok = 0.0
        for p in PARTIES:
            share = min(1.0, PAYER_SHARE[p] * sc['payer'])
            newpay = new_tot[p] * share
            trial_tok[p] = min(newpay * TRIAL_TOKENS * k['trial'] * TRIAL_USE_RATE, age0_tokens[p])
            if p in PAYING:
                abuse_cogs_tok += new_tot[p] * TRIAL_ABUSE_RATE * TRIAL_TOKENS * k['trial']
        ref_issued_by_src = {}
        for p in PARTIES:
            for s, v in new[p].items():
                if s in PARTIES:
                    ref_issued_by_src[s] = ref_issued_by_src.get(s, 0) + v * REF_ACTIVATION * REF_BONUS_TOKENS * k['ref']
        for s, tk in ref_issued_by_src.items():
            if s in PAYING:
                ref_tok[s] = tk * REF_REDEEM_PAID * REF_DISPLACE_PAID
            else:
                ref_tok[s] = tk * REF_REDEEM_FREE * REF_DISPLACE_FREE
        ref_bonus_issued = sum(ref_issued_by_src.values())
        # ---- pul ----
        pot_gross = {p: pot_tokens[p] * price_eff for p in PARTIES}
        forgone = {}
        for p in PARTIES:
            f = (trial_tok[p] + ref_tok[p]) * price_eff
            forgone[p] = min(f, FORGONE_CAP * pot_gross[p])
        cash_gross = {p: pot_gross[p] - forgone[p] for p in PARTIES}
        sum_cash = sum(cash_gross.values())
        net_rev_p = {p: cash_gross[p] / (1 + VAT) for p in PARTIES}
        net_rev = sum(net_rev_p.values())
        vat_amt = sum_cash - net_rev
        refunds = REFUND_RATE * net_rev
        pay_fees = PAY_FEE_RATE * sum_cash
        # AI tannarx (iste'mol qilingan hamma tokenlar, bepul tokenlar ham): amal bo'yicha ulush
        cogs = 0.0
        cons_tokens = 0.0
        for p in PARTIES:
            for a, tk in tok_by_action[p].items():
                cogs += tk * price_eff / (1 + VAT) * ACTIONS[a][2] * k['ai_cogs']
                cons_tokens += tk
                action_tokens_total[(p, a)] = action_tokens_total.get((p, a), 0) + tk
        cogs += abuse_cogs_tok * price_eff / (1 + VAT) * AI_COGS_SHARE * k['ai_cogs']
        free_active = sum(Nn[p] * ACTIVE_RATIO[p] for p in FREE)
        sms = free_active * SMS_PER_FREE_ACTIVE * SMS_UZS
        # ---- quyi oqim / jalb qilish bo'yicha atributsiya ----
        for p in PARTIES:
            if net_rev_p[p] > 0 and src_weight[p]:
                tot_w = sum(src_weight[p].values())
                for s, w in src_weight[p].items():
                    if s in FREE:
                        acq_rev[(p, s)] = acq_rev.get((p, s), 0) + net_rev_p[p] * w / tot_w
            for a, tk in tok_by_action[p].items():
                for fp, sh in PULL.get(a, {}).items():
                    pull_rev[fp] += tk * sh * k['pull'] * price_eff / (1 + VAT)
        # ---- infra ----
        mau = sum(Nn[p] * ACTIVE_RATIO[p] for p in PARTIES)
        req = sum(Nn[p] * ACTIVE_RATIO[p] * REQ_USER_MONTH[p] for p in PARTIES)
        egress_gb = sum(Nn[p] * ACTIVE_RATIO[p] * EGRESS_MB_USER_MONTH[p] for p in PARTIES) / 1024
        uploads_mb = sum(Nn[p] * ACTIVE_RATIO[p] * R2_MB_USER_MONTH[p] for p in PARTIES)
        state['db_mb'] += (new_obj_regular * DB_MB_PER_NEW_OBJECT + sum(new_tot.values()) * DB_MB_PER_ACCOUNT
                           + units_gp * DB_MB_PER_OBJECT_MONTH
                           + sum(Nn[p] * ACTIVE_RATIO[p] * DB_MB_USER_MONTH[p] for p in PARTIES))
        state['r2_gb'] += uploads_mb / 1024
        workers_req = req * WORKERS_SHARE
        reasons = []
        if state['db_mb'] >= FREE_TRIGGER * FREE_DB_MB:
            reasons.append('DB')
        if egress_gb >= FREE_TRIGGER * FREE_EGRESS_GB:
            reasons.append('egress')
        if workers_req >= FREE_TRIGGER * FREE_WORKERS_REQ_MONTH:
            reasons.append('Workers')
        if mau >= FREE_MAU_PRACTICAL:
            reasons.append('MAU/IO')
        if reasons and not state['upgraded']:
            state['upgraded'] = True
            state['upgrade_month'] = t
            state['upgrade_reason'] = '+'.join(reasons)

        def infra_pro_usd():
            comp, _ = compute_tier(mau)
            c = PRO_BASE_USD + max(0.0, comp - COMPUTE_CREDIT_USD)
            c += max(0.0, state['db_mb'] / 1024 - PRO_INCLUDED_DB_GB) * DB_OVER_USD_GB
            c += max(0.0, egress_gb - PRO_INCLUDED_EGRESS_GB) * EGRESS_OVER_USD_GB
            return c + MISC_FIXED_USD
        uploads_n = uploads_mb / R2_MB_PER_UPLOAD
        r2_usd = max(0.0, state['r2_gb'] - R2_FREE_GB) * R2_USD_GB
        r2_usd += max(0.0, uploads_n - R2_A_FREE) / 1e6 * R2_A_USD_M
        r2_usd += max(0.0, uploads_n * R2_READS_PER_UPLOAD - R2_B_FREE) / 1e6 * R2_B_USD_M
        wk_paid = workers_req >= FREE_TRIGGER * FREE_WORKERS_REQ_MONTH or state['upgraded']
        wk_usd = (WORKERS_PAID_USD + max(0.0, workers_req - WORKERS_INCLUDED_REQ) / 1e6 * WORKERS_OVER_USD_PER_M) if wk_paid else 0.0
        sb_usd = infra_pro_usd() if state['upgraded'] else 0.0
        infra_usd = sb_usd + wk_usd + r2_usd
        infra_uzs = infra_usd * USD_UZS
        pro_cost_uzs = (infra_pro_usd() + (WORKERS_PAID_USD + max(0.0, workers_req - WORKERS_INCLUDED_REQ) / 1e6 * WORKERS_OVER_USD_PER_M) + r2_usd) * USD_UZS
        contrib_pre = net_rev - refunds - pay_fees - cogs - sms
        contrib = contrib_pre - infra_uzs
        cum['net'] += net_rev
        cum['contrib'] += contrib
        owner_net = (owner_tokens * price_eff) / (1 + VAT)
        cum['owner_net'] += owner_net
        if contrib_pre >= pro_cost_uzs:
            affordable_streak += 1
            if affordable_streak >= 3 and afford_month is None:
                afford_month = t - 2
        else:
            affordable_streak = 0
        if state['upgraded'] and contrib_pre < pro_cost_uzs:
            gap_cost += pro_cost_uzs - contrib_pre
        if collect:
            row = dict(oy=t, yangi_obyekt=round(new_obj, 2), faol_obyekt_gp=round(units_gp, 1), mau=round(mau, 1),
                       tokenlar_potentsial=round(sum(pot_tokens.values())), tokenlar_sarf_jami=round(cons_tokens),
                       yalpi_tushum_qqs_bilan=round(sum_cash), qqs=round(vat_amt), sof_tushum_qqssiz=round(net_rev),
                       sinov_yoqotilgan_tushum=round(sum(trial_tok[p] * price_eff for p in PARTIES)),
                       referral_yoqotilgan_tushum=round(sum(ref_tok[p] * price_eff for p in PARTIES)),
                       referral_bonus_tokenlar_berilgan=round(ref_bonus_issued),
                       qaytarish=round(refunds), tolov_komissiya=round(pay_fees), ai_tannarx=round(cogs), sms=round(sms),
                       infra_usd=round(infra_usd, 2), infra_uzs=round(infra_uzs), supabase_pro=int(state['upgraded']),
                       db_mb=round(state['db_mb']), r2_gb=round(state['r2_gb'], 1), egress_gb=round(egress_gb, 2),
                       workers_so_rov_mln=round(workers_req / 1e6, 2), operatsion_hissa_infradan_keyin=round(contrib),
                       egasi_sof_tushum=round(owner_net), pro_narxi_uzs=round(pro_cost_uzs))
            for p in PARTIES:
                row['hisob_' + p] = round(Nn[p], 1)
            rows.append(row)
            for p in PARTIES:
                payers = sum(sum(d.values()) for d in cohorts[p].values()) * min(1.0, PAYER_SHARE[p] * sc['payer']) if PAYER_SHARE[p] > 0 else 0
                prow.append(dict(oy=t, tomon=p, nomi=LABEL[p], toifa='pulli' if p in PAYING else 'bepul',
                                 hisoblar=round(Nn[p], 1), tolovchilar=round(payers, 1),
                                 sof_tushum_oy=round(net_rev_p[p]),
                                 tolovchi_boshiga_sof_tushum=round(net_rev_p[p] / payers) if payers > 0.5 else 0,
                                 token_sarf=round(pot_tokens[p])))
    res = dict(rows=rows, prow=prow, acq_rev=acq_rev, pull_rev=pull_rev, cum=cum, state=state,
               afford_month=afford_month, gap_cost=gap_cost, action_tokens=action_tokens_total,
               final_net=None)
    return res


def write_csv(name, rows, fields=None):
    if not rows:
        return
    fields = fields or list(rows[0].keys())
    with open(os.path.join(OUT_DIR, name), 'w', newline='', encoding='utf-8-sig') as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(rows)


def sensitivity(base_scn):
    """Har parametr +-20% (oy-ko'rsatkich: 36 oylik yig'indi sof tushum). Bitta-bitta (OAT)."""
    ref = run(base_scn, collect=False)['cum']['net']
    tests = [
        ('Token narxi (so\'m/token, QQS bilan; elastiklik hisobga olinadi)', 'k', 'price'),
        ('Viral koeffitsiyent (hamma taklif oqimlari)', 's', 'viral'),
        ('Churn (hamma tomon)', 's', 'churn'),
        ('Faollik (har birlikka harakatlar soni)', 's', 'usage'),
        ('Pulli hisoblar ulushi (to\'lovchi konversiyasi)', 's', 'payer'),
        ('Yangi obyekt boshiga ochiladigan hisoblar (konversiya)', 's', 'conv'),
        ('GP o\'rtacha obyekt soni', 'k', 'obj_per_gp'),
        ('Obyekt boshlanish tezligi (oyiga)', 'k', 'obj_start'),
        ('Egasining obyektlari soni (seed)', 'k', 'owner_obj'),
        ('Organik o\'sish (SEO/Telegram)', 's', 'organic'),
        ('Bozor (marketplace) faolligi', 's', 'mp'),
        ('Bozor ochilish oyi (+-3 oy siljish)', 'shift', 'mp_launch_shift'),
        ('Bozor sig\'imi (TAM)', 's', 'tam'),
        ('Sinov tokenlari (500 -> +-20%)', 'k', 'trial'),
        ('Referral bonus tokenlari', 'k', 'ref'),
        ('AI tannarx ulushi (operatsion hissaga)', 'k', 'ai_cogs'),
    ]
    out = []
    for label, kind, key in tests:
        vals = []
        for d in (-0.2, 0.2):
            scn = dict(base_scn)
            kn = {}
            if kind == 's':
                scn[key] = base_scn[key] * (1 + d)
            elif kind == 'k':
                kn[key] = KNOB_DEFAULTS[key] * (1 + d)
            else:
                kn[key] = int(round(3 * (1 if d > 0 else -1)))
            r = run(scn, kn, collect=False)
            vals.append(r['cum']['net'])
        lo, hi = vals
        out.append(dict(parametr=label, kalit=key, minus20=round(lo), plus20=round(hi), baza=round(ref),
                        d_minus_pct=round((lo / ref - 1) * 100, 1), d_plus_pct=round((hi / ref - 1) * 100, 1),
                        diapazon_pct=round(abs(hi - lo) / ref * 100, 1)))
    out.sort(key=lambda r: -r['diapazon_pct'])
    for i, r in enumerate(out, 1):
        r['orin'] = i
    return out


def summarize(name, res):
    rows = res['rows']
    s = dict(stsenariy=name)
    for m in (12, 24, 36):
        r = rows[m - 1]
        s[f'sof_tushum_oy{m}'] = r['sof_tushum_qqssiz']
        s[f'operatsion_hissa_oy{m}'] = r['operatsion_hissa_infradan_keyin']
        s[f'hisoblar_jami_oy{m}'] = round(sum(r['hisob_' + p] for p in PARTIES))
        s[f'infra_usd_oy{m}'] = r['infra_usd']
        s[f'egasi_ulushi_oy{m}'] = r['egasi_sof_tushum']
    s['sof_tushum_36oy_yigindi'] = round(res['cum']['net'])
    s['operatsion_hissa_36oy_yigindi'] = round(res['cum']['contrib'])
    s['majburiy_pro_oyi'] = res['state']['upgrade_month']
    s['pro_sababi'] = res['state']['upgrade_reason']
    s['pro_ni_ko_taradigan_oy'] = res['afford_month']
    s['pro_dan_keyin_tushum_yetmagan_yig_zarar_uzs'] = round(res['gap_cost'])
    return s


def main():
    global OWNER_PAYS, PRICE_ELASTICITY, BASELINE_DB_MB, DB_MB_PER_OBJECT_MONTH
    results = {}
    for name, scn in SCENARIOS.items():
        results[name] = run(scn)
        write_csv(f'stsenariy_{name}_oylik.csv', results[name]['rows'])
        write_csv(f'stsenariy_{name}_tomonlar.csv', results[name]['prow'])
    summ = [summarize(n, r) for n, r in results.items()]
    write_csv('xulosa_stsenariylar.csv', summ)
    # tomonlar bo'yicha oy 12/24/36 jadvali
    tab = []
    for n, r in results.items():
        for m in (12, 24, 36):
            for p in PARTIES:
                rec = [x for x in r['prow'] if x['oy'] == m and x['tomon'] == p][0]
                tab.append(dict(stsenariy=n, oy=m, tomon=rec['nomi'], toifa=rec['toifa'], hisoblar=rec['hisoblar'],
                                tolovchilar=rec['tolovchilar'], sof_tushum_oy=rec['sof_tushum_oy'],
                                tolovchi_boshiga_oy=rec['tolovchi_boshiga_sof_tushum']))
    write_csv('tomonlar_oy12_24_36.csv', tab)
    # quyi oqim
    pt = []
    for n, r in results.items():
        for fp in FREE + ['supplier']:
            acq = sum(v for (pp, s), v in r['acq_rev'].items() if s == fp)
            pull = r['pull_rev'][fp]
            pt.append(dict(stsenariy=n, bepul_tomon=LABEL[fp], jalb_qilingan_pulli_hisoblar_tushumi=round(acq),
                           harakat_orqali_keltirilgan_tushum=round(pull), jami_taxminiy=round(acq + pull),
                           hisob_oy36=round(r['rows'][-1]['hisob_' + fp])))
    write_csv('bepul_tomonlar_quyi_oqim.csv', pt)
    # amal bo'yicha token (baza, 36 oy yig'indi)
    at = {}
    for (p, a), v in results['baza']['action_tokens'].items():
        at[a] = at.get(a, 0) + v
    act_rows = []
    tot_tok = sum(at.values())
    for a, v in sorted(at.items(), key=lambda x: -x[1]):
        tok, src, _ = ACTIONS[a]
        act_rows.append(dict(amal=a, token=tok, narx_qqs_bilan_uzs=tok * TOKEN_LIST_UZS,
                             narx_qqssiz_uzs=round(tok * TOKEN_LIST_UZS / (1 + VAT)),
                             baza_36oy_sarf_token=round(v), ulush_pct=round(v / tot_tok * 100, 1), manba=src))
    write_csv('amallar_narxi_va_ulushi.csv', act_rows)
    # sezgirlik
    sens = sensitivity(SCENARIOS['baza'])
    write_csv('sezgirlik_baza.csv', sens)
    # narx tarozisi (elastiklik bilan)
    sweep = []
    e0 = PRICE_ELASTICITY
    for ee in (0.3, 0.6, 1.2):
        PRICE_ELASTICITY = ee
        for pmv in (0.6, 0.8, 1.0, 1.2, 1.5, 2.0):
            r = run(SCENARIOS['baza'], {'price': pmv}, collect=False)
            sweep.append(dict(elastiklik=ee, narx_koeff=pmv, token_narxi_uzs=round(TOKEN_LIST_UZS * pmv),
                              sof_tushum_36oy=round(r['cum']['net']), operatsion_hissa_36oy=round(r['cum']['contrib'])))
    PRICE_ELASTICITY = e0
    write_csv('narx_tarozisi_baza.csv', sweep)
    # egasi tushumisiz (OWNER_PAYS=False) tekshiruv
    OWNER_PAYS = False
    nr = {n: run(s, collect=True) for n, s in SCENARIOS.items()}
    OWNER_PAYS = True
    write_csv('xulosa_egasi_tolamasa.csv', [summarize(n, r) for n, r in nr.items()])
    # Free tarifdan majburiy chiqish oyi: boshlang'ich DB hajmi va obyekt-oy yozuvi bo'yicha sezgirlik
    b0, o0 = BASELINE_DB_MB, DB_MB_PER_OBJECT_MONTH
    fr = []
    for bl in (150, 250, 350, 420):
        for om in (0.5, 1.5, 3.0):
            BASELINE_DB_MB, DB_MB_PER_OBJECT_MONTH = bl, om
            for n, sc in SCENARIOS.items():
                r = run(sc, collect=False)
                fr.append(dict(boshlangich_db_mb=bl, db_mb_obyekt_oy=om, stsenariy=n,
                               majburiy_pro_oyi=r['state']['upgrade_month'], sabab=r['state']['upgrade_reason']))
    BASELINE_DB_MB, DB_MB_PER_OBJECT_MONTH = b0, o0
    write_csv('free_tarif_chiqish_sezgirlik.csv', fr)
    # parametr jadvali
    write_csv('parametrlar_stsenariy.csv', [dict(stsenariy=n, **{k: str(v) for k, v in s.items()}) for n, s in SCENARIOS.items()])
    # konsolga qisqa
    for s in summ:
        print(s)
    print('TOKEN_EFF_UZS', round(TOKEN_EFF_UZS, 2))
    for r in sens[:6]:
        print(r)


# ============================================================================
# 6. QURAI YUK: qurilish yuki dispetcherligi (alohida stsenariy, --yuk bayrog'i bilan)
# ============================================================================
# Hujjat: docs/architecture/QURAI_YUK_2026-12.md. Mavjud 3 stsenariy natijalari va ma'nosi O'ZGARMAYDI:
# bu blok baza simulyatsiyasining (run) obyekt/hisob sonlarini O'QIYDI va ustiga alohida "yuk" tushumini hisoblaydi.
# Hamma son [T] (tasdiqlanmagan taxmin), faqat narx formulasi/token qiymati repodan [F].
# Qoida: reysni BOSHLAGAN tomon to'laydi (yuk egasi/GP/yetkazuvchi/firma dispetcheri); haydovchi (javob beruvchi) BEPUL.
# Pul QURAI orqali o'tmaydi (to'g'ridan-to'g'ri to'lov), shuning uchun "yalpi aylanma" tushum emas, faqat token tushumi.
YUK_TOKENS = {                       # token (QQS bilan; 1 token = 100 so'm) [T]
    'reys_ondemand':   25,           # [T] shahar ichi/qisqa reys, yuk egasi buyurtma beradi (o'rtacha reys ~450 ming so'm -> ~0,55%)
    'reys_takroriy':   12,           # [T] jadvalli takroriy reys (beton, PGS, shcheben har kuni): tizim o'zi ochadi, arzonroq
    'reys_shartnoma':   8,           # [T] tender yutgan hajm shartnomasi doirasidagi reys (ulgurji chegirma)
    'reys_shaharlararo': 60,         # [T] >100 km reys (o'rtacha reys ~3 mln so'm -> ~0,2%)
    'tender_hajm':     100,          # [T] katta hajm tenderini e'lon qilish (boshlovchi to'laydi)
    'dispetcher_tayin':  2,          # [T] firma o'z haydovchisiga reys tayinlashi (firma boshlaydi)
    'boost':           100,          # [F: Sim ACTIONS boost 100] haydovchi/firma ko'rinishini 7 kunga ko'taradi
    'tekshirilgan':    600,          # [F: Sim ACTIONS verified_badge 600] 12 oy, bir martalik (obuna emas)
}
YUK_MIX_GC = {'reys_takroriy': 0.60, 'reys_ondemand': 0.30, 'reys_shartnoma': 0.10}                    # [T] obyektga bog'liq reyslar tarkibi
YUK_MIX_OPEN = {'reys_ondemand': 0.50, 'reys_shaharlararo': 0.25, 'reys_takroriy': 0.25}               # [T] ochiq bozor reyslari tarkibi
YUK_FLEET_TRIP_SHARE = 0.40         # [T] reyslarning firma (dispetcher) orqali o'tadigan ulushi -> tayinlash tokeni
YUK_BOOST_RATE = 0.04               # [T] faol tashuvchining oyiga boost sotib olish ehtimoli
YUK_VERIFIED_RATE = 0.10            # [T] faol tashuvchining yiliga "tekshirilgan" nishon olish ulushi
YUK_FUEL_REF_UZS = 15000            # [T] yoqilg'i kartasi hamkori: har yangi faol tashuvchi uchun bir martalik referral (QQS'siz)
YUK_FUEL_CONV = 0.06                # [T] yangi faol tashuvchining yoqilg'i kartasiga o'tish ulushi
YUK_INS_REF_UZS = 30000             # [T] sug'urta hamkori: polis boshiga referral (QQS'siz)
YUK_INS_RATE = 0.04                 # [T] faol tashuvchining yiliga polis olish ulushi
YUK_TRIAL_FORGONE = 0.04            # [T] sinov+referral bonus yalpi tushumdan (Sim: 2,9-3,7%)
YUK_DB_KB_HOT = 3.0                 # [T] bitta reysning issiq yozuvlari: bron + 4 hodisa + 3 dalil meta (indeks bilan), KB
YUK_DB_KB_LEDGER = 0.3              # [T] 90 kundan keyin: bitta ixcham qator (reyting/t·km uchun), KB
YUK_HOT_MONTHS = 3                  # [T] issiq yozuvlar bazada saqlanadigan muddat; keyin R2 arxiviga (JSON) ko'chadi
YUK_R2_MB_PER_TRIP = 1.05           # [T] 3 ta foto (yuklandi/yetdi/tushirildi) ~350 KB (mijozda siqiladi)
YUK_R2_RETENTION_M = 12             # [T] foto R2'da saqlanish muddati (nizo bo'lsa uzoqroq)
YUK_TRIP_VALUE_GC = 450000          # [T] obyektga bog'liq o'rtacha reys qiymati, so'm (shahar ichi samosval/mikser; bozor narxi ochiq emas, tekshirilmagan)
YUK_TRIP_VALUE_OPEN = 1200000       # [T] ochiq bozor o'rtacha reys qiymati (shahar ichi + shaharlararo aralash)
YUK_PAYFEE = 0.015                  # [F: Sim PAY_FEE_RATE] token sotib olishdagi Payme/Click komissiyasi
YUK_TRANSPORT_CHECK_CANNIB = 0.65   # [T] mavjud 'transport_check' (40 token) tushumining shu qismi reysga kirib ketadi (to'lovchi GP ulushi)

YUK_SCENARIOS = {
    # launch = yuk bo'lagi (MVP) ishga tushgan oy; adopt = obyektga bog'liq reyslarning QURAI orqali o'tadigan ulushi (to'liq darajada);
    # ramp = shu darajaga chiqish oylari; trips_obj = faol obyekt-oyiga yuk mashinasi reyslari; own_* = ochiq bozor (obyektga bog'liq emas)
    'pessimistik': dict(launch=9, adopt=0.08, ramp=10, trips_obj=35, own_drivers=15, own_churn=0.08, fleets=0.5, fleet_churn=0.03,
                        trucks=6, carrier_trips=4, tenders=0.02, fee=1.0),
    'baza':        dict(launch=6, adopt=0.20, ramp=8, trips_obj=60, own_drivers=60, own_churn=0.06, fleets=2.0, fleet_churn=0.02,
                        trucks=8, carrier_trips=6, tenders=0.04, fee=1.0),
    'optimistik':  dict(launch=4, adopt=0.35, ramp=6, trips_obj=90, own_drivers=150, own_churn=0.05, fleets=4.0, fleet_churn=0.015,
                        trucks=10, carrier_trips=8, tenders=0.06, fee=1.0),
}


def _avg_tokens(mix, fee):
    return sum(YUK_TOKENS[k] * v for k, v in mix.items()) * fee


def yuk_run(name, base_rows, ysc=None, base_params=None):
    """Bir stsenariy uchun 36 oylik yuk tushumi. base_rows = run(...)['rows'] (obyekt/GP soni uchun)."""
    ysc = ysc or YUK_SCENARIOS[name]
    price_net = TOKEN_EFF_UZS / (1 + VAT)                    # 1 token = ~83 so'm sof (QQS'siz, paket chegirmasi bilan)
    avg_gc, avg_open = _avg_tokens(YUK_MIX_GC, ysc['fee']), _avg_tokens(YUK_MIX_OPEN, ysc['fee'])
    own, fleets = 0.0, 0.0
    hist, ledger_cum = [], 0.0
    rows = []
    for t in range(1, MONTHS + 1):
        b = base_rows[t - 1]
        live = t >= ysc['launch']
        age = t - ysc['launch'] + 1
        adopt = ysc['adopt'] * min(1.0, age / ysc['ramp']) if live else 0.0
        ramp_o = min(1.0, age / 6.0) if live else 0.0
        # ochiq bozor tashuvchilari (Telegram bot orqali, o'rnatishsiz): yakka haydovchilar va firmalar
        new_own = ysc['own_drivers'] * ramp_o if live else 0.0
        new_fl = ysc['fleets'] * ramp_o if live else 0.0
        own = own * (1 - ysc['own_churn']) + new_own
        fleets = fleets * (1 - ysc['fleet_churn']) + new_fl
        carriers = own + fleets * ysc['trucks']
        # 1) obyektga bog'liq reyslar (QURAI smeta+jadvalni biladi)
        trips_gc = b['faol_obyekt_gp'] * ysc['trips_obj'] * adopt
        # 2) ochiq bozor reyslari
        trips_open = carriers * ysc['carrier_trips'] * 0.5 if live else 0.0      # 0,5 = mos tushish (fill) ulushi [T]
        trips = trips_gc + trips_open
        tok_trips = trips_gc * avg_gc + trips_open * avg_open
        tok_assign = trips * YUK_FLEET_TRIP_SHARE * YUK_TOKENS['dispetcher_tayin']
        tenders = b['hisob_gp'] * ysc['tenders'] * (1.0 if t >= ysc['launch'] + 3 else 0.0)
        tok_tender = tenders * YUK_TOKENS['tender_hajm']
        tok_boost = carriers * YUK_BOOST_RATE * YUK_TOKENS['boost']
        tok_verif = carriers * YUK_VERIFIED_RATE / 12.0 * YUK_TOKENS['tekshirilgan']
        tok_total = tok_trips + tok_assign + tok_tender + tok_boost + tok_verif
        gross_tok_uzs = tok_total * TOKEN_EFF_UZS                              # QQS bilan yalpi
        tok_rev = tok_total * price_net                                         # sof, QQS'siz
        forgone = tok_rev * YUK_TRIAL_FORGONE
        refunds = tok_rev * REFUND_RATE
        fees = gross_tok_uzs * YUK_PAYFEE
        ref_rev = (new_own + new_fl * ysc['trucks']) * YUK_FUEL_CONV * YUK_FUEL_REF_UZS + carriers * YUK_INS_RATE / 12.0 * YUK_INS_REF_UZS
        # kannibalizatsiya: mavjud transport_check (40 token x 4 /obyekt-oy) bu reyslar uchun alohida olinmaydi (transport ikki marta olinmaydi)
        cannib = adopt * b['faol_obyekt_gp'] * 4 * ACTIONS['transport_check'][0] * price_net * YUK_TRANSPORT_CHECK_CANNIB
        net_add = tok_rev - forgone - refunds + ref_rev - cannib
        # baza hajmi (MB) va R2 (GB)
        hist.append(trips)
        hot = sum(hist[-YUK_HOT_MONTHS:]) * YUK_DB_KB_HOT / 1024.0
        cold_trips = sum(hist[:-YUK_HOT_MONTHS]) if len(hist) > YUK_HOT_MONTHS else 0.0
        ledger = cold_trips * YUK_DB_KB_LEDGER / 1024.0
        r2_gb = sum(hist[-YUK_R2_RETENTION_M:]) * YUK_R2_MB_PER_TRIP / 1024.0
        rows.append(dict(
            oy=t, faol_obyekt_gp=round(b['faol_obyekt_gp'], 1), adopt_ulush=round(adopt, 3),
            tashuvchilar_ochiq=round(carriers), firmalar=round(fleets, 1),
            reyslar_obyektga_bogliq=round(trips_gc), reyslar_ochiq_bozor=round(trips_open), reyslar_jami=round(trips),
            token_reys=round(tok_trips), token_tayinlash=round(tok_assign), token_tender=round(tok_tender),
            token_boost=round(tok_boost), token_tekshirilgan=round(tok_verif), token_jami=round(tok_total),
            token_tushum_qqssiz=round(tok_rev), hamkor_referral_qqssiz=round(ref_rev),
            yuk_sof_tushum_qqssiz=round(tok_rev + ref_rev),
            sinov_referral_yoqotish=round(forgone), qaytarish=round(refunds), tolov_komissiya=round(fees),
            kannibalizatsiya_transport_check=round(cannib), yuk_sof_qoshimcha=round(net_add),
            yuk_ulushi_baza_tushumida_pct=round((tok_rev + ref_rev) / max(1.0, b['sof_tushum_qqssiz']) * 100, 1),
            samarali_take_pct_reys_qiymatidan=round(((trips_gc * avg_gc + trips_open * avg_open) * TOKEN_LIST_UZS) / max(1.0, trips_gc * YUK_TRIP_VALUE_GC + trips_open * YUK_TRIP_VALUE_OPEN) * 100, 2),
            db_mb_yuk=round(hot + ledger, 1), r2_gb_yuk=round(r2_gb, 1)))
    return rows


def yuk_summary(name, rows):
    s = dict(stsenariy=name, ishga_tushish_oyi=YUK_SCENARIOS[name]['launch'])
    for m in (12, 24, 36):
        r = rows[m - 1]
        s[f'yuk_sof_tushum_oy{m}'] = r['yuk_sof_tushum_qqssiz']
        s[f'yuk_sof_qoshimcha_oy{m}'] = r['yuk_sof_qoshimcha']
        s[f'reyslar_oy{m}'] = r['reyslar_jami']
        s[f'db_mb_yuk_oy{m}'] = r['db_mb_yuk']
        s[f'r2_gb_yuk_oy{m}'] = r['r2_gb_yuk']
    s['yuk_36oy_yigindi_sof'] = round(sum(r['yuk_sof_tushum_qqssiz'] for r in rows))
    s['yuk_36oy_yigindi_qoshimcha'] = round(sum(r['yuk_sof_qoshimcha'] for r in rows))
    s['reyslar_36oy_yigindi'] = round(sum(r['reyslar_jami'] for r in rows))
    return s


def main_yuk():
    """python qurai_monetizatsiya_sim.py --yuk  -> yuk_stsenariy_*.csv, yuk_xulosa.csv, yuk_sezgirlik_baza.csv (mavjud CSV'larga TEGMAYDI)."""
    summ, base_runs = [], {}
    for name, scn in SCENARIOS.items():
        base_runs[name] = run(scn)['rows']
        rows = yuk_run(name, base_runs[name])
        write_csv(f'yuk_stsenariy_{name}.csv', rows)
        summ.append(yuk_summary(name, rows))
    write_csv('yuk_xulosa.csv', summ)
    # sezgirlik (baza): har parametr -30% / +30% (reys tokeni narxi, obyekt reyslari, qamrov, ochiq bozor)
    base_tot = sum(r['yuk_sof_tushum_qqssiz'] for r in yuk_run('baza', base_runs['baza']))
    sens = []
    for key, label in (('fee', 'reys tokeni narxi'), ('adopt', 'QURAI orqali o\'tadigan reyslar ulushi'), ('trips_obj', 'obyekt-oyiga reyslar soni'),
                       ('own_drivers', 'ochiq bozor: oyiga yangi yakka haydovchi'), ('fleets', 'ochiq bozor: oyiga yangi firma'),
                       ('carrier_trips', 'tashuvchi-oyiga reyslar'), ('launch', 'ishga tushish oyi (+-3 oy)')):
        out = {}
        for lab, mult in (('-30%', 0.7), ('+30%', 1.3)):
            p = dict(YUK_SCENARIOS['baza'])
            # launch: "-30%" = 3 oy erta; "+30%" = 3 oy kech
            p[key] = YUK_SCENARIOS['baza']['launch'] + (-3 if mult < 1 else 3) if key == 'launch' else p[key] * mult
            tot = sum(r['yuk_sof_tushum_qqssiz'] for r in yuk_run('baza', base_runs['baza'], ysc=p))
            out[lab] = round((tot / base_tot - 1) * 100, 1)
        sens.append(dict(parametr=label, tushum_36oy_ozgarish_minus_pct=out['-30%'], tushum_36oy_ozgarish_plus_pct=out['+30%']))
    write_csv('yuk_sezgirlik_baza.csv', sens)
    for s in summ:
        print(s)
    for r in sens:
        print(r)


if __name__ == '__main__':
    import sys
    if '--yuk' in sys.argv:
        main_yuk()
    else:
        main()
