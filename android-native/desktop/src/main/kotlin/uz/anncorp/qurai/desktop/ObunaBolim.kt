package uz.anncorp.qurai.desktop

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.nav.QLimitQator
import uz.anncorp.qurai.ui.nav.QObunaEkran
import uz.anncorp.qurai.ui.nav.QObunaEkranMatn
import uz.anncorp.qurai.ui.nav.QObunaHalqa
import uz.anncorp.qurai.ui.nav.QObunaKarta
import uz.anncorp.qurai.ui.nav.QObunaPopover
import uz.anncorp.qurai.ui.nav.QObunaPopoverMatn
import uz.anncorp.qurai.ui.nav.QObunaTugma
import uz.anncorp.qurai.ui.nav.QObunaYukKarta
import uz.anncorp.qurai.ui.nav.QYukQator
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.obuna.ObunaHolat
import uz.anncorp.smeta.core.obuna.ObunaKlient
import uz.anncorp.smeta.core.obuna.ObunaKorinish
import uz.anncorp.smeta.core.obuna.ObunaMatn
import uz.anncorp.smeta.core.obuna.ObunaRejalar
import uz.anncorp.smeta.core.obuna.ObunaYozNatija
import uz.anncorp.smeta.core.qobiq.QobiqBalans
import java.util.UUID

/*
 * Windows: obuna limiti halqasi (yuqori panel) + Obuna ekrani. Ma'lumot FAQAT serverdan (`obuna_holat_v1`, `obuna_rejalar_v1`; yozish `obuna_sorov_v1`, `obuna_ortiqcha_v1`);
 * server hali qo'llamagan bo'lsa halqa jim yashirin. Ekran/oyna matnlari saytdagi bilan bir xil kalitlar (SiteI18n).
 */

private fun popoverMatn(t: (String) -> String) = QObunaPopoverMatn(t(ObunaMatn.ORTIQCHA), t(ObunaMatn.TOKEN_SOTIB), t(ObunaMatn.REJA_OZGARTIR), t(ObunaMatn.YOPISH), t(ObunaMatn.OBUNA_YOQ))

private fun ObunaKorinish.qatorlar(h: ObunaHolat, t: (String) -> String, lang: String): Pair<List<QLimitQator>, Triple<String?, String?, Boolean>> {
    val p = popover(h, t, lang)
    return p.limitlar.map { QLimitQator(it.nom, it.foiz, it.tafsilot) } to Triple(p.rejaNom, p.muddat, p.ortiqcha)
}

/** Yuqori paneldagi halqa (faol obuna bo'lsa) yoki ixcham «Obuna» tugmasi (obunasiz, server qo'llagan); server qo'llamagan bo'lsa hech narsa. */
@Composable
fun ObunaHalqaWin(sv: Services, top: QobiqTop, kompaniyaId: Long?, onEkran: () -> Unit) {
    val h = top.obuna ?: return
    val lang = I18n.lang
    val t = remember(lang) { ObunaMatn.tarjima(lang) }
    val scope = rememberCoroutineScope()
    var ochiq by remember { mutableStateOf(false) }
    var ortiqcha by remember(h) { mutableStateOf(h.obuna?.ortiqchaRuxsat == true) }
    var band by remember { mutableStateOf(false) }
    var xato by remember { mutableStateOf<String?>(null) }
    val foiz = h.halqaFoiz
    if (foiz == null) { QObunaTugma(t(ObunaMatn.OBUNA), onEkran); return }
    QObunaHalqa(foiz, { xato = null; ochiq = true }, t(ObunaMatn.LIMIT_HALQA))
    if (ochiq) {
        val (qatorlar, meta) = ObunaKorinish.qatorlar(h, t, lang)
        QObunaPopover(
            t(ObunaMatn.OBUNA), meta.first, meta.second, qatorlar, ortiqcha, band,
            onOrtiqcha = { yangi ->
                val id = kompaniyaId ?: return@QObunaPopover
                band = true; xato = null
                scope.launch {
                    when (val r = ObunaKlient(sv.api).ortiqcha(id, yangi, UUID.randomUUID().toString())) {
                        ObunaYozNatija.Tayyor -> { ortiqcha = yangi; top.yangila() }
                        is ObunaYozNatija.Xato -> xato = ObunaKorinish.xatoMatni(r, t)
                    }
                    band = false
                }
            },
            onTokenSotib = { ochiq = false; scope.launch { openWebSigned(sv, "tokenlar") } },
            onRejaOzgartir = { ochiq = false; onEkran() },
            onYop = { ochiq = false }, matn = popoverMatn(t), xato = xato,
        )
    }
}

/** Obuna ekrani: reja kartalari (Shaxsiy / Kompaniya, Oylik / Yillik), joriy reja va limitlar, «Tanlash» -> so'rov (operation_id). */
@Composable
fun ObunaEkranWin(sv: Services, top: QobiqTop, places: List<Workplace>, place: Workplace?, onOrqaga: () -> Unit) {
    val lang = I18n.lang
    val t = remember(lang) { ObunaMatn.tarjima(lang) }
    val scope = rememberCoroutineScope()
    val shaxsiyId = QobiqBalans.shaxsiy(places)?.companyId
    val tashkilotId = QobiqBalans.tashkilot(place)?.companyId
    var rejalar by remember { mutableStateOf<ObunaRejalar?>(null) }
    var yuklandi by remember { mutableStateOf(false) }
    var kompaniya by remember { mutableStateOf(tashkilotId != null) }
    var yillik by remember { mutableStateOf(false) }
    var orinlar by remember { mutableStateOf(1) }
    var band by remember { mutableStateOf<String?>(null) }
    var xabar by remember { mutableStateOf<Pair<String, QTone>?>(null) }
    val oqishId = place?.companyId ?: shaxsiyId
    LaunchedEffect(oqishId) {
        yuklandi = false
        if (oqishId != null && !sv.demo) rejalar = ObunaKlient(sv.api).rejalar(oqishId)
        yuklandi = true
    }
    val h = top.obuna
    val daraja = if (kompaniya) "kompaniya" else "shaxsiy"
    val kartalar = remember(rejalar, daraja, yillik, h, lang) {
        rejalar?.let { r -> ObunaKorinish.kartalar(r, daraja, yillik, h?.obuna?.rejaKod, t).map { QObunaKarta(it.kod, it.nom, it.tavsif, it.narx, it.imkoniyatlar, it.joriy, it.sotiladi, it.bepulMatn) } }.orEmpty()
    }
    // Kompaniya yuki (faqat boss/admin; server ruxsat bermasa null — karta ko'rinmaydi)
    var yukMalumot by remember { mutableStateOf<uz.anncorp.smeta.core.obuna.ObunaYuk?>(null) }
    LaunchedEffect(tashkilotId) { yukMalumot = if (tashkilotId != null && !sv.demo) ObunaKlient(sv.api).yuk(tashkilotId) else null }
    val yukKarta = remember(yukMalumot, lang) {
        yukMalumot?.let { y -> ObunaKorinish.yukKarta(y, t).let { k -> QObunaYukKarta(k.sarlavha, k.yuk.map { QYukQator(it.nom, it.qiymat) }, QYukQator(k.baza.nom, k.baza.qiymat), k.qoshimcha.map { QYukQator(it.nom, it.qiymat) }, QYukQator(k.jami.nom, k.jami.qiymat), k.somQqs) } }
    }
    val (qatorlar, meta) = if (h != null) ObunaKorinish.qatorlar(h, t, lang) else emptyList<QLimitQator>() to Triple<String?, String?, Boolean>(null, null, false)
    val matn = QObunaEkranMatn(
        t(ObunaMatn.OBUNA), t(ObunaMatn.SHAXSIY), t(ObunaMatn.KOMPANIYA), t(ObunaMatn.OYLIK), t(ObunaMatn.YILLIK), t(ObunaMatn.TANLASH), t(ObunaMatn.NARX_TEZ), t(ObunaMatn.JORIY),
        t(ObunaMatn.QQS_BILAN), t(ObunaMatn.REJALAR_YOQ), t(ObunaMatn.KOMPANIYA_YOQ), t(ObunaMatn.ORINLAR), t(ObunaMatn.YOPISH), t(ObunaMatn.OBUNA_YOQ),
    )
    QObunaEkran(
        matn, !yuklandi, meta.first, meta.second, qatorlar, kompaniya, { kompaniya = it }, tashkilotId != null, yillik, { yillik = it }, kartalar, band,
        onTanla = { k ->
            val id = (if (kompaniya) tashkilotId else shaxsiyId) ?: return@QObunaEkran
            band = k.kod; xabar = null
            scope.launch {
                xabar = when (val r = ObunaKlient(sv.api).sorov(id, k.kod, if (yillik) "yillik" else "oylik", if (kompaniya) orinlar else 1, UUID.randomUUID().toString())) {
                    ObunaYozNatija.Tayyor -> t(ObunaMatn.SOROV_OK) to QTone.Ok
                    is ObunaYozNatija.Xato -> ObunaKorinish.xatoMatni(r, t) to QTone.Danger
                }
                band = null
            }
        },
        orinlar, { orinlar = it }, xabar?.first, xabar?.second ?: QTone.Info, onOrqaga, Modifier, yukKarta,
    )
}
