package uz.anncorp.qurai.desktop

import androidx.compose.foundation.border
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.nav.QAsbob
import uz.anncorp.qurai.ui.nav.QAsbobGuruhi
import uz.anncorp.qurai.ui.nav.QBalansChip
import uz.anncorp.qurai.ui.nav.QBalanslar
import uz.anncorp.qurai.ui.nav.QKutilmoqdaBlok
import uz.anncorp.qurai.ui.nav.QKutilmoqdaKarta
import uz.anncorp.qurai.ui.nav.QKutilmoqdaMatn
import uz.anncorp.qurai.ui.nav.QPalitra
import uz.anncorp.qurai.ui.nav.QPalitraGuruh
import uz.anncorp.qurai.ui.nav.QPalitraQator
import uz.anncorp.qurai.ui.screens.QSuhbatHolat
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.obuna.ObunaHolat
import uz.anncorp.smeta.core.obuna.ObunaKlient
import uz.anncorp.smeta.core.obuna.ObunaKorinish
import uz.anncorp.smeta.core.obuna.ObunaMatn
import uz.anncorp.smeta.core.obuna.ObunaYozNatija
import uz.anncorp.smeta.core.qobiq.AsbobKatalog
import uz.anncorp.smeta.core.qobiq.AsbobTavsif
import uz.anncorp.smeta.core.qobiq.KutilmoqdaKarta
import uz.anncorp.smeta.core.qobiq.KutilmoqdaNatija
import uz.anncorp.smeta.core.qobiq.QobiqBalans
import uz.anncorp.smeta.core.qobiq.QobiqBitim
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.qobiq.QobiqQidiruv
import uz.anncorp.smeta.core.qobiq.QobiqTopKlient
import uz.anncorp.smeta.core.qobiq.Tolovchi
import uz.anncorp.smeta.core.suhbat.SuhbatYol
import uz.anncorp.smeta.feature.common.Obj

/** Variant A (Telegram) shell, Windows part: top bar data (two balances, «Sizdan kutilmoqda»), command palette, Asboblar catalogue. Numbers come from the server; nothing is computed here. */
class QobiqTop(val men: Long?, val kompaniya: Long?, val kutilmoqda: List<KutilmoqdaKarta>, val kutHolat: QSuhbatHolat, val yangila: () -> Unit, val obuna: ObunaHolat? = null)

/** Loads the balances (`token_holat_v1`) and the waiting cards once per company / refresh ([tick]); a failed read keeps the last known number. No polling. */
@Composable
fun rememberQobiqTop(sv: Services, places: List<Workplace>, place: Workplace?, tick: Int, enabled: Boolean): QobiqTop {
    var men by remember { mutableStateOf<Long?>(null) }
    var komp by remember { mutableStateOf<Long?>(null) }
    var kut by remember { mutableStateOf<List<KutilmoqdaKarta>>(emptyList()) }
    var holat by remember { mutableStateOf(QSuhbatHolat.Yuklanmoqda) }
    var qayta by remember { mutableStateOf(0) }
    val shaxsiy = QobiqBalans.shaxsiy(places)?.companyId
    val tashkilot = QobiqBalans.tashkilot(place)?.companyId
    LaunchedEffect(enabled, sv.demo, shaxsiy, tick, qayta) {
        if (!enabled || sv.demo || shaxsiy == null) return@LaunchedEffect
        men = QobiqTopKlient(sv.api).balans(shaxsiy) ?: men
    }
    LaunchedEffect(enabled, sv.demo, tashkilot, tick, qayta) {
        komp = null
        if (!enabled || sv.demo || tashkilot == null) return@LaunchedEffect
        komp = QobiqTopKlient(sv.api).balans(tashkilot)
    }
    LaunchedEffect(enabled, sv.demo, place?.companyId, tick, qayta) {
        val id = place?.companyId
        if (!enabled || id == null) return@LaunchedEffect
        if (sv.demo) { kut = emptyList(); holat = QSuhbatHolat.Tayyor; return@LaunchedEffect }
        when (val r = QobiqTopKlient(sv.api).kutilmoqda(id)) {
            is KutilmoqdaNatija.Tayyor -> { kut = r.javob.qatorlar; holat = QSuhbatHolat.Tayyor }
            KutilmoqdaNatija.Oflayn -> holat = QSuhbatHolat.Oflayn
            is KutilmoqdaNatija.Xato -> { Log.i("kutilmoqda ${r.kod}"); holat = QSuhbatHolat.Xato }
        }
    }
    // Obuna limiti (halqa): server hali qo'llamagan bo'lsa null -> halqa jim yashirin. Kompaniya ish joyida o'sha kompaniya, aks holda shaxsiy.
    var obuna by remember { mutableStateOf<ObunaHolat?>(null) }
    val obunaId = place?.companyId ?: shaxsiy
    LaunchedEffect(enabled, sv.demo, obunaId, tick, qayta) {
        if (!enabled || sv.demo || obunaId == null) { obuna = null; return@LaunchedEffect }
        obuna = ObunaKlient(sv.api).holat(obunaId)
    }
    return QobiqTop(men, komp, kut, holat, { qayta++ }, obuna)
}

private fun kartaUi(k: KutilmoqdaKarta, lang: String) = QKutilmoqdaKarta(
    kalit = "${k.manbaJadval}:${k.manbaId}", sarlavha = k.sarlavha, tur = I18n.s("qu_kut_tur_${k.tur}", uz.anncorp.smeta.core.qobiq.Kutilmoqda.turNomi(k.tur), lang),
    kimdan = k.kimdan, muddat = k.muddat, kechikkan = k.kechikkan, oqilmagan = k.oqilmagan, amal = I18n.s("qu_kut_amal_${k.asosiyAmal}", k.asosiyAmal, lang),
)

fun kutilmoqdaMatn(lang: String) = QKutilmoqdaMatn(
    I18n.s("qu_kut_sarlavha", "Sizdan kutilmoqda", lang), I18n.s("qu_kut_bosh", "Hozir sizdan hech narsa kutilmayapti", lang), I18n.s("qu_kut_oflayn", "Oflayn: kutilayotganlar yuklanmadi", lang),
    I18n.s("qu_kut_xato", "Kutilayotganlarni o'qib bo'lmadi", lang), I18n.s("qu_kut_yangila", "Yangilash", lang), I18n.s("qu_kut_kechikkan", "Kechikkan", lang), I18n.s("qu_kut_yangi", "Yangi", lang),
)

/** Bosh = «Sizdan kutilmoqda» pinned on top, today's items below (chats are their own place, «Suhbat»). */
@Composable
fun BoshQobiq(sv: Services, top: QobiqTop, bugun: @Composable () -> Unit) {
    val lang = I18n.lang
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    val kartalar = remember(top.kutilmoqda, lang) { top.kutilmoqda.map { kartaUi(it, lang) } }
    Column(Modifier.fillMaxSize()) {
        QKutilmoqdaBlok(
            kartalar, top.kutHolat,
            onOch = { q -> top.kutilmoqda.firstOrNull { "${it.manbaJadval}:${it.manbaId}" == q.kalit }?.let { k -> scope.launch { openWebSigned(sv, k.sahifa, SuhbatYol.ROYXAT_VEB) } } },
            onYangila = top.yangila, matn = kutilmoqdaMatn(lang),
        )
        Spacer(Modifier.height(12.dp))
        Box(Modifier.weight(1f).fillMaxWidth()) { bugun() }
    }
}

/** A tool of the A catalogue with the texts of the chosen language (the site's own i18n copy, key = the Uzbek text of the registry). */
fun asbobNomi(a: AsbobTavsif, lang: String): String = AsbobKatalog.nomi(a, lang)
fun asbobTavsifi(a: AsbobTavsif, lang: String): String = AsbobKatalog.tavsifi(a, lang)

/** The Asboblar groups of the registry (`asbobKatalog`); every tool is native (own screen in `Mod.ids`), web (signed browser page) or «Keyin». */
fun asbobGuruhlari(lang: String): List<QAsbobGuruhi> = AsbobKatalog.guruhlab().map { (g, list) ->
    QAsbobGuruhi(
        AsbobKatalog.guruhNomi(g, lang),
        list.map { a -> QAsbob(a.id, asbobNomi(a, lang), a.ilovaId, AsbobKatalog.yol(a, Mod.ids) == AsbobKatalog.Yol.NATIV || a.ai, asbobTavsifi(a, lang), a.keyin, a.ikon) },
        g.ikon, g.rang,
    )
} + bitimGuruhi(lang)

/**
 * «Bitimlar» guruhi: birinchi band = native bitim ekrani (ro'yxat), qolgan 13 tasi = shu ekran kabinet filtri bilan (native bitim ekrani; kabinet sahifasi
 * o'z ekraniga yoki imzolangan veb'ga bitim ichidagi tab / tugma orqali ochiladi). Hammasi native (`native = true`): bitim ekrani Windows'da bor.
 */
fun bitimGuruhi(lang: String): List<QAsbobGuruhi> = QobiqBitim.kabinetlar().takeIf { it.isNotEmpty() }?.let { royxat ->
    listOf(QAsbobGuruhi(
        SiteI18n.t(QobiqBitim.GURUH_NOMI, lang),
        listOf(QAsbob(QobiqBitim.HAMMASI, SiteI18n.t(QobiqBitim.GURUH_NOMI, lang), null, true, null, false, QobiqBitim.GURUH_IKON)) +
            royxat.map { QAsbob(QobiqBitim.asbobKaliti(it.kod), SiteI18n.t(it.nom, lang), null, true, null, false, QobiqBitim.GURUH_IKON) },
        QobiqBitim.GURUH_IKON, QobiqBitim.GURUH_RANG,
    ))
}.orEmpty()

/** Ctrl+K: objects (SINOV hidden) and tools by name, Latin / Cyrillic alike. */
@Composable
fun QobiqPalitra(list: List<Obj>, onObyekt: (Obj) -> Unit, onAsbob: (AsbobTavsif) -> Unit, onBitim: (QobiqBitim.Kirish) -> Unit, onYop: () -> Unit) {
    val lang = I18n.lang
    var soz by remember { mutableStateOf("") }
    val natija = remember(soz, list) { QobiqQidiruv.qidir(soz, list.map { it.id to it.nom }, AsbobKatalog.asboblar, bitimKabinetlar = QobiqBitim.kabinetlar()) }
    val guruhlar = listOf(
        QPalitraGuruh(I18n.s("qu_pal_obyektlar", "Obyektlar", lang), natija.obyektlar.map { (id, nom) -> QPalitraQator("o:$id", nom) }),
        QPalitraGuruh(I18n.s("qu_pal_asboblar", "Asboblar", lang), natija.asboblar.map { QPalitraQator("a:${it.id}", asbobNomi(it, lang), asbobTavsifi(it, lang)) }),
        QPalitraGuruh(SiteI18n.t(QobiqBitim.GURUH_NOMI, lang), QobiqBitim.palitraQatorlari(natija.bitimlar) { SiteI18n.t(it, lang) }.map { QPalitraQator(it.first, it.second) }),
    )
    QPalitra(
        I18n.s("qu_pal_title", "Qidiruv", lang), soz, { soz = it }, guruhlar,
        onTanla = { r ->
            when {
                r.kalit.startsWith("o:") -> list.firstOrNull { it.id.toString() == r.kalit.removePrefix("o:") }?.let(onObyekt)
                r.kalit.startsWith("a:") -> AsbobKatalog.asboblar.firstOrNull { it.id == r.kalit.removePrefix("a:") }?.let(onAsbob)
                r.kalit.startsWith(QobiqBitim.PALITRA_PREFIKS) -> QobiqBitim.kirish(r.kalit)?.let(onBitim)
            }
        },
        onYop = onYop, placeholder = I18n.s("qu_search_hint", "Obyekt, odam, hujjat yoki asbob", lang), bosh = I18n.s("qu_pal_bosh", "Hech narsa topilmadi", lang),
        yopText = I18n.s("qu_pal_yop", "Yopish", lang), boshHint = I18n.s("qu_pal_hint", "Obyekt yoki asbob nomini yozing", lang),
    )
}

/**
 * Variant A top bar: workplace picker (SINOV hidden, with a «show all» switch), search field (Ctrl K), the two balances (MEN / KOMPANIYA · TO'LAYDI), «+», then [trailing] actions.
 */
@Composable
fun QobiqTopBar(
    places: List<Workplace>, place: Workplace?, onPlace: (Workplace) -> Unit, top: QobiqTop, onPalitra: () -> Unit, onBalans: () -> Unit, onQosh: () -> Unit,
    trailing: @Composable () -> Unit, obuna: @Composable () -> Unit = {},
) {
    val lang = I18n.lang
    var hammasi by remember { mutableStateOf(false) }
    val korinadi = remember(places, place?.companyId, hammasi) { QobiqBalans.korinadigan(places, place?.companyId, hammasi) }
    val yashirin = QobiqBalans.yashirinSoni(places, korinadi)
    val tolaydi = QobiqBalans.tolaydi(place)
    val men = QBalansChip(I18n.s("qu_bal_men", "MEN", lang), QobiqBalans.matn(top.men), tolaydi == Tolovchi.MEN)
    val komp = QobiqBalans.tashkilot(place)?.let {
        QBalansChip(I18n.s(if (tolaydi == Tolovchi.KOMPANIYA) "qu_bal_kompaniya_tolaydi" else "qu_bal_kompaniya", "KOMPANIYA", lang), QobiqBalans.matn(top.kompaniya), tolaydi == Tolovchi.KOMPANIYA)
    }
    Row(Modifier.fillMaxWidth().padding(horizontal = Q.layout.gutter, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        QSelect(place, korinadi, { it.nom.ifBlank { "Kompaniya" } }, onPlace, placeholder = I18n.s("qu_kompaniya_tanla", "Kompaniyani tanlang", lang), minWidth = if (Q.layout.wide) 200 else 110, modifier = Modifier.weight(1f, fill = false))
        if (yashirin > 0 || hammasi) QButton(if (hammasi) "−" else "+$yashirin", { hammasi = !hammasi }, kind = QButtonKind.Ghost)
        Row(
            Modifier.weight(1f).widthIn(max = 460.dp).heightIn(min = 36.dp).border(BorderStroke(1.dp, Q.colors.border), Q.shape.medium).clickable(onClick = onPalitra).padding(horizontal = 10.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            androidx.compose.material3.Icon(QIcons.Search, null, Modifier.height(16.dp), tint = Q.colors.textMute)
            Text(I18n.s("qu_search_hint", "Obyekt, odam, hujjat yoki asbob", lang), Modifier.weight(1f), style = Q.type.bodyMedium, color = Q.colors.textMute, maxLines = 1)
            if (Q.layout.wide) Text("Ctrl K", style = Q.type.labelSmall, color = Q.colors.textMute)
        }
        Box(Modifier.weight(0.01f))
        QBalanslar(men, komp, onBalans)
        obuna()
        QButton("", onQosh, kind = QButtonKind.Primary, icon = QIcons.Plus)
        trailing()
    }
}

/** «+» menu: the registry's create entries (new object / new chat) open the site page signed in. */
@Composable
fun QobiqQoshDialog(sv: Services, onYop: () -> Unit) {
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    QDialog("+", onYop, dismissText = I18n.s("qu_pal_yop", "Yopish")) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            QobiqIlova.reestr.qoshish.forEach { q ->
                QButton(I18n.t(q.nom), {
                    onYop()
                    scope.launch {
                        if (q.kod == "chat") openWebSigned(sv, SuhbatYol.YANGI_BILET, SuhbatYol.YANGI_VEB)
                        else q.sahifa?.let { openWebSigned(sv, "/admin/$it?yangi=1", QobiqIlova.vebYol(it) + "?yangi=1") }
                    }
                }, kind = QButtonKind.Secondary, modifier = Modifier.fillMaxWidth())
            }
        }
    }
}
