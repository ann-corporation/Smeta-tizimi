package uz.anncorp.smeta.core.nazorat

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import uz.anncorp.smeta.core.data.arr
import uz.anncorp.smeta.core.data.formatMoney
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str
import uz.anncorp.smeta.core.fakt.ayirma2
import uz.anncorp.smeta.core.fakt.qqsAjrat2
import uz.anncorp.smeta.core.fakt.yigindi2
import uz.anncorp.smeta.core.fakt.yigindi2Qatiy
import java.time.LocalDate

/* «Pul qayerda qotib qolgan» and «Qaysi obyekt zarar qilyapti» — port of frontend/src/lib/pul-va-zarar (same texts, same rules). */

/** Days from [dan] to [bugun]; unknown date -> null, future -> 0. */
fun kunlarSoni(dan: String?, bugun: String): Int? = dan?.let {
    runCatching { java.time.temporal.ChronoUnit.DAYS.between(LocalDate.parse(it.take(10)), LocalDate.parse(bugun)).toInt().coerceAtLeast(0) }.getOrNull()
}

private fun NMatn.kunMatni(k: Int?): String? = when (k) { null -> null; 0 -> invoke("bugundan"); else -> invoke("{n} kundan beri", "n" to k) }
private fun yolOb(yol: String, id: Long?) = if (id != null && id > 0) "$yol?obyekt=$id" else yol

private data class Joy(
    val id: String, val nom: String, val savol: String, val summa: Double?, val ustamasiz: Double?, val qqsBilan: Double?, val soni: Int, val kun: Int?,
    val top: List<NQator>, val topNom: String?, val izohlar: List<String>, val amal: NAmal,
)

fun qotganKorinish(t: NMatn, x: JsonElement?, bugun: String): NKorinish {
    val o = x.okObj()
    val f2 = o.ob("f2siz"); val f3 = o.ob("f3siz"); val tol = o.ob("tolanmagan"); val mat = o.ob("material"); val av = o.ob("avans")
    fun kun(b: JsonObject) = kunlarSoni(b.matn("dan"), bugun)
    fun qator(nom: String, summa: Double?, qqsBilan: Double?, izoh: String?, kun: Int?, yol: String, faqatQqs: Boolean = false) = NQator(
        nom, listOfNotNull(izoh, t.kunMatni(kun)).joinToString(" · ").ifEmpty { null },
        t.pul(summa ?: if (faqatQqs || summa == null) qqsBilan else null) + if (summa == null && qqsBilan != null) " " + t("QQS bilan") else "", yol,
    )

    val f2Top = f2.massiv("top")
    val f2siz = Joy(
        "f2siz", t("Ish bajarilgan, F-2 qilinmagan"), t("Bajarilgan ish tasdiqlangan F-2 ga kirmagan"),
        if (f2.soni("soni") == 0 && f2.soni("nomalum_soni") > 0) null else f2.son("ustamali"), f2.son("ustamasiz"), null, f2.soni("soni"), kun(f2),
        f2Top.map { q -> qator(q.matn("nom").orEmpty(), q.son("ustamali"), null, q.son("qoralama_ustamali")?.takeIf { it != 0.0 }?.let { t("F-2 qoralamasi bor: {pul}", "pul" to t.som(it)) }, kun(q), yolOb("/admin/f2-tayyorlash", q.butun("obyekt_id"))) },
        f2Top.firstOrNull()?.matn("nom"),
        listOfNotNull(
            f2.soni("nomalum_soni").takeIf { it > 0 }?.let { t("{n} ta obyektda summa noma’lum — jamiga kirmadi", "n" to it) },
            f2.soni("narxsiz_qator_soni").takeIf { it > 0 }?.let { t("{n} ta qator narxsiz — haqiqiy summa bundan katta", "n" to it) },
        ),
        NAmal(t("F-2 tayyorlash"), yolOb("/admin/f2-tayyorlash", f2Top.firstOrNull()?.butun("obyekt_id"))),
    )

    val f3Top = f3.massiv("top")
    val f3Soni = f3.soni("soni")
    val f3siz = Joy(
        "f3siz", t("F-2 tasdiqlangan, F-3 berilmagan"), t("Buyurtmachiga hisob va ESF chiqarilmagan"),
        if (f3Soni > 0 && f3.soni("nomalum_soni") >= f3Soni) null else if (f3Soni == 0 && f3.soni("noaniq_soni") > 0) null else f3.son("ustamali"),
        f3.son("ustamasiz"), null, f3Soni, kun(f3),
        f3Top.map { q -> qator(q.matn("nom").orEmpty(), q.son("ustamali"), null, if (q.ha("f3_tayyor")) t("{n} ta akt, F-3 qoralamasi bor", "n" to q.soni("akt_soni")) else t("{n} ta akt", "n" to q.soni("akt_soni")), kun(q), yolOb("/admin/nakopitelniy", q.butun("obyekt_id"))) },
        f3Top.firstOrNull()?.matn("nom"),
        listOfNotNull(
            f3.soni("nomalum_soni").takeIf { it > 0 }?.let { t("{n} ta akt summasi noma’lum — jamiga kirmadi", "n" to it) },
            f3.soni("noaniq_soni").takeIf { it > 0 }?.let { t("{n} ta akt F-3 ga kirganmi — aniqlab bo‘lmaydi: F-3 aktga bog‘lanmagan", "n" to it) },
            f3.soni("esf_yuborilmagan_soni").takeIf { it > 0 }?.let { t("Yana {n} ta F-3 bor, lekin ESF yuborilmagan (summasi keyingi qatorda)", "n" to it) },
        ),
        NAmal(t("F-3 chiqarish"), yolOb("/admin/nakopitelniy", f3Top.firstOrNull()?.butun("obyekt_id"))),
    )

    data class Sh(val nom: String, val qqs: Double?, val siz: Double?, val dan: String?)
    fun shNom(raqam: String?, k: String?) = listOfNotNull(k, raqam?.let { "№ $it" }).joinToString(", ").ifEmpty { t("Shartnoma") }
    val sh = tol.massiv("shartnomalar").map { s ->
        val qqs = s.son("qarz_qqs_bilan"); val foiz = s.son("nds_foiz")
        Sh(shNom(s.matn("raqam"), s.matn("kontragent")), qqs, if (foiz == null || qqs == null) null else qqsAjrat2(qqs, foiz), s.matn("dan"))
    }
    val foizsiz = sh.count { it.siz == null }
    val tolanmagan = Joy(
        "tolanmagan", t("F-3 berilgan, buyurtmachi to‘lamagan"), t("Buyurtmachi qarzi"),
        if (sh.isNotEmpty() && foizsiz == sh.size) null else yigindi2(sh.map { it.siz }), null, yigindi2(sh.map { it.qqs }), tol.soni("soni"), kun(tol),
        sh.take(5).map { qator(it.nom, it.siz, it.qqs, null, kunlarSoni(it.dan, bugun), "/admin/qarzdorlik") },
        sh.firstOrNull()?.nom,
        listOfNotNull(
            foizsiz.takeIf { it > 0 }?.let { t("{n} ta shartnomada QQS foizi noma’lum — QQS siz jamiga kirmadi", "n" to it) },
            tol.soni("nomalum_soni").takeIf { it > 0 }?.let { t("{n} ta F-3 summasi kiritilmagan", "n" to it) },
        ),
        NAmal(t("Qarzni ko‘rish"), "/admin/qarzdorlik"),
    )

    val matTop = mat.massiv("top")
    val material = Joy(
        "material", t("Material olingan, hisobdan chiqarilmagan"), t("Ombordagi qoldiq, haqiqiy kirim narxida"),
        if (mat.soni("soni") > 0 && matTop.all { it.son("summa") == null }) null else mat.son("summa"), null, null, mat.soni("soni"), kun(mat),
        matTop.map { q ->
            val izoh = listOfNotNull(
                "${formatMoney(q.son("qoldiq"), 3).replace(Regex("[,.]?0+$"), "")} ${q.matn("birligi").orEmpty()}".trim(), q.matn("obyekt") ?: t("markaziy ombor"),
                if (q.ha("narxsiz")) t("narxi kiritilmagan") else null,
            ).joinToString(" · ")
            qator(q.matn("nomi").orEmpty(), q.son("summa"), null, izoh, kun(q), yolOb("/admin/m29", q.butun("obyekt_id")))
        },
        matTop.firstOrNull()?.matn("nomi"),
        listOfNotNull(
            mat.soni("nomalum_soni").takeIf { it > 0 }?.let { t("{n} ta materialning narxi kiritilmagan — haqiqiy summa bundan katta", "n" to it) },
            mat.soni("ortiqcha_chiqim_soni").takeIf { it > 0 }?.let { t("{n} ta material kirimdan ko‘p chiqarilgan — ombor yozuvini tekshiring", "n" to it) },
        ),
        NAmal(t("M-29 qilish"), yolOb("/admin/m29", matTop.firstOrNull()?.butun("obyekt_id"))),
    )

    val avTop = av.massiv("top")
    val avSoni = av.soni("soni")
    val avans = Joy(
        "avans", t("Subpudratga avans berilgan, akt yo‘q"), t("To‘langan pulga qabul qilingan ish yo‘q"),
        if (avSoni > 0) null else 0.0, null, av.son("summa_qqs_bilan"), avSoni, kun(av),
        avTop.map { q -> qator(shNom(q.matn("raqam"), q.matn("kontragent")), null, q.son("summa_qqs_bilan"), null, kun(q), "/admin/subpudrat", faqatQqs = true) },
        avTop.firstOrNull()?.let { shNom(it.matn("raqam"), it.matn("kontragent")) },
        listOfNotNull(
            if (avSoni > 0) t("To‘lovda QQS foizi yozilmagan — shuning uchun jamiga qo‘shilmadi") else null,
            av.soni("nomalum_soni").takeIf { it > 0 }?.let { t("{n} ta shartnomada akt summasi noma’lum", "n" to it) },
        ),
        NAmal(t("Akt so‘rash"), "/admin/subpudrat"),
    )

    val joylar = listOf(f2siz, f3siz, tolanmagan, material, avans)
    val buyurtmachida = yigindi2(listOf(f2siz.summa, f3siz.summa, tolanmagan.summa))
    val ozimizda = yigindi2(listOf(material.summa))
    val eng = joylar.take(3).filter { (it.summa ?: 0.0) > 0 }.sortedByDescending { it.summa }.firstOrNull()
    val nomalumBor = joylar.any { it.summa == null && it.id != "avans" } || joylar.any { it.id != "avans" && it.izohlar.isNotEmpty() }
    val avQqs = av.son("summa_qqs_bilan")
    val avansBor = avSoni > 0 && (avQqs ?: 0.0) > 0
    val bosh = if (eng == null && !(ozimizda > 0) && !avansBor) {
        if (nomalumBor) t("Qancha pul qotganini hozircha aytib bo‘lmaydi: ma’lumot yetishmaydi.") else t("Qotib qolgan pul topilmadi.")
    } else if (buyurtmachida > 0) t("Buyurtmachidan hali olinmagan pul: {pul}.", "pul" to t.som(buyurtmachida)) else t("Buyurtmachida qotgan pul topilmadi.")
    val qismlar = listOfNotNull(
        eng?.let { t("Eng ko‘pi: {joy} — {pul}{kim}.", "joy" to it.nom.kichikBosh(), "pul" to t.som(it.summa!!), "kim" to (it.topNom?.let { n -> " ($n)" } ?: "")) },
        if (ozimizda > 0) t("Ombordagi materialda {pul} turibdi.", "pul" to t.som(ozimizda)) else null,
        if (avansBor) t("Subpudratda aktsiz avans: {pul} (QQS bilan).", "pul" to t.som(avQqs!!)) else null,
    )
    val birinchi = eng ?: if (ozimizda > 0) material else if (avansBor) avans else null
    return NKorinish(
        bosh, qismlar.joinToString(" ").ifEmpty { null },
        listOfNotNull(
            if (nomalumBor && (eng != null || ozimizda > 0 || avansBor)) t("Raqamlar to‘liq emas: ba’zi joyda ma’lumot kiritilmagan, haqiqiy summa bundan katta bo‘lishi mumkin.") else null,
            t("Olinmagan pul sotuv narxida, ombor va avans xarajat narxida turadi, shuning uchun ikkalasi qo‘shilmaydi."),
        ),
        birinchi?.let { t("Birinchi ish: {nom}", "nom" to (it.topNom ?: it.nom)) }, birinchi?.amal,
        joylar.map { j ->
            val bosh0 = j.soni == 0 && j.izohlar.isEmpty()
            val faqatQqs = j.summa == null && (j.qqsBilan ?: 0.0) > 0
            NBolim(
                j.nom, j.savol,
                if (bosh0) t("Yo‘q") else t.pul(if (faqatQqs) j.qqsBilan else j.summa),
                if (bosh0) null else listOfNotNull(
                    if (faqatQqs) t("QQS bilan") else if (j.ustamasiz != null) t("ustamali, QQS siz") else t("QQS siz"),
                    if (j.ustamasiz != null && j.summa != null) t("ustamasiz") + " " + t.pul(j.ustamasiz) else null,
                    if (!faqatQqs && j.qqsBilan != null) t("QQS bilan") + " " + t.pul(j.qqsBilan) else null,
                    if (j.soni > 0) t.kunMatni(j.kun)?.let { t("eng eskisi {kun}", "kun" to it) } else null,
                ).joinToString(" · "),
                j.izohlar, j.top, if (j.soni > 0) j.amal else null,
            )
        },
    )
}

// ---------------------------------------------------------------- zarar

private data class Sabab(val nom: String, val summa: Double, val smeta: Double?, val haqiqiy: Double?, val izoh: String?, val amal: NAmal)
private data class Ob(
    val id: Long, val nom: String, val holat: String, val foyda: Double?, val f2: Double?, val xarajat: Double?, val xulosa: String,
    val sabablar: List<Sabab>, val tejam: List<Sabab>, val hujjatsiz: Double?, val amal: NAmal?, val trend: ZararTrend,
)

private fun obyektHisobla(t: NMatn, o: JsonObject): Ob {
    val id = o.butun("obyekt_id") ?: throw ShaklXato()
    val nom = o.matn("nom").orEmpty()
    val xar = o.ob("xarajat"); val xarKesim = xar.ob("kesim"); val foydaO = o.ob("foyda")
    val yetmas = xar["yetishmaydi"].arr()?.mapNotNull { it.str() } ?: throw ShaklXato()
    val oylar = o.massiv("oylar")
    val narx = o.ob("narx_tasiri"); val narxTop = narx.massiv("top")
    val foyda = foydaO.son("ustamali")
    val fakt = o["fakt"].obj(); val kesim = fakt?.get("kesim").obj()
    val f2 = o["f2"].obj()?.son("ustamali")
    val faktUstamali = fakt?.son("ustamali"); val faktUstamasiz = fakt?.son("ustamasiz")

    // The bridge of causes (docs/PUL_VA_ZARAR.md §2): only when every part is known.
    var hujjatsiz: Double? = null
    var turlar: List<Sabab> = emptyList()
    if (foyda != null && kesim != null && faktUstamali != null && faktUstamasiz != null && f2 != null) {
        fun s(n: String) = kesim.son(n) ?: 0.0
        fun c(n: String) = xarKesim.son(n) ?: 0.0
        val smetaBoshqa = ayirma2(faktUstamasiz, yigindi2(listOf(s("chel"), s("mash"), s("mat"), s("ob"), s("subpudrat"))))!!
        val xarYol = "/admin/moliya?tab=foyda"; val omb = "/admin/taminot-nazorat"
        val qimmat = narx.son("summa")?.let { it > 0 } == true
        fun tur(nom: String, smeta: Double, haqiqiy: Double, amal: String, yol: String, izoh: String? = null) =
            Sabab(nom, ayirma2(haqiqiy, smeta)!!, smeta, haqiqiy, izoh, NAmal(amal, yol))
        hujjatsiz = ayirma2(faktUstamali, f2)
        turlar = listOf(
            tur(t("Materialga smetadan ko‘p pul ketdi"), s("mat"), c("МАТ"), t("Kirim narxlarini ko‘rish"), omb,
                if (qimmat) listOfNotNull(t("narx oshgani: {pul}", "pul" to t.som(narx.son("summa")!!)), narxTop.mapNotNull { it.matn("nomi") }.joinToString(", ").ifEmpty { null }).joinToString(" — ") else null),
            tur(t("Ishchi haqi smetadan oshdi"), s("chel"), c("ЧЕЛ"), t("Xarajatni ko‘rish"), xarYol),
            tur(t("Mashina xarajati smetadan oshdi"), s("mash"), c("МАШ"), t("Xarajatni ko‘rish"), xarYol),
            tur(t("Uskuna smetadan qimmat tushdi"), s("ob"), c("ОБ"), t("Kirim narxlarini ko‘rish"), omb),
            tur(t("Subpudratga to‘langan ish"), s("subpudrat"), c("SUB"), t("Subpudratni ko‘rish"), "/admin/subpudrat?obyekt=$id", t("smetada bu ish ishchi, mashina va material ichida turadi")),
            tur(t("Boshqa xarajatlar"), smetaBoshqa, yigindi2(listOf(xarKesim.son("KATSIZ"), xarKesim.son("OTK"))), t("Xarajatni ko‘rish"), xarYol),
        )
    }
    val hujjat = hujjatsiz?.takeIf { it > 0 }?.let { Sabab(t("Ish bajarilgan, F-2 qilinmagan"), it, null, null, t("xarajati bor, daromadi hali yozilmagan"), NAmal(t("F-2 tayyorlash"), "/admin/f2-tayyorlash?obyekt=$id")) }
    val sabablar = (listOfNotNull(hujjat) + turlar.filter { it.summa > 0 }).sortedByDescending { it.summa }.take(3)
    val xarJami = xar.son("jami")
    val hammasi = if (hujjatsiz != null) ayirma2(faktUstamali, xarJami) else null
    val holat = when { foyda == null -> "nomalum"; foyda < 0 -> "zarar"; else -> "foyda" }

    val narxsiz = xar["prixod"].obj()?.son("narxsiz_soni")?.toInt() ?: 0
    var yetishmaydi: String? = null
    var amal: NAmal? = null
    if (holat == "nomalum") {
        val sabab = foydaO.matn("sabab")
        if (sabab == "f2_yoq") { yetishmaydi = t("tasdiqlangan F-2 yo‘q"); amal = NAmal(t("F-2 tayyorlash"), "/admin/f2-tayyorlash?obyekt=$id") }
        else if (sabab == "smeta_yoq") { yetishmaydi = t("smeta summasi yo‘q"); amal = NAmal(t("Smetani ochish"), "/admin/holat/$id") }
        else if (yetmas == listOf("МАТ") && narxsiz > 0) { yetishmaydi = t("{n} ta material kirimining narxi kiritilmagan", "n" to narxsiz); amal = NAmal(t("Narxini kiritish"), "/admin/taminot-nazorat") }
        else {
            val nomlar = yetmas.joinToString(", ") { when (it) { "ЧЕЛ" -> t("ishchi haqi"); "МАШ" -> t("mashina"); "МАТ" -> t("material"); "ОБ" -> t("uskuna"); else -> it } }
            yetishmaydi = if (nomlar.isNotEmpty()) t("xarajati kiritilmagan: {nomlar}", "nomlar" to nomlar) else t("xarajat to‘liq emas")
            amal = NAmal(t("Xarajat kiritish"), "/admin/moliya?tab=foyda")
        }
    } else amal = sabablar.firstOrNull()?.amal

    val xulosa = when {
        holat == "nomalum" -> t("Foydasini hisoblab bo‘lmaydi: {sabab}.", "sabab" to yetishmaydi!!)
        holat == "foyda" -> t("Foydada: {pul}.", "pul" to t.som(foyda!!))
        hammasi != null && hammasi >= 0 && hujjat != null -> t("Hozir {pul} zararda, lekin sababi qog‘ozda: bajarilgan ish F-2 qilinsa zarar yopiladi.", "pul" to t.som(foyda!!))
        sabablar.isNotEmpty() -> t("{pul} zararda. Eng katta sabab: {sabab}.", "pul" to t.som(foyda!!), "sabab" to sabablar[0].nom.kichikBosh())
        else -> t("{pul} zararda. Sababini ajratib bo‘lmaydi: bajarilgan ish kiritilmagan.", "pul" to t.som(foyda!!))
    }
    return Ob(id, nom, holat, foyda, f2, xarJami, xulosa, sabablar, turlar.filter { it.summa < 0 }, hujjatsiz, amal, trendHisobla(oylar, foyda))
}

/** Last three months against the three before them (site `trendHisobla`): [oylar] is the server's month list; unknown months -> "nomalum". */
data class ZararTrend(val holat: String, val oxirgi: Double?, val oldingi: Double?)

fun trendHisobla(oylar: List<JsonObject>, foydaUstamali: Double?): ZararTrend {
    val foyda = oylar.map { ayirma2(it.son("f2_ustamali"), it.son("xarajat")) }
    if (foydaUstamali == null || oylar.size < 6) return ZararTrend("nomalum", null, null)
    val oldingi = yigindi2Qatiy(foyda.subList(foyda.size - 6, foyda.size - 3))
    val oxirgi = yigindi2Qatiy(foyda.takeLast(3))
    if (oldingi == null || oxirgi == null) return ZararTrend("nomalum", oxirgi, oldingi)
    fun harakat(x: List<JsonObject>) = x.any { it.son("f2_ustamali") != 0.0 || it.son("xarajat") != 0.0 }
    val holat = when {
        !harakat(oylar.takeLast(3)) -> "toxtagan"
        !harakat(oylar.subList(oylar.size - 6, oylar.size - 3)) -> "yangi"
        oxirgi < oldingi -> "yomon"
        oxirgi > oldingi -> "yaxshi"
        else -> "birxil"
    }
    return ZararTrend(holat, oxirgi, oldingi)
}

private val TREND_MATNI = mapOf(
    "yomon" to "Oxirgi 3 oyda yomonlashdi", "yaxshi" to "Oxirgi 3 oyda yaxshilandi", "birxil" to "Oxirgi 3 oyda o‘zgarmadi",
    "yangi" to "Oldingi 3 oyda ish bo‘lmagan, solishtirib bo‘lmaydi", "toxtagan" to "Oxirgi 3 oyda F-2 ham, xarajat ham yo‘q",
    "nomalum" to "Yo‘nalishi noma’lum: oylik ma’lumot to‘liq emas",
)

private fun trendQatori(t: NMatn, x: ZararTrend): NQator = NQator(
    t(TREND_MATNI.getValue(x.holat)),
    if (x.oldingi != null && x.oxirgi != null && x.holat != "yangi" && x.holat != "toxtagan") "${t.pul(x.oldingi)} → ${t.pul(x.oxirgi)}" else null,
    ton = when (x.holat) { "yomon", "toxtagan" -> NTon.XAVF; "yaxshi" -> NTon.OK; "nomalum" -> NTon.OGOH; else -> NTon.ODDIY },
)

fun zararKorinish(t: NMatn, x: JsonElement?): NKorinish {
    val tartib = mapOf("zarar" to 0, "nomalum" to 1, "foyda" to 2)
    val obs = x.okObj().massiv("obyektlar").map { obyektHisobla(t, it) }
        .sortedWith(compareBy<Ob> { tartib.getValue(it.holat) }.thenBy { it.foyda ?: 0.0 }.thenBy { it.id })
    val zarar = obs.filter { it.holat == "zarar" }
    val nomalum = obs.count { it.holat == "nomalum" }
    val foydaSoni = obs.size - zarar.size - nomalum
    val zararJami = ayirma2(0.0, yigindi2(zarar.map { it.foyda }))!!
    val bosh = if (zarar.isNotEmpty()) t("{n} ta obyekt zararda, jami {pul}.", "n" to zarar.size, "pul" to t.som(zararJami))
    else if (foydaSoni > 0) { if (nomalum > 0) t("Hisoblab bo‘lgan obyektlar orasida zarardagisi yo‘q.") else t("Zarardagi obyekt yo‘q.") }
    else if (obs.isNotEmpty()) t("Hali hech bir obyektning foydasini hisoblab bo‘lmaydi.") else t("Hali boshlangan obyekt yo‘q.")
    val eng = zarar.firstOrNull()
    val qismlar = listOfNotNull(
        eng?.let { t("Eng kattasi: «{nom}», {pul}{sabab}.", "nom" to it.nom, "pul" to t.som(it.foyda!!), "sabab" to (it.sabablar.firstOrNull()?.let { s -> " — " + s.nom.kichikBosh() } ?: "")) },
        if (nomalum > 0) t("{n} ta obyektda ma’lumot yetishmaydi: ular zararda ham, foydada ham bo‘lishi mumkin.", "n" to nomalum) else null,
    )
    return NKorinish(
        bosh, qismlar.joinToString(" ").ifEmpty { null },
        birinchiMatn = eng?.let { t("Birinchi ish: {nom}", "nom" to it.nom) }, birinchi = eng?.amal,
        bolimlar = obs.map { o ->
            NBolim(
                o.nom, o.xulosa, t.pul(o.foyda),
                listOf("F-2 " + t.pul(o.f2), t("xarajat") + " " + t.pul(o.xarajat)).joinToString(" · "),
                qatorlar = (if (o.holat == "nomalum") emptyList() else listOf(trendQatori(t, o.trend))) + o.sabablar.map { s ->
                    NQator(s.nom, listOfNotNull(if (s.smeta != null) t("smetada") + " " + t.pul(s.smeta) + " · " + t("haqiqatda") + " " + t.pul(s.haqiqiy) else null, s.izoh).joinToString(" · ").ifEmpty { null }, t.pul(s.summa), s.amal.yol, NTon.XAVF)
                } + o.tejam.map { s -> NQator(s.nom, t("smetadan kam"), t.pul(s.summa), s.amal.yol, NTon.OK) },
                amal = o.amal,
            )
        },
    )
}
