package uz.anncorp.smeta.core.nazorat

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.booleanOrNull
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str
import uz.anncorp.smeta.core.i18n.Lang
import java.time.LocalDate
import java.time.temporal.ChronoUnit

/*
 * The site engineer's HSE morning on the phone (site HR -> «Mehnat muhofazasi», reader `hse_kengaytma_v1`): permits (naryad-dopusk) open
 * today, certificates that have expired or expire within 30 days, PPE past its date, and the simplest write - one PPE issue
 * (`hse_siz_yoz_v1`). Names come from the site catalog (frontend/src/lib/hse/katalog.ts).
 */

/** Catalog entry: Uzbek, Russian, English, and the normative wear period in months (null = until worn out / not set). */
data class HseNom(val kod: String, val uz: String, val ru: String, val en: String, val muddatOy: Int? = null) {
    fun nom(lang: Lang): String = when (lang) { Lang.Ru -> ru; Lang.En -> en; else -> uz }
}

private fun n(kod: String, uz: String, ru: String, en: String, m: Int? = null) = HseNom(kod, uz, ru, en, m)

val ISH_TURI_NOMI: Map<String, HseNom> = listOf(
    n("balandlik", "Balandlikda ishlar", "Работы на высоте", "Work at height"),
    n("olovli", "Olovli ishlar (payvandlash, kesish)", "Огневые работы", "Hot work (welding, cutting)"),
    n("qazish", "Qazish ishlari (transheya, kotlovan)", "Земляные работы", "Excavation"),
    n("yuk_kotarish", "Yuk ko‘tarish ishlari (kran)", "Работы грузоподъёмными кранами", "Lifting operations (crane)"),
    n("yopiq_joy", "Yopiq (berk) makonda ishlar", "Работы в замкнутых пространствах", "Confined space work"),
    n("elektr", "Elektr qurilmalarida ishlar", "Работы в электроустановках", "Electrical work"),
    n("lep_zona", "LEP va kommunikatsiya muhofaza zonasida ishlar", "Работы в охранной зоне ЛЭП и коммуникаций", "Work in power-line protection zone"),
    n("gaz_xavfli", "Gaz xavfli ishlar", "Газоопасные работы", "Gas-hazardous work"),
    n("demontaj", "Demontaj (buzish) ishlari", "Демонтажные работы", "Demolition"),
    n("bosim_sinov", "Bosim ostida sinov (gidro / pnevmo)", "Испытания под давлением", "Pressure testing"),
    n("boshqa", "Boshqa xavfli ish", "Иные работы повышенной опасности", "Other high-risk work"),
).associateBy { it.kod }

val GUVOHNOMA_NOMI: Map<String, HseNom> = listOf(
    n("mm_bilim", "Mehnat muhofazasi bo‘yicha bilim tekshiruvi", "Проверка знаний требований охраны труда", "Safety knowledge check"),
    n("tibbiy", "Tibbiy ko‘rik (davriy)", "Медицинский осмотр (периодический)", "Medical examination"),
    n("elektr_guruh", "Elektr xavfsizligi guruhi", "Группа по электробезопасности", "Electrical safety group"),
    n("balandlik", "Balandlikda ishlashga ruxsat", "Допуск к работам на высоте", "Work at height permit"),
    n("yongin_minimum", "Yong‘in-texnik minimum", "Пожарно-технический минимум", "Fire safety minimum"),
    n("yopiq_makon", "Yopiq makonda ishlashga ruxsat", "Допуск к работам в замкнутых пространствах", "Confined space permit"),
    n("stropalchi", "Stropalchi guvohnomasi", "Удостоверение стропальщика", "Slinger certificate"),
    n("kran_operator", "Kran mashinisti guvohnomasi", "Удостоверение машиниста крана", "Crane operator licence"),
    n("payvandchi", "Payvandchi attestatsiyasi", "Аттестация сварщика", "Welder qualification"),
    n("gaz_kesuvchi", "Gaz bilan kesuvchi guvohnomasi", "Удостоверение газорезчика", "Gas cutter certificate"),
    n("ekskavator", "Ekskavator mashinisti guvohnomasi", "Удостоверение машиниста экскаватора", "Excavator operator licence"),
    n("traktor", "Traktorchi-mashinist guvohnomasi", "Удостоверение тракториста-машиниста", "Tractor operator licence"),
    n("haydovchi", "Haydovchilik guvohnomasi", "Водительское удостоверение", "Driving licence"),
    n("bosim_idish", "Bosim ostidagi idishlar bo‘yicha guvohnoma", "Удостоверение по обслуживанию сосудов под давлением", "Pressure vessel certificate"),
    n("birinchi_yordam", "Birinchi yordam ko‘rsatish o‘qitilgan", "Обучение оказанию первой помощи", "First aid training"),
    n("havoza", "Havoza yig‘uvchi guvohnomasi", "Удостоверение монтажника лесов", "Scaffolder certificate"),
).associateBy { it.kod }

val SIZ_KATALOG: List<HseNom> = listOf(
    n("kaska", "Himoya kaskasi", "Каска защитная", "Safety helmet"),
    n("podshlemnik", "Kaska ostiga isitilgan qalpoq", "Подшлемник утеплённый", "Helmet liner", 24),
    n("kozoynak", "Himoya ko‘zoynagi", "Очки защитные", "Safety glasses"),
    n("shchitok", "Yuz himoya shchitogi", "Щиток защитный лицевой", "Face shield"),
    n("payvand_niqob", "Payvandchi niqobi", "Щиток (маска) сварщика", "Welding mask"),
    n("respirator", "Respirator (filtrlovchi)", "Респиратор фильтрующий", "Respirator"),
    n("protivogaz", "Protivogaz / izolyatsiyalovchi vosita", "Противогаз / СИЗОД изолирующее", "Gas mask"),
    n("naushnik", "Shovqinga qarshi quloqchin", "Наушники противошумные", "Ear muffs"),
    n("quloq_tiqin", "Shovqinga qarshi tiqinlar", "Вкладыши противошумные", "Ear plugs"),
    n("kostyum_ip", "Ish kostyumi (umumiy ifloslanishdan)", "Костюм для защиты от общих производственных загрязнений", "Work suit", 12),
    n("kostyum_payvand", "Payvandchi kostyumi", "Костюм сварщика", "Welder suit", 12),
    n("kostyum_qishki", "Isitilgan qishki kostyum", "Костюм на утепляющей прокладке", "Insulated winter suit", 24),
    n("jilet_signal", "Signal jileti", "Жилет сигнальный повышенной видимости", "Hi-vis vest", 12),
    n("plash", "Suv o‘tkazmaydigan plash", "Плащ непромокаемый", "Rain coat"),
    n("etik_charm", "Himoya tumshug‘li charm botinka", "Ботинки кожаные с защитным подноском", "Safety boots", 12),
    n("etik_rezina", "Rezina etik", "Сапоги резиновые", "Rubber boots", 12),
    n("etik_qishki", "Isitilgan qishki botinka", "Ботинки утеплённые", "Insulated boots", 24),
    n("qolqop_kombi", "Kombinatsiyalangan qo‘lqop (rukavitsa)", "Рукавицы комбинированные", "Combined mittens", 1),
    n("qolqop_polimer", "Polimer qoplamali qo‘lqop", "Перчатки с полимерным покрытием", "Coated gloves", 1),
    n("qolqop_payvand", "Payvandchi qo‘lqopi (kragi)", "Краги сварщика", "Welding gauntlets", 2),
    n("qolqop_dielektrik", "Dielektrik qo‘lqop", "Перчатки диэлектрические", "Dielectric gloves"),
    n("bot_dielektrik", "Dielektrik bot", "Боты диэлектрические", "Dielectric overshoes"),
    n("privyaz", "Saqlovchi kamar (privyaz)", "Привязь страховочная", "Safety harness"),
    n("strop_amort", "Amortizatorli saqlovchi strop", "Строп страховочный с амортизатором", "Lanyard with absorber"),
    n("tizzalik", "Tizzalik", "Наколенники", "Knee pads"),
    n("boshqa", "Boshqa (nomini yozing)", "Иное СИЗ", "Other PPE"),
)

data class HseOdam(val kadrId: Long, val ism: String, val lavozim: String?)
data class HseBugunMalumot(val odamlar: List<HseOdam>, val korinish: NKorinish)

sealed interface HseJavob {
    data class Ok(val v: HseBugunMalumot) : HseJavob
    data class Xato(val matn: String, val yoqilmagan: Boolean = false) : HseJavob
}

private fun qoqmi(s: String?) = s != null && Regex("PGRST202|42883|Could not find the function|does not exist|noma.lum so.rov|ruxsat etilmagan so.rov|FUNKSIYA_YOQ|SERVER_YANGILANMAGAN", RegexOption.IGNORE_CASE).containsMatchIn(s)

/** [natija] is the `natija` of `hse_kengaytma_v1`; a missing list is an error, never «nothing to do». */
fun hseKorinish(t: NMatn, natija: JsonObject): HseBugunMalumot {
    val bugun = natija.matn("bugun") ?: throw ShaklXato()
    val kun = runCatching { LocalDate.parse(bugun) }.getOrNull() ?: throw ShaklXato()
    val obyekt = natija.massiv("obyektlar").associate { (it.butun("id") ?: 0L) to it.matn("nom").orEmpty() }
    val odamlar = natija.massiv("odamlar").map { HseOdam(it.butun("kadr_id") ?: throw ShaklXato(), it.matn("ism") ?: "—", it.matn("lavozim")) }
    val ism = odamlar.associate { it.kadrId to it.ism }
    val yaqin = kun.plusDays(30).toString()

    val ochiq = natija.massiv("naryadlar").filter { it.matn("holat") == "ochiq" }
    val amalda = ochiq.filter { (it.matn("dan") ?: "") <= bugun && (it.matn("gacha") ?: "") >= bugun }
    val otgan = ochiq.filter { (it.matn("gacha") ?: "9999") < bugun }
    fun naryadQatori(x: JsonObject, muddatiOtgan: Boolean): NQator {
        val tur = x.matn("ish_turi")
        return NQator(
            listOfNotNull(x.matn("raqam")?.let { "№ $it" }, x.matn("ish_nomi") ?: ISH_TURI_NOMI[tur]?.nom(t.lang)).joinToString(" ").ifEmpty { "—" },
            listOfNotNull(ISH_TURI_NOMI[tur]?.nom(t.lang), obyekt[x.butun("obyekt_id")], x.matn("ish_joyi"), x.matn("ishlab_chiqaruvchi")).joinToString(" · ").ifEmpty { null },
            if (muddatiOtgan) t("Muddati o‘tgan") else t.sana(x.matn("gacha"))?.let { t("{sana} gacha", "sana" to it) },
            yol = "/admin/hr", ton = if (muddatiOtgan) NTon.XAVF else NTon.ODDIY,
        )
    }

    // The newest live certificate per worker and type (no expiry = the best one), like the site's `oxirgiGuvohnomalar`.
    val guv = natija.massiv("guvohnomalar").filter { !it.ha("bekor") }.groupBy { it.butun("kadr_id") to it.matn("tur") }.values.map { l ->
        l.firstOrNull { it.matn("amal_gacha") == null } ?: l.maxBy { it.matn("amal_gacha")!! }
    }.filter { it.butun("kadr_id") in ism && it.matn("amal_gacha")?.let { d -> d <= yaqin } == true }.sortedBy { it.matn("amal_gacha") }

    val siz = natija.massiv("siz").filter { !it.ha("bekor") }.groupBy { it.butun("kadr_id") to (if (it.matn("kod") == "boshqa") "boshqa:" + it.matn("nom") else it.matn("kod")) }.values
        .map { l -> l.maxWith(compareBy<JsonObject> { it.matn("berildi").orEmpty() }.thenBy { it.butun("id") ?: 0L }) }
        .filter { it.butun("kadr_id") in ism && it.matn("keyingi")?.let { d -> d <= yaqin } == true }.sortedBy { it.matn("keyingi") }

    fun muddat(d: String): Pair<String, NTon> =
        if (d < bugun) t("Muddati o‘tgan") + " " + t.sana(d) to NTon.XAVF
        else t("{n} kun qoldi", "n" to ChronoUnit.DAYS.between(kun, LocalDate.parse(d))) to NTon.OGOH

    val guvOtgan = guv.count { it.matn("amal_gacha")!! < bugun }
    val bosh = if (amalda.isEmpty()) t("Bugun ochiq naryad-dopusk yo‘q.") else t("Bugun {n} ta naryad-dopusk ochiq.", "n" to amalda.size)
    val ikkinchi = listOfNotNull(
        if (otgan.isNotEmpty()) t("{n} ta naryad muddati o‘tgan, lekin yopilmagan.", "n" to otgan.size) else null,
        if (guvOtgan > 0) t("{n} ta guvohnoma muddati o‘tgan.", "n" to guvOtgan) else null,
    ).joinToString(" ").ifEmpty { null }
    fun bolim(nom: String, q: List<NQator>, yoq: String) = NBolim(t(nom), qatorlar = q, qiymatSub = if (q.isEmpty()) t(yoq) else null)
    return HseBugunMalumot(
        odamlar,
        NKorinish(
            bosh, ikkinchi,
            bolimlar = listOf(
                bolim("Naryad-dopusk", otgan.map { naryadQatori(it, true) } + amalda.map { naryadQatori(it, false) }, "Yozuv yo‘q"),
                bolim("Guvohnomalar (30 kun)", guv.map { g ->
                    val (m, ton) = muddat(g.matn("amal_gacha")!!)
                    NQator(ism.getValue(g.butun("kadr_id")!!), GUVOHNOMA_NOMI[g.matn("tur")]?.nom(t.lang) ?: g.matn("tur"), m, ton = ton)
                }, "Muddati tugayotgan guvohnoma yo‘q"),
                bolim("SIZ muddati", siz.map { s ->
                    val (m, ton) = muddat(s.matn("keyingi")!!)
                    NQator(ism.getValue(s.butun("kadr_id")!!), SIZ_KATALOG.firstOrNull { it.kod == s.matn("kod") && it.kod != "boshqa" }?.nom(t.lang) ?: s.matn("nom"), m, ton = ton)
                }, "Muddati tugayotgan SIZ yo‘q"),
            ),
        ),
    )
}

suspend fun hseBugun(api: BffApi, t: NMatn, kompaniyaId: Long): HseJavob {
    val r = api.bff("/api/sb", "POST", buildJsonObject { put("soro", "hse_kengaytma_v1"); put("kompaniya_id", kompaniyaId) })
    val body = r.body.obj()
    val natija = body?.get("natija").obj()
    val ha: (JsonObject?) -> Boolean = { (it?.get("ok") as? JsonPrimitive)?.booleanOrNull == true }
    if (r.ok && ha(body) && ha(natija)) return try { HseJavob.Ok(hseKorinish(t, natija!!)) } catch (e: ShaklXato) { HseJavob.Xato(t("Server javobi kutilgan shaklda emas.")) }
    val xato = listOfNotNull(r.code, body?.get("code").str(), body?.get("error").str(), natija?.get("code").str()).joinToString(" ")
    return when {
        r.status == 0 -> HseJavob.Xato(t("Internet yo‘q — qayta urinib ko‘ring."))
        qoqmi(xato) || r.status == 501 -> HseJavob.Xato(t("Bu bo‘lim serverda hali yoqilmagan."), yoqilmagan = true)
        r.status == 401 -> HseJavob.Xato(t("Sessiya tugagan. Qaytadan kiring."))
        r.status == 403 || xato.contains("PERMISSION_DENIED") || xato.contains("42501") -> HseJavob.Xato(t("Bu bo‘limni ko‘rish uchun ruxsatingiz yo‘q."))
        r.ok -> HseJavob.Xato(t("Server javobi kutilgan shaklda emas."))
        else -> HseJavob.Xato(t("Hisobni o‘qib bo‘lmadi."))
    }
}

/** One PPE item handed to one worker today. The card name is Russian for catalog items, like the site. */
fun sizYozBody(kompaniyaId: Long, operationId: String, kadrId: Long, sana: String, kod: String, boshqaNom: String?, olcham: String?, soni: Int, imzo: Boolean): JsonObject = buildJsonObject {
    val k = SIZ_KATALOG.first { it.kod == kod }
    put("amal", "hse_siz_yoz_v1"); put("kompaniya_id", kompaniyaId); put("operation_id", operationId)
    put("kadr_id", kadrId); put("berildi", sana); put("imzo", imzo)
    putJsonArray("qatorlar") {
        addJsonObject {
            put("kod", kod); put("nom", if (kod == "boshqa") boshqaNom?.trim() else k.ru)
            put("olcham", olcham?.trim()?.takeIf { it.isNotEmpty() }); put("soni", soni); put("muddat_oy", k.muddatOy)
        }
    }
}

/** null = the card was written; otherwise the message to show (the form keeps its input). */
suspend fun sizYoz(api: BffApi, t: NMatn, body: JsonObject): String? {
    val r = api.bff("/api/sb-yoz", "POST", body)
    val o = r.body.obj()
    if (r.ok && (o?.get("ok") as? JsonPrimitive)?.booleanOrNull == true && o["code"].str() == null) return null
    val xato = listOfNotNull(r.code, o?.get("code").str(), o?.get("error").str()).joinToString(" ")
    return when {
        r.status == 0 -> t("Internet yo‘q — qayta urinib ko‘ring.")
        qoqmi(xato) -> t("Bu bo‘lim serverda hali yoqilmagan.")
        r.status == 403 || xato.contains("PERMISSION_DENIED") || xato.contains("42501") -> t("Bu amal uchun huquqingiz yo‘q.")
        else -> t("Saqlanmadi. Qayta urinib ko‘ring.")
    }
}
