package uz.anncorp.qurai.ui.kadr

import kotlin.math.floor
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import uz.anncorp.qurai.ui.hujjat.HujjatTavsif
import uz.anncorp.qurai.ui.hujjat.HujjatTavsif.formula
import uz.anncorp.qurai.ui.hujjat.HujjatTavsif.q
import uz.anncorp.qurai.ui.kompaniya.obj

/*
 * «Ведомость начисления заработной платы» (Excel) — saytdagi `ishHaqiVedomosti` (frontend/src/lib/hr/eksport.ts) ning aynan o'zi: bir xil ustunlar, tartib, kenglik,
 * formulalar (Начислено = По дням + КПИ + Премии − Штрафы; К выплате = Начислено − НДФЛ − ИНПС) va ИТОГО qatori (serverning har xodim raqamlari yig'indisi).
 * Bu yerda HECH NARSA qayta hisoblanmaydi: qiymatlar `hr_kpi_v1` javobidan, noma'lum (null) — bo'sh katak. Hujjat shakli (shrift, rang, chegara) — kompaniyaning `hujjat.dizayn`.
 */
object KadrVedomost {
    const val HUJJAT = "ISH_HAQI_VEDOMOST"

    val OGOH_RU: Map<String, String> = mapOf(
        "tabel_yoq" to "нет табеля", "tabel_tasdiqlanmagan" to "табель не утверждён", "ish_kun_norma_dan_oshdi" to "отработано больше нормы",
        "baza_nomalum" to "не задан оклад/ставка", "f2_summa_nomalum" to "в актах Ф-2 неизвестна сумма", "tuzatma_nomalum" to "неизвестна сумма штрафа/премии",
        "tuzatma_kutilmoqda" to "есть неутверждённые штрафы/премии", "stavka_kiritilmagan" to "не заданы ставки НДФЛ/ИНПС", "manfiy" to "отрицательное начисление",
    )

    /** (sarlavha, kenglik, tur) — saytdagi ustunlar bilan bir xil tartibda. */
    val USTUNLAR: List<Triple<String, Double, String>> = listOf(
        Triple("№", 5.0, "tartib"), Triple("Ф.И.О.", 30.0, "matn"), Triple("Должность", 18.0, "matn"),
        Triple("Норма, дн.", 9.0, "tartib"), Triple("Отработано, дн.", 11.0, "tartib"),
        Triple("Оклад / ставка", 15.0, "pul"), Triple("По дням", 15.0, "pul"),
        Triple("КПИ (Ф-2)", 15.0, "pul"), Triple("Премии", 14.0, "pul"), Triple("Штрафы", 14.0, "pul"),
        Triple("Начислено", 16.0, "pul"), Triple("НДФЛ", 14.0, "pul"), Triple("ИНПС", 13.0, "pul"),
        Triple("К выплате", 16.0, "pul"), Triple("Примечание", 38.0, "matn"),
    )

    fun sarlavha(tasdiqlangan: Boolean): String = "ВЕДОМОСТЬ НАЧИСЛЕНИЯ ЗАРАБОТНОЙ ПЛАТЫ ${if (tasdiqlangan) "" else "(ЧЕРНОВИК)"}".trim()
    fun faylNomi(oy: String, tasdiqlangan: Boolean): String = "ВЕДОМОСТЬ_ЗП_$oy${if (tasdiqlangan) "" else "_ЧЕРНОВИК"}.xlsx"
    fun sabab(oy: String): String = "Ведомость начисления заработной платы · $oy"

    /** Barcha xodimlar tasdiqlangan bo'lsa «ЧЕРНОВИК» belgisi yo'q (saytdagi qoida). */
    fun tasdiqlangan(kpi: KadrKpi): Boolean = kpi.tasdiqlanganSoni > 0 && kpi.tasdiqlanganSoni == kpi.qatorlar.size

    private fun yaxlit2(x: Double): Double = floor(x * 100 + 0.5) / 100

    /** [dizaynSozlama] = `hujjat.dizayn` qiymati (butun obyekt); `_uslub` ichidan olinadi. Yo'q yoki o'qilmasa — sukut dizayn. */
    fun tavsif(kpi: KadrKpi, kompaniyaNom: String, dizaynSozlama: JsonObject?, oy: String = kpi.oy): JsonObject {
        val x = kpi.qatorlar
        val tasdiq = tasdiqlangan(kpi)
        val amallar = mutableListOf<JsonObject>()
        x.forEachIndexed { i, r ->
            // Formula faqat barcha tashkil etuvchilar ma'lum bo'lganda (noma'lum - bo'sh katak, 0 emas).
            val hisobFormula = r.baza != null && (r.f2Foiz == null || r.kpiF2 != null) && r.hisoblangan != null
            val hisob: JsonElement = if (hisobFormula) formula("{c6}{r}+${if (r.kpiF2 == null) "0" else "{c7}{r}"}+{c8}{r}-{c9}{r}", r.hisoblangan) else q(r.hisoblangan)
            val sofFormula = r.hisoblangan != null && r.ndfl != null && r.inps != null && r.sof != null
            val sof: JsonElement = if (sofFormula) formula("{c10}{r}-{c11}{r}-{c12}{r}", r.sof) else q(r.sof)
            amallar.add(HujjatTavsif.qator("oddiy", listOf(
                q(i + 1), q(r.ism), q(r.lavozim ?: ""), q(r.normaKun), q(r.kunIshlagan), q(r.bazaSumma), q(r.baza), q(r.kpiF2), q(r.bonus), q(r.jarima), hisob, q(r.ndfl), q(r.inps), sof,
                q(r.ogohlantirish.joinToString("; ") { OGOH_RU[it] ?: it }),
            ), jamiga = true))
        }
        if (x.isNotEmpty()) {
            val j = kadrJamlari(x)
            val nomalumSof = x.count { it.sof == null }
            val nomalum = maxOf(j.nomalumHisoblangan, nomalumSof)
            fun jk(c: Int, v: Double) = HujjatTavsif.jamiSum(c, yaxlit2(v))
            amallar.add(HujjatTavsif.qator("jami", listOf(
                q(""), q("ИТОГО"), q(""), q(null), q(null), q(null), jk(6, j.baza), jk(7, j.kpi), jk(8, j.bonus), jk(9, j.jarima), jk(10, j.hisoblangan), jk(11, j.ndfl), jk(12, j.inps), jk(13, j.sof),
                q(if (j.nomalumHisoblangan > 0 || nomalumSof > 0) "Неизвестно (не вошло в итог): $nomalum" else ""),
            )))
        }
        val varaq = HujjatTavsif.Varaq(
            nom = "Ведомость", sarlavha = sarlavha(tasdiq), kattaHarf = false,
            ostSarlavha = listOf("Начислено = оклад/ставка по отработанным дням + КПИ (Ф-2) + премии − штрафы. Неизвестные значения не заменяются нулём."),
            titul = listOf("Организация" to kompaniyaNom, "Период" to oy),
            ustunlar = USTUNLAR.map { HujjatTavsif.ustun(it.first, it.second, it.third) }, amallar = amallar,
        )
        return HujjatTavsif.hujjat(listOf(varaq), dizaynSozlama?.get("_uslub").obj())
    }
}
