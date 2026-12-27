package uz.anncorp.qurai.ui.kabinet

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import uz.anncorp.qurai.ui.hujjat.DiskJoy
import uz.anncorp.qurai.ui.hujjat.HujjatSpec
import uz.anncorp.qurai.ui.hujjat.HujjatTavsif
import uz.anncorp.qurai.ui.hujjat.HujjatTavsif.formula
import uz.anncorp.qurai.ui.hujjat.HujjatTavsif.q
import uz.anncorp.qurai.ui.hujjat.ddmmyyyy
import uz.anncorp.qurai.ui.hujjat.hujjatFaylNomi
import uz.anncorp.qurai.ui.hujjat.nullJami
import uz.anncorp.qurai.ui.hujjat.yaxlit2Sayt

/*
 * Bitim kabinetlarining Excel hujjatlari (Windows + Android bitta kod): texnadzor tekshiruvlar jurnali va buyurtmachi oylik hisoboti.
 * Tarkib (ustunlar, sarlavhalar, formulalar, ИТОГО, fayl nomi, token kaliti, Disk joyi) saytdagi yasovchilar bilan AYNAN bir xil:
 *   • `kunlikJurnalXlsx` (frontend/src/lib/nazorat/tekshiruv.ts)         -> [NazoratJurnal]
 *   • `zakazchikOylikHisobot` (frontend/src/lib/zakazchik-hisobot.ts)    -> [ZakazchikHisobot]
 * Bu yerda HECH NARSA qayta hisoblanmaydi: qiymatlar serverdan kelganicha; noma'lum (null) — bo'sh katak (0 emas). Faqat saytdagi ИТОГО (ma'lum qiymatlar yig'indisi) o'zi.
 */

/** Saytdagi `kun()`: `YYYY-MM-DD...` -> `dd.MM.yyyy`. */
internal fun kbKunMatn(s: String): String = s.take(10).split('-').reversed().joinToString(".")

object NazoratJurnal {
    const val HUJJAT = "ZHURNAL_PROVEROK"

    /** (sarlavha, kenglik, tur) — saytdagi `JURNAL_USTUN`. */
    val USTUNLAR: List<Triple<String, Double, String>> = listOf(
        Triple("№ п/п", 6.0, "tartib"), Triple("Дата", 11.0, "birlik"), Triple("Объект", 26.0, "matn"), Triple("Вид работ", 24.0, "matn"), Triple("Место (ось, этаж)", 18.0, "matn"),
        Triple("Проверено пунктов", 11.0, "birlik"), Triple("Результат", 22.0, "matn"), Triple("Замечания (пункты с отклонением)", 46.0, "matn"), Triple("Предписаний выдано", 11.0, "birlik"),
    )

    private val NATIJA_RU = mapOf("mos" to "Соответствует", "mos_emas" to "Выявлены замечания", "yoq" to "")

    fun yakunlangan(royxat: List<KbTekshiruv>): List<KbTekshiruv> = royxat.filter { it.holat == "yakunlandi" }.sortedWith(compareBy<KbTekshiruv> { it.sana }.thenBy { it.id })

    /** [davr] = `dd.MM.yyyy - dd.MM.yyyy`; [inspektorNomi] = joriy kompaniya nomi (saytdagi `joriy?.nom`). */
    fun tavsif(royxat: List<KbTekshiruv>, davr: String, inspektorNomi: String?, dizaynSozlama: JsonObject?): JsonObject {
        val yakun = yakunlangan(royxat)
        val amallar = mutableListOf<JsonObject>()
        yakun.forEachIndexed { i, t ->
            val tekshirilgan = t.bandlar.filter { it.natija != "yoq" }
            val kamchilik = t.bandlar.filter { it.natija == "mos_emas" }.joinToString("; ") { it.nom + if (it.izoh.isNotEmpty()) " — ${it.izoh}" else "" }
            amallar.add(HujjatTavsif.qator("oddiy", listOf(
                q(i + 1), q(ddmmyyyy(t.sana)), q(t.obyektNom), q(t.ishTuri), q(t.joy), q(tekshirilgan.size), q(NATIJA_RU[t.natija ?: "yoq"] ?: ""),
                q(kamchilik.ifEmpty { null }), q(t.predpisaniyaSoni.takeIf { it != 0 }),
            )))
        }
        amallar.add(HujjatTavsif.amal("bosh"))
        amallar.add(HujjatTavsif.amal("izoh", "Всего проверок: ${yakun.size}; с замечаниями — ${yakun.count { it.natija == "mos_emas" }}; предписаний выдано — ${yakun.sumOf { it.predpisaniyaSoni }}."))
        amallar.add(HujjatTavsif.imzo(listOf(Triple("ТЕХНАДЗОР", null, null))))
        val varaq = HujjatTavsif.Varaq(
            nom = "Журнал проверок", sarlavha = "ЖУРНАЛ ПОСЕЩЕНИЙ И ПРОВЕРОК ТЕХНИЧЕСКОГО НАДЗОРА", ostSarlavha = listOf("за период: $davr"),
            titul = listOf("Инспектор:" to inspektorNomi), ustunlar = USTUNLAR.map { HujjatTavsif.ustun(it.first, it.second, it.third) }, amallar = amallar, yonalish = "landscape",
        )
        return HujjatTavsif.hujjat(listOf(varaq), dizaynSozlama)
    }

    fun faylNomi(davr: String, bugun: String): String = hujjatFaylNomi("ZHURNAL_PROVEROK", obyekt = "TEXNADZOR", davr = davr.ifEmpty { bugun })
    fun sabab(dan: String, gacha: String): String = "Журнал проверок · ${kbKunMatn(dan)} - ${kbKunMatn(gacha)}"

    /** Saytdagi `hujjatTokenBilan({ disk: diskJoy({ tur: 'tekshiruv_jurnal', oy: kun(gacha), qism: kun(dan), qismNom: ' - ' }) })`. */
    fun spec(royxat: List<KbTekshiruv>, dan: String, gacha: String, kompaniyaId: Long, kompaniyaNom: String?, bugun: String, dizayn: JsonObject?): HujjatSpec {
        val davr = "${kbKunMatn(dan)} - ${kbKunMatn(gacha)}"
        val fayl = faylNomi(davr, bugun)
        return HujjatSpec(
            tavsif(royxat, davr, kompaniyaNom, dizayn), HUJJAT, sabab(dan, gacha), fayl,
            DiskJoy.yarat("tekshiruv_jurnal", kompaniyaId, fayl, oy = kbKunMatn(gacha), qism = kbKunMatn(dan), qismNom = " - "),
        )
    }
}

/** Buyurtmachi portfelining bir ko'rsatkichi (saytdagi `PortfelUstun`). */
enum class PortfelUstun(val nomRu: String) {
    SHARTNOMA("Договор (с НДС)"),
    SMETA_QQS("Смета (с НДС)"), SMETA_USTAMALI("Смета с накрутками (без НДС)"), SMETA_USTAMASIZ("Смета, прямые (без НДС)"),
    FAKT_QQS("Факт по отчёту подрядчика (с НДС)"), FAKT_USTAMALI("Факт с накрутками (без НДС)"), FAKT_USTAMASIZ("Факт, прямые (без НДС)"),
    F2_QQS("Ф-2 утверждено (с НДС)"), F2_USTAMALI("Ф-2 с накрутками (без НДС)"), F2_USTAMASIZ("Ф-2, прямые (без НДС)"),
    F3("Ф-3 выставлено (с НДС)"), TOLANGAN("Оплачено (с НДС)"), QARZ("Задолженность (с НДС)"),
}

/** Saytdagi `ustunQiymati`: bir obyektning bir ustundagi qiymati (ruxsat yo'q yoki noma'lum — null). */
fun portfelQiymat(o: KbBugunObyekt, u: PortfelUstun): Double? = when (u) {
    PortfelUstun.SHARTNOMA -> o.shartnoma
    PortfelUstun.F3 -> o.f3
    PortfelUstun.TOLANGAN -> o.tolangan
    PortfelUstun.QARZ -> o.qarz
    PortfelUstun.SMETA_QQS -> o.smetaP?.qqs
    PortfelUstun.SMETA_USTAMALI -> o.smetaP?.ustamali
    PortfelUstun.SMETA_USTAMASIZ -> o.smetaP?.ustamasiz
    PortfelUstun.FAKT_QQS -> o.faktP?.qqs
    PortfelUstun.FAKT_USTAMALI -> o.faktP?.ustamali
    PortfelUstun.FAKT_USTAMASIZ -> o.faktP?.ustamasiz
    PortfelUstun.F2_QQS -> o.f2P?.qqs
    PortfelUstun.F2_USTAMALI -> o.f2P?.ustamali
    PortfelUstun.F2_USTAMASIZ -> o.f2P?.ustamasiz
}

object ZakazchikHisobot {
    const val HUJJAT = "ZAKAZCHIK_HISOBOT"
    private const val SUMMA_BOSHI = 3

    private val OST = "Данные подрядчиков в пределах предоставленного доступа. Пустая ячейка — значение неизвестно или доступ не предоставлен (не ноль)."

    fun faylNomi(sana: String): String = "ОТЧЁТ_ЗАКАЗЧИКА_$sana.xlsx"
    fun sabab(sana: String): String = "Oylik hisobot $sana"

    /** Ustun tartibi (0 dan): 0 №, 1 Подрядчик, 2 Объект, 3.. summalar (PortfelUstun tartibida), keyin 3 ta: bildirishnoma, kutayotgan hujjat, ochiq murojaat. */
    fun tavsif(obyektlar: List<KbBugunObyekt>, kompaniya: String, sana: String, dizaynSozlama: JsonObject?): JsonObject {
        val ustunlar = PortfelUstun.entries
        fun col(u: PortfelUstun) = SUMMA_BOSHI + u.ordinal
        val amallar = mutableListOf<JsonObject>()
        // Saytdagi kabi: manfiy qarz — avans. Bo'lsa qarz 0 dan past tushmaydi va oxiriga «Аванс» ustuni qo'shiladi.
        val avansBor = obyektlar.any { (portfelQiymat(it, PortfelUstun.QARZ) ?: 0.0) < 0.0 }
        val avansCol = SUMMA_BOSHI + ustunlar.size
        obyektlar.forEachIndexed { i, o ->
            val f3Col = "{c${col(PortfelUstun.F3)}}{r}"
            val tolCol = "{c${col(PortfelUstun.TOLANGAN)}}{r}"
            val formulaBor = o.f3 != null && o.tolanganBor
            val qiymatlar: MutableList<JsonElement> = ustunlar.map { u ->
                val v = portfelQiymat(o, u)
                // Qarz = F3 − to'langan: ikkalasi ma'lum bo'lganda formula (keshlangan natija — serverning qarzi).
                when {
                    u != PortfelUstun.QARZ || v == null -> q(v)
                    !avansBor -> if (formulaBor) formula("$f3Col-$tolCol", v) else q(v)
                    else -> if (formulaBor) formula("MAX(0,$f3Col-$tolCol)", maxOf(0.0, v)) else q(maxOf(0.0, v))
                }
            }.toMutableList()
            if (avansBor) {
                val v = portfelQiymat(o, PortfelUstun.QARZ)
                qiymatlar.add(
                    if (v == null) q(null as Double?)
                    else if (formulaBor) formula("MAX(0,$tolCol-$f3Col)", maxOf(0.0, -v))
                    else q(maxOf(0.0, -v)),
                )
            }
            amallar.add(HujjatTavsif.qator("oddiy", listOf(q(i + 1), q(o.qarshiNom), q(o.obyektNom)) + qiymatlar +
                listOf(q(o.xabarKutilmoqda?.takeIf { it > 0 }), q(o.kutayotgan), q(o.ochiqMurojaat)), jamiga = true))
        }
        if (obyektlar.isNotEmpty()) {
            val jk: MutableList<JsonElement> = ustunlar.map { u ->
                val j = nullJami(obyektlar.map { o -> portfelQiymat(o, u)?.let { if (avansBor && u == PortfelUstun.QARZ) maxOf(0.0, it) else it } })
                if (j.summa != null) HujjatTavsif.jamiSum(col(u), yaxlit2Sayt(j.summa)) else q(null)
            }.toMutableList()
            if (avansBor) {
                val j = nullJami(obyektlar.map { o -> portfelQiymat(o, PortfelUstun.QARZ)?.let { maxOf(0.0, -it) } })
                jk.add(if (j.summa != null) HujjatTavsif.jamiSum(avansCol, yaxlit2Sayt(j.summa)) else q(null))
            }
            amallar.add(HujjatTavsif.qator("jami", listOf(q(""), q("ИТОГО"), q("")) + jk + listOf(q(null), q(null), q(null))))
        }
        val varaq = HujjatTavsif.Varaq(
            nom = "Портфель", kattaHarf = false, yonalish = "landscape", sarlavha = "ЕЖЕМЕСЯЧНЫЙ ОТЧЁТ ЗАКАЗЧИКА ПО ПОРТФЕЛЮ ОБЪЕКТОВ", ostSarlavha = listOf(OST),
            titul = listOf("Заказчик" to kompaniya, "Дата отчёта" to sana),
            ustunlar = listOf(HujjatTavsif.ustun("№", 5.0, "tartib"), HujjatTavsif.ustun("Подрядчик", 26.0, "matn"), HujjatTavsif.ustun("Объект", 30.0, "matn")) +
                ustunlar.map { HujjatTavsif.ustun(it.nomRu, 18.0, "pul") } +
                (if (avansBor) listOf(HujjatTavsif.ustun("Аванс (с НДС)", 18.0, "pul")) else emptyList()) +
                listOf(
                    HujjatTavsif.ustun("Уведомления об оплате — не подтверждены (в долг не входят)", 18.0, "pul"),
                    HujjatTavsif.ustun("Ожидает решения, док.", 12.0, "tartib"), HujjatTavsif.ustun("Открытые замечания", 12.0, "tartib"),
                ),
            amallar = amallar,
        )
        return HujjatTavsif.hujjat(listOf(varaq), dizaynSozlama)
    }

    /** Saytdagi `diskJoy({ tur: 'zakazchik_hisobot', oy: d.sana, faylNomi })`. */
    fun spec(obyektlar: List<KbBugunObyekt>, kompaniya: String, sana: String, kompaniyaId: Long, dizayn: JsonObject?): HujjatSpec {
        val fayl = faylNomi(sana)
        return HujjatSpec(tavsif(obyektlar, kompaniya, sana, dizayn), HUJJAT, sabab(sana), fayl, DiskJoy.yarat("zakazchik_hisobot", kompaniyaId, fayl, oy = sana))
    }
}
