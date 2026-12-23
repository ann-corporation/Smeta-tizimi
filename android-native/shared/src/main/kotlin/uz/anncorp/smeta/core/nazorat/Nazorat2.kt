package uz.anncorp.smeta.core.nazorat

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import uz.anncorp.smeta.core.data.arr
import uz.anncorp.smeta.core.data.formatMoney
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str
import uz.anncorp.smeta.core.fakt.ayirma2
import uz.anncorp.smeta.core.fakt.qqsAjrat2
import uz.anncorp.smeta.core.fakt.yigindi2
import java.time.LocalDate
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.roundToLong

/* «Kim kechiktiryapti», «Material: smeta va haqiqat», «Bu oy nima kerak» — port of frontend/src/lib/nazorat-2 (docs/NAZORAT_2.md). */

// ---------------------------------------------------------------- kim kechiktiryapti

private class Bosqich(val nom: String, val amal: String, val yol: String, val obyektli: Boolean = false)

private val BOSQICHLAR: Map<String, Bosqich> = linkedMapOf(
    "topshiriq" to Bosqich("Topshiriq bajarilmagan", "Topshiriqni ochish", "/admin/topshiriqlar"),
    "topshiriq_qabul" to Bosqich("Bajarilgan topshiriq qabul qilinmagan", "Topshiriqni ochish", "/admin/topshiriqlar"),
    "murojaat" to Bosqich("Murojaatga javob berilmagan", "Murojaatni ochish", "/admin/murojaatlar"),
    "imzo" to Bosqich("Hujjat imzolanmagan", "Hujjatni ochish", "/admin/hujjat-aylanish"),
    "taqdim" to Bosqich("Yuborilgan hujjat ko‘rib chiqilmagan", "Hujjatni ochish", "/admin/murojaatlar"),
    "m29" to Bosqich("M-29 tasdiqlanmagan", "M-29 ni ochish", "/admin/m29", true),
    "f2_tasdiq" to Bosqich("F-2 tasdiqlanmagan", "F-2 ni ochish", "/admin/f2-tayyorlash", true),
    "zayavka_tasdiq" to Bosqich("Zayavka tasdiqlanmagan", "Zayavkani ochish", "/admin/xarid"),
    "xarid" to Bosqich("Zayavka bo‘yicha xarid qilinmagan", "Zayavkani ochish", "/admin/xarid"),
    "yetkazish" to Bosqich("Olingan material kelmagan", "Xaridni ochish", "/admin/xarid"),
    "yetkazuvchi_tolov" to Bosqich("Kelgan materialga to‘lanmagan", "Xaridni ochish", "/admin/xarid"),
    "f2_yoq" to Bosqich("Ish bajarilgan, F-2 qilinmagan", "F-2 tayyorlash", "/admin/f2-tayyorlash", true),
    "f3_yoq" to Bosqich("F-2 tasdiqlangan, F-3 berilmagan", "F-3 chiqarish", "/admin/nakopitelniy", true),
    "buyurtmachi_tolov" to Bosqich("F-3 berilgan, buyurtmachi to‘lamagan", "Qarzni ko‘rish", "/admin/qarzdorlik"),
)

private val ROLLAR = mapOf(
    "pto" to "PTO", "bugalter" to "Buxgalter", "taminot" to "Ta’minot bo‘limi", "f2_tekshiruvchi" to "F-2 ni tekshiruvchi",
    "f2_tasdiqlovchi" to "F-2 ni tasdiqlovchi", "zayavka_tasdiqlovchi" to "Zayavkani tasdiqlovchi",
)

fun kechikishKorinish(t: NMatn, x: JsonElement?): NKorinish {
    val o = x.okObj()
    val jami = o.ob("jami"); val normalar = o.ob("normalar")
    val kimlarXom = o.massiv("kimlar")

    data class Kim(val nom: String, val tur: String?, val kechikkan: Int, val ochiq: Int, val sanasiz: Int, val engKun: Int, val ishlar: List<NQator>, val birinchiIsh: String?, val birinchiAmal: NAmal?)

    val kimlar = kimlarXom.map { k ->
        val tur = k.matn("kim_tur") ?: "noaniq"; val kim = k.matn("kim")
        val nom = if (tur == "noaniq" || kim == null) t("Javobgar yozilmagan") else if (tur == "rol") ROLLAR[kim]?.let { t(it) } ?: kim else kim
        val ishlar = k.massiv("ishlar").mapNotNull { i ->
            val b = BOSQICHLAR[i.matn("bosqich")] ?: return@mapNotNull null
            val kech = i.son("kech")?.toInt()
            if (kech != null && kech <= 0) return@mapNotNull null
            val bosqich = t(b.nom)
            val ishNom = i.matn("nom") ?: bosqich
            val ob = i.matn("obyekt")?.takeIf { it != ishNom }
            val oid = i.butun("obyekt_id")
            val yol = if (b.obyektli && oid != null && oid > 0) "${b.yol}?obyekt=$oid" else b.yol
            val summa = i.son("summa"); val qqs = i.son("summa_qqs_bilan")
            Triple(
                NQator(
                    ishNom, listOfNotNull(bosqich.takeIf { it != ishNom }, ob, kech?.let { t("{n} kun", "n" to it) }).joinToString(" · ").ifEmpty { null },
                    if (summa != null) t.pul(summa) else qqs?.let { t.pul(it) + " " + t("QQS bilan") }, yol, if (kech != null) NTon.XAVF else NTon.ODDIY,
                ),
                if (ishNom == bosqich) ishNom else "$bosqich — $ishNom", NAmal(t(b.amal), yol),
            )
        }
        Kim(nom, when (tur) { "rol" -> t("ism tizimda yozilmagan"); "kompaniya" -> t("tashkilot"); else -> null },
            k.soni("kechikkan"), k.soni("ochiq"), k.soni("sanasiz"), k.soni("eng_kun"), ishlar.map { it.first }, ishlar.firstOrNull()?.second, ishlar.firstOrNull()?.third)
    }
    val eng = kimlar.firstOrNull()?.takeIf { it.kechikkan > 0 }
    val kechikkan = jami.soni("kechikkan"); val sanasiz = jami.soni("sanasiz"); val ochiq = jami.soni("ochiq")
    val bosh = if (kechikkan > 0) t("{k} ta ish kechikyapti, {n} ta odam yoki tomonda.", "k" to kechikkan, "n" to jami.soni("kim_soni"))
    else if (sanasiz > 0) t("Kechikkan ish topilmadi, lekin ba’zi ishda sana yozilmagan.")
    else if (ochiq > 0) t("Hech kim kechiktirmayapti: {n} ta ochiq ishning hammasi vaqtida.", "n" to ochiq) else t("Ochiq ish yo‘q.")
    return NKorinish(
        bosh, if (eng != null && eng.birinchiIsh != null) t("Eng uzoq: {kim}, {n} kun. {ish}.", "kim" to eng.nom, "n" to eng.engKun, "ish" to eng.birinchiIsh) else null,
        listOfNotNull(
            sanasiz.takeIf { it > 0 }?.let { t("{n} ta ishda sana yo‘q — kechikkanini bilib bo‘lmaydi", "n" to it) },
            o.soni("f2_yoq_qolgan").takeIf { it > 0 }?.let { t("Yana {n} ta obyektda F-2 qilinmagan ish bor (summasi kichikroq), kechikkani bu yerda tekshirilmadi", "n" to it) },
            o.soni("f2_nomalum").takeIf { it > 0 }?.let { t("{n} ta obyektda bajarilgan ish summasi noma’lum — F-2 kechikkani aniqlanmadi", "n" to it) },
            if (kimlarXom.size >= 60) t("Eng ko‘p kechiktirgan 60 tasi ko‘rsatildi") else null,
        ),
        eng?.takeIf { it.birinchiAmal != null }?.let { t("Birinchi ish: {nom}", "nom" to it.nom) }, eng?.birinchiAmal,
        kimlar.map { k ->
            NBolim(
                k.nom, k.tur, t("{n} ta kechikkan", "n" to k.kechikkan),
                listOf(t("{n} ta ochiq", "n" to k.ochiq), t("eng uzoq {n} kun", "n" to k.engKun)).joinToString(" · "), qatorlar = k.ishlar,
            )
        } + listOfNotNull(
            BOSQICHLAR.entries.mapNotNull { (kod, b) -> normalar.son(kod)?.let { NQator(t(b.nom), qiymat = t("{n} kun", "n" to it.toInt())) } }
                .takeIf { it.isNotEmpty() }?.let { NBolim(t("Qancha kundan keyin kechikkan hisoblanadi"), qatorlar = it) },
        ),
    )
}

// ---------------------------------------------------------------- material

private class Farq(val id: String, val nom: String, val savol: String, val asos: String, val haqiqiy: String)

private val FARQLAR = listOf(
    Farq("ortiq_sarf", "Normadan ko‘p sarflangan", "Bajarilgan ishga norma bo‘yicha ketishi kerak bo‘lgandan ko‘p hisobdan chiqarilgan", "norma", "hisobdan chiqarilgan"),
    Farq("ortiq_olingan", "Smetadan ko‘p olingan", "Obyektga butun smetadagidan ko‘p material kelgan", "smetada", "omborga kelgan"),
    Farq("kam_sarf", "Ish bajarilgan, material to‘liq chiqarilmagan", "M-29 qilinmagan yoki material kam ishlatilgan", "norma", "hisobdan chiqarilgan"),
    Farq("faktsiz", "Material chiqarilgan, bajarilgan ish yozilmagan", "Fakt kiritilmaguncha ortiqcha yoki joyida ekanini aytib bo‘lmaydi", "norma", "hisobdan chiqarilgan"),
)

fun materialKorinish(t: NMatn, x: JsonElement?): NKorinish {
    val o = x.okObj()
    val q = o.ob("qamrov"); val royxat = o.ob("royxat")
    val r = FARQLAR.associate { f -> f.id to royxat.ob(f.id).also { it.massiv("top") } }
    fun summa(id: String) = r.getValue(id).son("summa")
    fun birinchiOb(id: String) = r.getValue(id).massiv("top").firstOrNull()
    fun m29(id: String) = birinchiOb(id)?.butun("obyekt_id")?.let { "/admin/m29?obyekt=$it" } ?: "/admin/m29"

    data class Nomzod(val summa: Double?, val matn: String, val kim: String?, val amal: NAmal)
    fun nomzod(id: String, matn: String, amal: String, yol: String) =
        summa(id)?.takeIf { it > 0 }?.let { Nomzod(it, t(matn, "pul" to t.som(it)), birinchiOb(id)?.matn("nomi"), NAmal(t(amal), yol)) }
    val tartib = listOfNotNull(
        nomzod("ortiq_sarf", "Material normadan ko‘p sarflangan: {pul}.", "M-29 ni tekshirish", m29("ortiq_sarf")),
        nomzod("ortiq_olingan", "Material smetadan ko‘p olingan: {pul}.", "Xaridni ko‘rish", "/admin/xarid"),
        nomzod("kam_sarf", "Ishlatilgan material hisobdan chiqarilmagan: {pul}.", "M-29 qilish", m29("kam_sarf")),
    ).sortedByDescending { it.summa }
    val farqBor = r.values.any { it.soni("soni") > 0 }
    val bosh = tartib.firstOrNull()?.matn
        ?: if (q.soni("solishtirildi") == 0) t("Solishtirib bo‘lmadi: smetadagi materiallarga mos ombor yozuvi yo‘q.")
        else if (farqBor) t("Miqdorda farq bor, lekin narxi kiritilmagan — summasi noma’lum.") else t("Material smeta va normaga mos: katta farq topilmadi.")
    fun miqdor(v: Double?) = formatMoney(v, 3).replace(Regex("[,.]?0+$"), "")
    return NKorinish(
        bosh, tartib.drop(1).joinToString(" ") { it.matn }.ifEmpty { null },
        listOfNotNull(
            // The "F-2 closed cheaper than the real price" part needs the site's Ta'minot nazorati matching, which the apps do not have.
            t("F-2 da arzon yopilgan qatorlar bu yerda tekshirilmaydi — saytdagi Ta’minot nazoratida ko‘ring"),
            q.soni("narxsiz_kirim_soni").takeIf { it > 0 }?.let { t("{n} ta kirimda narx yo‘q — summalar haqiqiydan kam", "n" to it) },
            q.soni("kirimsiz_soni").takeIf { it > 0 }?.let { t("{n} ta materialda ish bajarilgan, lekin ombor kirimi yozilmagan", "n" to it) },
            q.soni("topilmadi_soni").takeIf { it > 0 }?.let { t("{n} ta olingan material smetada shu nom bilan topilmadi", "n" to it) },
            q.soni("birlik_boshqa_soni").takeIf { it > 0 }?.let { t("{n} ta materialning birligi smetadagidan boshqa — solishtirilmadi", "n" to it) },
        ),
        tartib.firstOrNull()?.let { t("Birinchi ish: {nom}", "nom" to it.kim.orEmpty()) }, tartib.firstOrNull()?.amal,
        FARQLAR.map { f ->
            val b = r.getValue(f.id)
            val soni = b.soni("soni")
            NBolim(
                t(f.nom), t(f.savol), if (soni == 0) t("Yo‘q") else t.pul(b.son("summa")),
                if (soni == 0) null else listOfNotNull(t("{n} ta", "n" to soni), b.soni("narxsiz_soni").takeIf { it > 0 }?.let { t("{n} tasining narxi noma’lum — summaga kirmadi", "n" to it) }).joinToString(" · "),
                qatorlar = b.massiv("top").map { i ->
                    val birlik = i.matn("birligi").orEmpty()
                    NQator(
                        i.matn("nomi") ?: "—",
                        // Figures first: the two-line row clips its tail, and the tail must be the object name, not the actual amount.
                        listOfNotNull("${t(f.asos)} ${miqdor(i.son("asos"))} $birlik".trim(), "${t(f.haqiqiy)} ${miqdor(i.son("haqiqiy"))} $birlik".trim(), i.matn("obyekt")).joinToString(" · "),
                        t.pul(i.son("summa")), i.butun("obyekt_id")?.let { "/admin/m29?obyekt=$it" } ?: "/admin/m29",
                    )
                },
            )
        },
    )
}

// ---------------------------------------------------------------- bu oy nima kerak

/** Calendar of lib/grafik/reja.ts: epoch day number, Sunday is off. */
private fun kunRaqami(iso: String): Long = LocalDate.parse(iso.take(10)).toEpochDay()
private fun yakshanbami(n: Long) = Math.floorMod(n + 4, 7L) == 0L
internal fun ishKunlari(a: Long, b: Long): Long = if (b < a) 0 else b - a + 1 - (Math.floorDiv(b + 4, 7L) - Math.floorDiv(a + 3, 7L))
private fun ishKunQosh(n: Long, k: Long): Long {
    var m = n + floor(k / 6.0).toLong() * 7
    var r = k % 6
    while (r > 0) { m += 1; if (!yakshanbami(m)) r -= 1 }
    return m
}
fun oyOxiri(bugun: String): String = LocalDate.parse(bugun.take(10)).let { it.withDayOfMonth(it.lengthOfMonth()).toString() }

data class OyUlush(
    val ulush: Map<String, Double>, val kech: List<Long>, val grafiksizRazdel: Int, val grafiksizObyekt: List<Pair<Long, String>>,
    val obyektSoni: Int, val oqilmadi: Int,
)

private fun sanaMi(v: String?): String? = v?.takeIf { Regex("^\\d{4}-\\d{2}-\\d{2}").containsMatchIn(it) }?.take(10)

/**
 * Share of every section's remaining work that falls before the end of this month. Placement = `grafikHisobla` step 1 of the site
 * (sequential by `tartib`, 10 people x 8 h default, override wins, Sunday off). No money here.
 */
fun oyUlushlari(x: JsonElement?, bugun: String): OyUlush {
    val o = x.okObj()
    val obyektlar = o["obyektlar"].arr() ?: throw ShaklXato()
    val ulush = LinkedHashMap<String, Double>()
    val kech = ArrayList<Long>()
    var grafiksiz = 0
    val grafiksizOb = ArrayList<Pair<Long, String>>()
    var oqilmadi = o.soni("qolgan_soni")
    val d = kunRaqami(bugun); val oxir = kunRaqami(oyOxiri(bugun))
    for (xom in obyektlar) {
        val m = xom.obj()
        val ob = m?.get("obyekt").obj()
        val oid = ob?.get("id").num()?.toLong()
        if (m == null || ob == null || oid == null || (m["ok"] as? kotlinx.serialization.json.JsonPrimitive)?.content != "true" || sanaMi(m["bugun"].str()) == null) { oqilmadi += 1; continue }
        val soz = m["sozlama"].arr().orEmpty().mapNotNull { it.obj() }.associateBy { it["razdel_id"].num()?.toLong() ?: 0L }
        val obS = soz[0L]
        val brigada = obS?.get("brigada").num() ?: 10.0
        val smena = obS?.get("smena_soat").num() ?: 8.0
        var kursor: Long? = (sanaMi(obS?.get("boshlanish_sana").str()) ?: sanaMi(m["shartnoma_sana"].str()))?.let(::kunRaqami)
        val rows = m["razdellar"].arr().orEmpty().mapNotNull { it.obj() }.filter { (it["id"].num() ?: 0.0) > 0 }
            .sortedWith(compareBy<JsonObject>({ it["tartib"].num() ?: 0.0 }, { it["id"].num() }))
        var yoq = 0
        for (r in rows) {
            val id = r["id"].num()!!.toLong()
            val chel = r["chel_soat"].num() ?: 0.0
            if (!(chel > 0)) { if ((r["summa"].num() ?: 0.0) > 0) yoq += 1; continue }
            val s = soz[id]
            val kun = (s?.get("kun").num() ?: maxOf(1.0, ceil(chel / ((s?.get("brigada").num() ?: brigada) * (s?.get("smena_soat").num() ?: smena))))).toLong()
            val start = sanaMi(s?.get("boshlanish_sana").str())?.let(::kunRaqami) ?: kursor
            if (start == null) { yoq += 1; continue }
            val boshN = if (yakshanbami(start)) start + 1 else start
            val tugash = ishKunQosh(boshN, kun - 1)
            kursor = tugash + 1
            if (tugash < d) { ulush[id.toString()] = 1.0; kech.add(id); continue }
            val bosh = maxOf(boshN, d)
            if (bosh > oxir) continue
            val hammasi = ishKunlari(bosh, tugash)
            ulush[id.toString()] = if (hammasi <= 0) 1.0 else (ishKunlari(bosh, minOf(tugash, oxir)).toDouble() / hammasi * 1e4).roundToLong() / 1e4
        }
        if (yoq > 0) { grafiksiz += yoq; grafiksizOb.add(oid to (ob["nom"].str().orEmpty())) }
    }
    return OyUlush(ulush, kech, grafiksiz, grafiksizOb, obyektlar.size, oqilmadi)
}

/** Customer debt without VAT from the «Pul qayerda qotgan» answer. null = unreadable or no contract has a VAT rate. Second value = contracts without a rate. */
internal fun kutilganPul(q: JsonElement?): Pair<Double?, Int> {
    if (q == null) return null to 0
    val sh = q.okObj().ob("tolanmagan").massiv("shartnomalar")
    val xs = sh.map { s -> val qqs = s.son("qarz_qqs_bilan"); val f = s.son("nds_foiz"); if (qqs == null || f == null) null else qqsAjrat2(qqs, f) }
    val foizsiz = xs.count { it == null }
    return (if (xs.isNotEmpty() && foizsiz == xs.size) null else yigindi2(xs)) to foizsiz
}

fun oyKorinish(t: NMatn, x: JsonElement?, u: OyUlush, qotgan: JsonElement?): NKorinish {
    val o = x.okObj()
    val mat = o.ob("material"); val top = mat.massiv("top")
    val ish = o.ob("ish_haqi"); val mash = o.ob("mashina"); val qarz = o.ob("yetkazuvchi_qarz")
    data class Bolak(val nom: String, val izoh: String, val summa: Double?, val narxsiz: Int)
    val bolaklar = listOf(
        Bolak(t("Material olish"), t("Ombordagi va yo‘ldagi material ayrilgan"), mat.son("summa"), mat.soni("narxsiz_soni")),
        Bolak(t("Ish haqi"), t("Smeta narxida"), ish.son("summa"), ish.soni("narxsiz_soni")),
        Bolak(t("Texnika"), t("Smeta narxida"), mash.son("summa"), mash.soni("narxsiz_soni")),
        Bolak(t("Yetkazuvchilarga qarz"), t("Olingan, to‘lanmagan xarid"), qarz.son("summa"), qarz.soni("narxsiz_soni")),
    )
    val rejaBor = u.ulush.isNotEmpty()
    val kerak = if (!rejaBor || bolaklar.all { it.summa == null }) null else yigindi2(bolaklar.map { it.summa })
    val (kutilgan, foizsiz) = kutilganPul(qotgan)
    val toliq = u.grafiksizRazdel == 0 && u.oqilmadi == 0 && o.soni("katsiz_soni") == 0 && bolaklar.all { it.summa != null && it.narxsiz == 0 }
    val farq = if (foizsiz > 0) null else ayirma2(kerak, kutilgan)
    val yetmaydi = farq?.let { maxOf(it, 0.0) }
    val bosh = if (!rejaBor) { if (u.grafiksizRazdel > 0) t("Shu oyga nima kerakligini aytib bo‘lmaydi: ishlarning grafigi yo‘q.") else t("Shu oyga rejalangan ish yo‘q.") }
    else if (kerak == null) t("Shu oyda ish bor, lekin narxlar yo‘q — qancha pul kerakligi noma’lum.")
    else if (toliq) t("Shu oy oxirigacha {pul} kerak.", "pul" to t.som(kerak)) else t("Shu oy oxirigacha kamida {pul} kerak.", "pul" to t.som(kerak))
    val ikkinchi = if (kerak == null || kerak == 0.0) null
    else if (kutilgan == null || foizsiz > 0) t("Buyurtmachi qarzi noma’lum, shuning uchun pul yetish-yetmasligini aytib bo‘lmaydi.")
    else if (kutilgan == 0.0) t("Buyurtmachidan kutilayotgan pul yo‘q: hammasini o‘z hisobingizdan topish kerak.")
    else if ((yetmaydi ?: 0.0) > 0) t("Buyurtmachi qarzini ({qarz}) to‘liq to‘lasa ham {pul} yetmaydi.", "qarz" to t.som(kutilgan), "pul" to t.som(yetmaydi!!))
    else if (toliq) t("Buyurtmachi qarzini ({qarz}) to‘lasa yetadi.", "qarz" to t.som(kutilgan))
    else t("Hisoblangan qismiga buyurtmachi qarzi ({qarz}) yetadi, lekin hisob to‘liq emas.", "qarz" to t.som(kutilgan))
    val (birMatn, birAmal) = when {
        !rejaBor -> {
            val g = u.grafiksizObyekt.firstOrNull()
            (g?.second ?: t("Grafik")) to NAmal(t("Grafikni ochish"), g?.let { "/admin/grafik?obyekt=${it.first}" } ?: "/admin/grafik")
        }
        (yetmaydi ?: 0.0) > 0 && (kutilgan ?: 0.0) > 0 -> t("buyurtmachi qarzi") to NAmal(t("Qarzni ko‘rish"), "/admin/qarzdorlik")
        top.isNotEmpty() -> (top[0].matn("nomi") ?: t("Material olish")) to NAmal(t("Xarid qilish"), "/admin/xarid")
        else -> null to null
    }
    fun miqdor(v: Double?) = formatMoney(v, 3).replace(Regex("[,.]?0+$"), "")
    return NKorinish(
        bosh, ikkinchi,
        listOfNotNull(
            if (u.grafiksizRazdel > 0 && rejaBor) t("{n} ta bo‘limning grafigi yo‘q — hisobga kirmadi, haqiqiy ehtiyoj bundan katta", "n" to u.grafiksizRazdel) else null,
            u.oqilmadi.takeIf { it > 0 }?.let { t("{n} ta obyekt grafigi o‘qilmadi", "n" to it) },
            mat.soni("smeta_narxli_soni").takeIf { it > 0 }?.let { t("{n} ta materialning haqiqiy narxi yo‘q — smeta narxi olindi", "n" to it) },
            mat.soni("nds_nomalum_soni").takeIf { it > 0 }?.let { t("{n} ta narxda QQS bor-yo‘qligi yozilmagan", "n" to it) },
            o.soni("katsiz_soni").takeIf { it > 0 }?.let { t("{n} ta qatorning turi noma’lum — hisobga kirmadi", "n" to it) },
            foizsiz.takeIf { it > 0 }?.let { t("{n} ta shartnomada QQS foizi noma’lum — QQS siz jamiga kirmadi", "n" to it) },
        ),
        birMatn?.let { t("Birinchi ish: {nom}", "nom" to it) }, birAmal,
        bolaklar.map { b ->
            NBolim(b.nom, b.izoh, t.pul(b.summa), b.narxsiz.takeIf { it > 0 }?.let { t("{n} tasining narxi noma’lum — summaga kirmadi", "n" to it) })
        } + listOfNotNull(
            top.takeIf { it.isNotEmpty() }?.let {
                NBolim(t("Olinadigan material"), qatorlar = it.map { m ->
                    NQator(m.matn("nomi") ?: "—", "${t("olish")} ${miqdor(m.son("olish"))} ${m.matn("birligi").orEmpty()}".trim(), t.pul(m.son("summa")), "/admin/xarid", if (m.ha("kech")) NTon.XAVF else NTon.ODDIY)
                })
            },
        ),
    )
}
