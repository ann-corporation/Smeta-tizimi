package uz.anncorp.smeta.feature.home

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.collectAsStateWithLifecycle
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
import uz.anncorp.smeta.core.obuna.ObunaHolat
import uz.anncorp.smeta.core.obuna.ObunaKorinish
import uz.anncorp.smeta.core.obuna.ObunaMatn
import uz.anncorp.smeta.core.obuna.ObunaRejalar
import uz.anncorp.smeta.core.obuna.ObunaYozNatija
import java.util.UUID

/*
 * Android: obuna limiti halqasi (yuqori panel) + Obuna ekrani. Windows (`desktop/ObunaBolim.kt`) bilan bir xil matn va mantiq; ma'lumot faqat serverdan,
 * server hali qo'llamagan bo'lsa halqa jim yashirin.
 */

private val Context.obunaTil: String get() = resources.configuration.locales[0].language

private fun qatorlar(h: ObunaHolat, t: (String) -> String, lang: String): Triple<List<QLimitQator>, String?, String?> {
    val p = ObunaKorinish.popover(h, t, lang)
    return Triple(p.limitlar.map { QLimitQator(it.nom, it.foiz, it.tafsilot) }, p.rejaNom, p.muddat)
}

@Composable
fun ObunaHalqa(vm: QobiqUstViewModel, kompaniyaId: Long?, onEkran: () -> Unit) {
    val ctx = LocalContext.current
    val lang = ctx.obunaTil
    val t = remember(lang) { ObunaMatn.tarjima(lang) }
    val h by vm.obuna.collectAsStateWithLifecycle()
    val holat = h ?: return
    val scope = rememberCoroutineScope()
    val vebOch = uz.anncorp.smeta.feature.web.LocalVebOch.current
    var ochiq by remember { mutableStateOf(false) }
    var ortiqcha by remember(holat) { mutableStateOf(holat.obuna?.ortiqchaRuxsat == true) }
    var band by remember { mutableStateOf(false) }
    var xato by remember { mutableStateOf<String?>(null) }
    val foiz = holat.halqaFoiz
    if (foiz == null) { QObunaTugma(t(ObunaMatn.OBUNA), onEkran); return }
    QObunaHalqa(foiz, { xato = null; ochiq = true }, t(ObunaMatn.LIMIT_HALQA))
    if (ochiq) {
        val (limitlar, rejaNom, muddat) = qatorlar(holat, t, lang)
        QObunaPopover(
            t(ObunaMatn.OBUNA), rejaNom, muddat, limitlar, ortiqcha, band,
            onOrtiqcha = { yangi ->
                val id = kompaniyaId ?: return@QObunaPopover
                band = true; xato = null
                scope.launch {
                    when (val r = vm.obunaOrtiqcha(id, yangi, UUID.randomUUID().toString())) {
                        ObunaYozNatija.Tayyor -> ortiqcha = yangi
                        is ObunaYozNatija.Xato -> xato = ObunaKorinish.xatoMatni(r, t)
                    }
                    band = false
                }
            },
            onTokenSotib = { ochiq = false; vebOch("/admin/tokenlar", t(ObunaMatn.TOKEN_SOTIB)) },
            onRejaOzgartir = { ochiq = false; onEkran() },
            onYop = { ochiq = false },
            matn = QObunaPopoverMatn(t(ObunaMatn.ORTIQCHA), t(ObunaMatn.TOKEN_SOTIB), t(ObunaMatn.REJA_OZGARTIR), t(ObunaMatn.YOPISH), t(ObunaMatn.OBUNA_YOQ)),
            xato = xato,
        )
    }
}

/** Obuna ekrani: Shaxsiy / Kompaniya, Oylik / Yillik, reja kartalari (narx QQS bilan), «Tanlash» -> so'rov (operation_id). */
@Composable
fun ObunaScreen(vm: QobiqUstViewModel, shaxsiyId: Long?, tashkilotId: Long?, joriyId: Long?, onOrqaga: () -> Unit) {
    val lang = LocalContext.current.obunaTil
    val t = remember(lang) { ObunaMatn.tarjima(lang) }
    val scope = rememberCoroutineScope()
    val h by vm.obuna.collectAsStateWithLifecycle()
    var rejalar by remember { mutableStateOf<ObunaRejalar?>(null) }
    var yuklandi by remember { mutableStateOf(false) }
    var kompaniya by remember { mutableStateOf(tashkilotId != null) }
    var yillik by remember { mutableStateOf(false) }
    var orinlar by remember { mutableStateOf(1) }
    var band by remember { mutableStateOf<String?>(null) }
    var xabar by remember { mutableStateOf<Pair<String, QTone>?>(null) }
    val oqishId = joriyId ?: shaxsiyId
    LaunchedEffect(oqishId) {
        yuklandi = false
        if (oqishId != null) rejalar = vm.obunaRejalar(oqishId)
        yuklandi = true
    }
    val daraja = if (kompaniya) "kompaniya" else "shaxsiy"
    val kartalar = remember(rejalar, daraja, yillik, h, lang) {
        rejalar?.let { r -> ObunaKorinish.kartalar(r, daraja, yillik, h?.obuna?.rejaKod, t).map { QObunaKarta(it.kod, it.nom, it.tavsif, it.narx, it.imkoniyatlar, it.joriy, it.sotiladi, it.bepulMatn) } }.orEmpty()
    }
    // Kompaniya yuki (faqat boss/admin; server ruxsat bermasa null — karta ko'rinmaydi)
    var yukMalumot by remember { mutableStateOf<uz.anncorp.smeta.core.obuna.ObunaYuk?>(null) }
    LaunchedEffect(tashkilotId) { yukMalumot = if (tashkilotId != null) vm.obunaYuk(tashkilotId) else null }
    val yukKarta = remember(yukMalumot, lang) {
        yukMalumot?.let { y -> ObunaKorinish.yukKarta(y, t).let { k -> QObunaYukKarta(k.sarlavha, k.yuk.map { QYukQator(it.nom, it.qiymat) }, QYukQator(k.baza.nom, k.baza.qiymat), k.qoshimcha.map { QYukQator(it.nom, it.qiymat) }, QYukQator(k.jami.nom, k.jami.qiymat), k.somQqs) } }
    }
    val (limitlar, rejaNom, muddat) = h?.let { qatorlar(it, t, lang) } ?: Triple(emptyList(), null, null)
    val matn = QObunaEkranMatn(
        t(ObunaMatn.OBUNA), t(ObunaMatn.SHAXSIY), t(ObunaMatn.KOMPANIYA), t(ObunaMatn.OYLIK), t(ObunaMatn.YILLIK), t(ObunaMatn.TANLASH), t(ObunaMatn.NARX_TEZ), t(ObunaMatn.JORIY),
        t(ObunaMatn.QQS_BILAN), t(ObunaMatn.REJALAR_YOQ), t(ObunaMatn.KOMPANIYA_YOQ), t(ObunaMatn.ORINLAR), t(ObunaMatn.YOPISH), t(ObunaMatn.OBUNA_YOQ),
    )
    QObunaEkran(
        matn, !yuklandi, rejaNom, muddat, limitlar, kompaniya, { kompaniya = it }, tashkilotId != null, yillik, { yillik = it }, kartalar, band,
        onTanla = { k ->
            val id = (if (kompaniya) tashkilotId else shaxsiyId) ?: return@QObunaEkran
            band = k.kod; xabar = null
            scope.launch {
                xabar = when (val r = vm.obunaSorov(id, k.kod, if (yillik) "yillik" else "oylik", if (kompaniya) orinlar else 1, UUID.randomUUID().toString())) {
                    ObunaYozNatija.Tayyor -> t(ObunaMatn.SOROV_OK) to QTone.Ok
                    is ObunaYozNatija.Xato -> ObunaKorinish.xatoMatni(r, t) to QTone.Danger
                }
                band = null
            }
        },
        orinlar, { orinlar = it }, xabar?.first, xabar?.second ?: QTone.Info, onOrqaga, Modifier, yukKarta,
    )
}
