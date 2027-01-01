package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import uz.anncorp.smeta.core.data.BffApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.*
import uz.anncorp.smeta.core.data.formatDate
import uz.anncorp.smeta.feature.common.omborFmt
import uz.anncorp.smeta.feature.quruvchi.*
import java.time.LocalDate

/*
 * «Qurilish maydoni» — read-only: Bugun, Brigada, Ijro. The other tabs of the site page (texnika, kirish nazorati, eslatma, haftalik
 * xulosa) and the calendar-schedule lists stay on the site: «Saytda ochish».
 */

private enum class MTab(val nom: String) { Bugun("Bugun"), Brigada("Brigada"), Ijro("Ijro hujjatlari"), Hisobot("Kunlik hisobot") }

private fun sayt() { IchkiVebNav.och?.invoke("/admin/maydon", "Qurilish maydoni") }

/** One read per (object, key, tick); null while it runs. */
@Composable
private fun <T> oqi(k1: Any?, k2: Any?, f: suspend () -> T): T? {
    var s by remember(k1, k2) { mutableStateOf<T?>(null) }
    LaunchedEffect(k1, k2) { s = null; s = f() }
    return s
}

@Composable
fun MaydonScreen(c: Ctx) {
    var tab by remember { mutableStateOf(MTab.Bugun) }
    var bump by remember { mutableStateOf(0) }
    val o = c.obj
    Page(T("Qurilish maydoni")) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            MTab.entries.forEach { t -> QButton(T(t.nom), { tab = t }, kind = if (t == tab) QButtonKind.Primary else QButtonKind.Secondary) }
            QButton(T("Yangilash"), { bump++ }, kind = QButtonKind.Ghost)
            QButton(T("Saytda ochish"), ::sayt, kind = QButtonKind.Ghost)
        }
        if (o == null) { QEmpty(T("Obyekt tanlang")); return@Page }
        // Reads keep an encrypted copy: the site has no signal more often than the office.
        var eski by remember(c.place.companyId) { mutableStateOf<Long?>(null) }
        val api = remember(c.sv, c.place.companyId) { KeshliBff(keshliTransport(c.sv, c.place.companyId) { eski = it }) }
        uz.anncorp.qurai.ui.kompaniya.KEskiQator(eski, { st(it) })
        val kalit = o.id to (c.tick * 1000 + bump)
        Column(Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            when (tab) {
                MTab.Bugun -> Bugun(c, api, o.id, kalit)
                MTab.Brigada -> Brigada(c, api, o.id, kalit)
                MTab.Ijro -> Ijro(c, api, o.id, kalit)
                MTab.Hisobot -> {
                    KunlikYozuvOyna(c, o.id) { bump++ }
                    uz.anncorp.qurai.ui.nazorat.KunlikHisobotEkrani(c.sv.api, c.place.companyId, o.id, nazoratTil(), nazoratVeb(c), tick = c.tick * 1000 + bump)
                }
            }
        }
    }
}

@Composable
private fun Yoq(sabab: String) = QNote("${T("Ma'lumot yo'q")}: ${T(sabab)}", tone = QTone.Warn)

@Composable
private fun <R> Jadval(rows: List<R>, cols: List<QCol<R>>, bosh: String) {
    if (rows.isEmpty()) { QHint(bosh); return }
    androidx.compose.foundation.layout.Box(Modifier.fillMaxWidth().height(minOf(rows.size * 36 + 48, 360).dp)) { GridTable(rows, cols) }
}

@Composable
private fun <T> Manbadan(title: String, m: Manba<T>, cols: List<QCol<T>>, bosh: String) {
    QCard(Modifier.fillMaxWidth(), title = title) {
        when (m) {
            is Manba.Yoq -> Yoq(m.sabab)
            is Manba.Bor -> Column {
                if (m.toliqEmas) QHint(T("Ro'yxat to'liq emas"))
                Jadval(m.qatorlar, cols, bosh)
            }
        }
    }
}

@Composable
private fun Bugun(c: Ctx, api: BffApi, oid: Long, kalit: Pair<Long, Int>) {
    val bugun = LocalDate.now().toString()
    val d = oqi(kalit, "bugun") { maydonBugun(api, c.place.companyId, oid, bugun) } ?: run { QLoading(); return }
    QHint(T("Bugun rejadagi va kechikayotgan ishlar (kalendar grafik) saytda hisoblanadi: «Saytda ochish»."))
    Manbadan(
        T("Kutilayotgan materiallar"), d.material,
        listOf(
            QCol(T("Material"), 340.dp) { it.nom },
            QCol(T("Qoldi"), 120.dp, true) { m -> m.qoldi?.let { "${omborFmt(it)} ${m.birlik.orEmpty()}" } ?: Tx.dash },
            QCol(T("Kerak sana"), 120.dp) { formatDate(it.kerak) },
            QCol(T("Holat"), 140.dp) { if (it.muddatOtgan) T("Muddati o'tgan") else Tx.dash },
        ), T("Yaqin kunlarda kutilayotgan material yo'q"),
    )
    QCard(Modifier.fillMaxWidth(), title = T("Davomat")) {
        when (val x = d.odam) {
            is Davomat.Yoq -> Yoq(x.sabab)
            is Davomat.Bor -> Column {
                Text("${T("Keldi")}: ${x.keldi} · ${T("Kelmadi")}: ${x.kelmadi.size} · ${T("Belgilanmagan")}: ${x.belgilanmagan}")
                Jadval(x.kelmadi, listOf(QCol(T("Xodim"), 300.dp) { it.ism }, QCol(T("Sabab"), 160.dp) { T(it.sabab) }), T("Kelmagan deb belgilangan xodim yo'q"))
            }
        }
    }
    Manbadan(
        T("Imzo / natija kutayotgan aktlar"), d.aktlar,
        listOf(
            QCol(T("Turi"), 120.dp) { if (it.tur == "aosr") "AOSR" else T("Laboratoriya") },
            QCol(T("Raqam"), 120.dp) { it.raqam ?: Tx.dash },
            QCol(T("Nomi"), 420.dp) { it.nom ?: Tx.dash },
            QCol(T("Sana"), 110.dp) { r -> r.sana?.let { formatDate(it) } ?: Tx.dash },
        ), T("Kutayotgan akt yo'q"),
    )
}

private val ISH_USTUN: List<QCol<FaktIsh>>
    get() = listOf(
        QCol(T("Shifr"), 120.dp) { it.kod ?: Tx.dash },
        QCol(T("Ish"), 420.dp) { it.nom },
        QCol(T("Hajm"), 120.dp, true) { omborFmt(it.hajm) },
        QCol(T("Birlik"), 90.dp) { it.birlik ?: Tx.dash },
    )

@Composable
private fun Brigada(c: Ctx, api: BffApi, oid: Long, kalit: Pair<Long, Int>) {
    var kun by remember { mutableStateOf(LocalDate.now().toString()) }
    QDateField(kun, { kun = it }, label = T("Kun"), modifier = Modifier.width(150.dp))
    val d = oqi(kalit, kun) { maydonBrigada(api, c.place.companyId, oid, kun) } ?: run { QLoading(); return }
    QCard(Modifier.fillMaxWidth(), title = T("Kelganlar (tabel)")) {
        when (val o = d.odam) {
            is Manba.Yoq -> Yoq(o.sabab)
            is Manba.Bor -> Text(if (o.qatorlar.isEmpty()) T("Tabelda kelgan deb belgilangan xodim yo'q") else "${o.qatorlar.size}: ${o.qatorlar.joinToString()}")
        }
    }
    d.fakt.sababi?.let { Yoq(it) }
    d.naryad.sababi?.let { Yoq(it) }
    val h = d.hisobot ?: return
    if ((d.naryad as? Manba.Bor)?.toliqEmas == true) QHint(T("Naryadlar juda ko'p: bir qismining tafsiloti o'qilmadi"))
    if (h.jami.isEmpty()) { QEmpty(T("Bu kunda fakt hajmi yozilmagan")); return }
    QHint("${T("Jami")}: " + h.jami.joinToString(" · ") { "${omborFmt(it.hajm)} ${it.birlik}" })
    h.brigadalar.forEach { b ->
        QCard(Modifier.fillMaxWidth(), title = "${b.raqam} · ${b.usta}${b.brigada?.let { " · $it" }.orEmpty()}") {
            if (b.tafsilotYoq) QHint(T("Naryad tafsiloti o'qilmadi")) else Jadval(b.ishlar, ISH_USTUN, T("Bu naryad bo'yicha ish yo'q"))
        }
    }
    if (h.brigadasiz.isNotEmpty()) QCard(Modifier.fillMaxWidth(), title = T("Brigadasi noma'lum")) { Jadval(h.brigadasiz, ISH_USTUN, "") }
    if (h.ikkilangan.isNotEmpty()) QCard(Modifier.fillMaxWidth(), title = T("Bir nechta brigada")) {
        Jadval(
            h.ikkilangan,
            listOf(
                QCol(T("Ish"), 420.dp) { it.ish.nom }, QCol(T("Hajm"), 120.dp, true) { omborFmt(it.ish.hajm) },
                QCol(T("Naryadlar"), 220.dp) { it.naryadlar.joinToString() },
            ), "",
        )
    }
}

private fun kamchilikNomi(k: Kamchilik) = when (k) {
    Kamchilik.AOSR_YOQ -> T("AOSR yo'q (yashirin ish)"); Kamchilik.AOSR_IMZOSIZ -> T("AOSR imzolanmagan")
    Kamchilik.AOSR_NOMALUM -> T("AOSR holati noma'lum"); Kamchilik.LAB_MOS_EMAS -> T("Laboratoriya: mos emas")
    Kamchilik.LAB_KUTILMOQDA -> T("Laboratoriya natijasi kutilmoqda")
}

@Composable
private fun Ijro(c: Ctx, api: BffApi, oid: Long, kalit: Pair<Long, Int>) {
    var hammasi by remember { mutableStateOf(false) }
    val d = oqi(kalit, "ijro") { maydonIjro(api, c.place.companyId, oid) } ?: run { QLoading(); return }
    if (d is IjroNatija.Yoq) { Yoq(d.sabab); return }
    val n = d as IjroNatija.Bor
    val t = n.toliqlik
    if (n.labYoq) QNote(T("Laboratoriya protokollari o'qilmadi: laboratoriya kamchiliklari ko'rsatilmaydi"), tone = QTone.Warn)
    if (n.toliqEmas) QHint(T("Ro'yxat to'liq emas"))
    Text("${T("Bajarilgan ish")}: ${t.jami} · ${T("Yashirin")}: ${t.yashirin} · ${T("AOSR yo'q")}: ${t.aosrYoq} · ${T("Imzosiz")}: ${t.aosrImzosiz} · ${T("Lab mos emas")}: ${t.labMosEmas} · ${T("Ma'lum qismi to'liq")}: ${t.malumToliq}")
    QHint(T("Ijro sxemasi va material sertifikati ishga bog'lab saqlanmaydi: noma'lum."))
    QButton(if (hammasi) T("Faqat kamchiliklar") else T("Hammasi"), { hammasi = !hammasi }, kind = QButtonKind.Secondary)
    val rows = t.qatorlar.filter { hammasi || it.kamchilik.isNotEmpty() }
    if (rows.size > 300) QHint(T("Birinchi 300 qator ko'rsatilmoqda"))
    Jadval(
        rows.take(300),
        listOf(
            QCol(T("Shifr"), 120.dp) { it.kod ?: Tx.dash },
            QCol(T("Ish"), 360.dp) { it.nom },
            QCol(T("Hajm"), 120.dp, true) { "${omborFmt(it.faktHajm)} ${it.birlik.orEmpty()}" },
            QCol("AOSR", 140.dp) { it.aosrRaqamlar.joinToString().ifBlank { Tx.dash } },
            QCol(T("Kamchilik"), 420.dp) { r -> r.kamchilik.joinToString { kamchilikNomi(it) }.ifBlank { Tx.dash } },
        ), T("Kamchilik topilmadi (ma'lum qism bo'yicha)"),
    )
}
