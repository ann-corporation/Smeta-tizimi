package uz.anncorp.smeta.core.nazorat

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.formatMoney
import uz.anncorp.smeta.core.data.obj

/*
 * «Ta'minot nazorati» and the F-2 price signal: the numbers come ready from the server (20270219120000: t2_kesh_pul_taminot_v1,
 * t2_kesh_pul_yopilgan_narx_v1, t2_kesh_pul_f2_narx_v1), the same answers the site page shows. Only sentences are built here, nothing is computed.
 * Texts mirror frontend/src/components/taminot-nazorat/matn.ts. Prices are without VAT; unknown is null and drawn as a dash.
 */
internal const val TAMINOT_DAVR = "12"
internal const val TAMINOT_LIMIT = 30

private fun JsonObject.shart(k: String): Double = son(k) ?: throw ShaklXato()
private fun JsonObject.shartSoni(k: String): Int = shart(k).toInt()

/** «23%», «0,4%»: one decimal below ten, like the site. */
internal fun NMatn.foiz(v: Double?, ishora: Boolean = false): String {
    if (v == null) return this("noma’lum")
    val s = if (kotlin.math.abs(v) < 10) formatMoney(v, 1).removeSuffix(",0") else formatMoney(v, 0)
    return (if (ishora && v > 0) "+" else "") + s + "%"
}

private fun NMatn.narx(v: Double?): String = if (v == null) this("noma’lum") else formatMoney(v, 2)

/** Codes this version does not know are skipped (null), never guessed. */
internal fun sababMatni(t: NMatn, s: JsonObject): String? {
    val f = t.foiz(s.son("foiz")?.let { kotlin.math.abs(it) }); val n = s.soni("soni")
    return when (s.matn("kod")) {
        "KAM" -> t("Ma’lumot kam: narxli kirim {n} ta. Xulosa uchun kamida {k} ta kerak.", "n" to n, "k" to 2)
        "OY_BOSHQA" -> s.matn("nom")?.let { t("Oxirgi kirim shu oydagi boshqa ta’minotchilardan {f} qimmat: {nom} {narx} dan bergan.", "f" to f, "nom" to it, "narx" to t.narx(s.son("narx"))) }
            ?: t("Oxirgi kirim shu oydagi boshqa ta’minotchilardan {f} qimmat: {narx} dan berilgan.", "f" to f, "narx" to t.narx(s.son("narx")))
        "MEDIANA" -> t("Oxirgi kirim narxi 12 oylik o‘rta narxdan ham {f} yuqori.", "f" to f)
        "MEDIANA_YOLGIZ" -> t("Oxirgi kirim narxi 12 oylik o‘rta narxdan {f} yuqori, shu oyda solishtirishga boshqa ta’minotchi yo‘q.", "f" to f)
        "OLDINGI_KIRIM" -> t("Narx oldingi kirimga nisbatan {f} oshgan.", "f" to f)
        "BOZOR" -> t("Narx bozor bilan birga ko‘tarilgan: {n} ta ta’minotchining hammasida o‘sish, o‘rtacha {f}.", "n" to n, "f" to f)
        "BOSHQALAR_HAM" -> t("Narx 12 oylik o‘rta narxdan {f} yuqori, lekin shu oyda boshqa ta’minotchilar ham shu atrofda sotgan.", "f" to f)
        "OLDINGI" -> t("Oldingi {n} ta kirim o‘sha oydagi boshqa ta’minotchilardan {f} va undan ko‘p qimmat olingan.", "n" to n, "f" to f)
        "SMETA" -> t("Oxirgi kirim narxi smeta narxidan {f} yuqori.", "f" to f)
        "XATO" -> t("Narx odatdagidan {n} barobar katta — yozishda xato bo‘lishi ham mumkin, hujjatni tekshiring.", "n" to n)
        else -> null
    }
}

private fun taminotchiMatni(t: NMatn, x: JsonObject): String? {
    val f = t.foiz(x.son("ortachaFarq")?.let { kotlin.math.abs(it) })
    return when (x.ob("xulosa").matn("kod")) {
        "MUNTAZAM_QIMMAT" -> t("Muntazam qimmat: {j} ta kirimdan {q} tasi boshqalardan qimmat, o‘rtacha {f}.", "j" to x.soni("solishtirilgan"), "q" to x.soni("qimmatSoni"), "f" to f)
        "BIROZ_QIMMAT" -> t("Boshqalardan biroz qimmat: o‘rtacha {f}.", "f" to f)
        else -> null
    }
}

private val SABABLAR = listOf(
    "nomTopilmadi" to "shu nom bo‘yicha tizimda narx yo‘q (1C dagi nomi boshqacha bo‘lishi mumkin)",
    "sanaUzoq" to "narx bor, lekin kirimdan 3 oydan uzoq",
    "yozilmagan" to "3 oy ichida narx bor, lekin kirimga yozilmagan (ta’minotchi boshqa yoki ikki xil narx)",
    "nomsiz" to "kirimda nom yoki birlik yozilmagan",
)

/** Where the real price came from, in one line. */
private fun asosMatni(t: NMatn, r: JsonObject): String = listOfNotNull(
    if (r.matn("manba") == "kirim") t("Kirim") else t("Faktura"), t.sana(r.matn("sana")), r.matn("taminotchi"), t.narx(r.son("narx")), r.matn("hujjat"),
    if (r.matn("nds") == "nomalum") t("QQS holati noma’lum") else null, if (r.matn("ishonch") == "taxminiy") t("taxminiy") else null,
).joinToString(" · ")

/** [yopilgan] = the closed F-2 check; null when it could not be read (said so, not shown as «no loss»). */
fun taminotKorinish(t: NMatn, x: JsonElement?, yopilgan: JsonElement?): NKorinish {
    val o = x.okObj()
    val ruxsat = o.ha("narxRuxsat"); val jami = o.shartSoni("kirimSoni")
    val narxli = o.shartSoni("narxliSoni") + o.shartSoni("chetda")
    val daraja = o.ob("darajalar"); val ortiqcha = o.ob("ortiqcha"); val sabab = o.ob("sabab")
    val materiallar = o.massiv("materiallar"); val taminotchilar = o.massiv("taminotchilar")
    val shubhali = daraja.soni("shubhali"); val kuzatuv = daraja.soni("kuzatuv")
    val bosh = when {
        jami == 0 -> t("Oxirgi 12 oyda material kirimi yo‘q.")
        !ruxsat -> t("Narxlarni ko‘rishga ruxsatingiz yo‘q — ular «noma’lum» bo‘lib turadi.")
        narxli == 0 -> t("Narx yozilmaguncha tizim hech kimni baholay olmaydi.")
        shubhali > 0 -> t("{n} ta materialning narxi shubhali.", "n" to shubhali)
        kuzatuv > 0 -> t("{n} ta materialning narxini kuzatish kerak.", "n" to kuzatuv)
        daraja.soni("normal") > 0 -> t("Material narxlari odatdagi chegarada.")
        else -> t("Narxli kirim kam, shuning uchun xulosa chiqarib bo‘lmaydi.")
    }
    val narxsiz = SABABLAR.map { (k, matn) -> sabab.soni(k) to matn }.filter { it.first > 0 }
    val belgili = materiallar.filter { it.ob("xulosa").matn("daraja") in setOf("shubhali", "kuzatuv") }
    val qimmat = taminotchilar.mapNotNull { s -> taminotchiMatni(t, s)?.let { s to it } }
    val bolimlar = if (!ruxsat || jami == 0) emptyList() else listOfNotNull(
        NBolim(
            t("Ortiqcha to‘langan (taxmin)"), qiymat = t.pul(ortiqcha.son("summa")),
            qiymatSub = t("Solishtirilgan kirim: {s} ta, kamida {k} ta kerak.", "s" to ortiqcha.soni("solishtirilgan"), "k" to ortiqcha.soni("kerak")),
        ),
        NBolim(
            t("Narxi shubhali materiallar"), qiymat = t("{n} ta", "n" to shubhali + kuzatuv),
            qatorlar = belgili.map { m ->
                val xul = m.ob("xulosa")
                NQator(
                    listOfNotNull(m.matn("nomi"), m.matn("birligi")).joinToString(", "),
                    listOfNotNull(
                        xul.massiv("sabablar").mapNotNull { sababMatni(t, it) }.joinToString(" ").ifEmpty { null },
                        m.son("xavf")?.takeIf { it > 0 }?.let { "${t("xavf ostida")} ${t.pul(it)}" },
                    ).joinToString(" · ").ifEmpty { null },
                    t.pul((m["oxirgi"].obj())?.son("narx")), ton = if (xul.matn("daraja") == "shubhali") NTon.XAVF else NTon.OGOH,
                )
            },
        ).takeIf { shubhali + kuzatuv > 0 },
        NBolim(
            t("Qimmat sotayotgan ta’minotchilar"),
            qatorlar = qimmat.map { (s, matn) -> NQator(s.matn("nom") ?: "—", matn, s.son("ortiqcha")?.let { t.pul(it) }, ton = if (s.ob("xulosa").matn("kod") == "MUNTAZAM_QIMMAT") NTon.XAVF else NTon.OGOH) },
        ).takeIf { qimmat.isNotEmpty() },
        yopilganBolim(t, yopilgan),
        NBolim(
            t("Narxsiz kirimlar"), qiymat = t("{n} ta", "n" to narxsiz.sumOf { it.first }),
            qatorlar = narxsiz.map { (n, matn) -> NQator(t(matn), qiymat = n.toString()) },
        ).takeIf { narxsiz.isNotEmpty() },
    )
    return NKorinish(
        bosh, if (ruxsat && jami > 0) t("{j} ta kirimdan {n} tasida narx bor.", "j" to jami, "n" to narxli) else null,
        listOfNotNull(
            t("Oxirgi 12 oy, butun kompaniya. Narxlar QQS siz."),
            o.soni("nomalum").takeIf { ruxsat && it > 0 }?.let { t("{n} ta narxning QQS holati yozilmagan: ular faqat bir-biri bilan solishtiriladi.", "n" to it) },
            o.soni("chetda").takeIf { ruxsat && it > 0 }?.let { t("QQS holati boshqacha bo‘lgan {n} ta narx solishtirilmadi.", "n" to it) },
            o.soni("taxminiy").takeIf { ruxsat && it > 0 }?.let { t("{n} ta narx taxminiy: o‘z hujjatidan emas, o‘rtacha yoki yaqin oydagi fakturadan olingan.", "n" to it) },
            t("Bu statistik belgi, isbot emas: sifat, yetkazib berish va to‘lov sharti farq qilishi mumkin. Qarordan oldin hujjatni ko‘ring."),
        ),
        birinchi = if (ruxsat && narxli < jami) NAmal(t("Narx kiritish"), TAMINOT_NAZORAT_YOL) else null, bolimlar = bolimlar,
    )
}

private fun yopilganBolim(t: NMatn, x: JsonElement?): NBolim {
    val nom = t("Arzon yopilgan ishlar")
    val o = try { x.okObj().also { if (it["narxBor"] == null) throw ShaklXato(); it.massiv("arzon"); it.shart("tekshirildi"); it.shart("nomalum") } } catch (e: ShaklXato) { null }
        ?: return NBolim(nom, izohlar = listOf(t("Yopilgan aktlarni tekshirib bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring.")))
    if (!o.ha("narxBor")) return NBolim(nom, izohlar = listOf(t("Haqiqiy narx hali yo‘q, shuning uchun yopilgan aktlarni tekshirib bo‘lmaydi. Avval «Narxsiz kirimlar» da narx kiriting.")))
    val zarar = o.son("zarar")
    return NBolim(
        nom,
        if (zarar == null) t("Yopilgan aktlardagi materiallarga mos haqiqiy narx topilmadi.") else if (zarar > 0) t("Arzon yopilgan materiallardan {s} so‘m zarar.", "s" to t.pul(zarar)) else t("Haqiqiy narxdan arzon yopilgan material topilmadi."),
        izohlar = emptyList(), qiymatSub = t("Tekshirildi: {a} ta qator, haqiqiy narxi noma’lum: {b} ta.", "a" to o.soni("tekshirildi"), "b" to o.soni("nomalum")),
        qatorlar = o.massiv("arzon").map { r ->
            NQator(
                listOfNotNull(r.matn("nomi"), r.matn("birligi")).joinToString(", "),
                listOfNotNull(r.matn("akt")?.let { "${t("F-2 №")} $it" }, t("Smeta narxi haqiqiy narxdan {f} past: {s} so‘m zarar.", "f" to t.foiz(r.son("foiz")?.let { -it }), "s" to t.pul(r.son("zarar"))), asosMatni(t, r.ob("real"))).joinToString(" · "),
                r.son("zarar")?.let { "−" + t.pul(it) }, ton = NTon.XAVF,
            )
        },
    )
}

/** The F-2 price warning. It never blocks saving and never changes the act. */
data class F2NarxSignal(val matn: String, val zararBor: Boolean, val qatorlar: List<NQator>, val izoh: String)

/** null = nothing to say (no price, no permission, or nothing was compared): the panel is hidden, like on the site. */
internal fun f2NarxKorinish(t: NMatn, x: JsonElement?): F2NarxSignal? {
    val o = x.okObj()
    val n = o.shartSoni("tekshirildi"); val arzon = o.massiv("arzon")
    if (n == 0) return null
    return F2NarxSignal(
        if (arzon.isEmpty()) t("{n} ta material tekshirildi: smeta narxi kirim narxidan past emas.", "n" to n)
        else t("{n} ta material kirim narxidan arzon yopilyapti: {s} so‘m zarar.", "n" to arzon.size, "s" to t.pul(o.shart("zarar"))),
        arzon.isNotEmpty(),
        arzon.map { r -> NQator(r.matn("nomi") ?: "—", t("Smeta narxi haqiqiy narxdan {f} past: {s} so‘m zarar.", "f" to t.foiz(r.son("foiz")?.let { -it }), "s" to t.pul(r.son("zarar"))) + " · " + asosMatni(t, r.ob("real")), ton = NTon.OGOH) },
        t("Bu ogohlantirish: aktni saqlashga to‘sqinlik qilmaydi va summani o‘zgartirmaydi.") +
            (o.soni("nomalum").takeIf { it > 0 }?.let { " " + t("{n} ta materialning haqiqiy narxi noma’lum.", "n" to it) } ?: ""),
    )
}

/** Signal of one SAVED act (the server reads its rows itself). Any failure hides the signal: it is a hint, not a check the act depends on. */
suspend fun f2NarxSignali(api: BffApi, t: NMatn, kompaniyaId: Long, aktId: Long): F2NarxSignal? {
    val r = api.bff("/api/kesh", "POST", buildJsonObject { put("rpc", "t2_kesh_pul_f2_narx_v1"); put("kompaniya_id", kompaniyaId); put("akt_id", aktId) })
    if (!r.ok) return null
    return try { f2NarxKorinish(t, r.body.obj()?.get("natija")) } catch (e: ShaklXato) { null }
}
