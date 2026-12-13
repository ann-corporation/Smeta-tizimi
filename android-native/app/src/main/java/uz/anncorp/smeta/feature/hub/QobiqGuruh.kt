package uz.anncorp.smeta.feature.hub

import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.qobiq.QobiqIlova

/** Saytdagi asboblar guruhi nomi (`qobiq-reestr.json`, o'zbekcha) -> Android satri (uz/ru/en). Reestrga yangi guruh qo'shilsa nomi o'zi chiqadi (satr yo'q bo'lsa ham jim qolmaydi). */
private val GURUH_SATRI: Map<String, Int> = mapOf(
    "Smeta" to R.string.qobiq_g_smeta,
    "Fakt va ijro" to R.string.qobiq_g_fakt,
    "Moliya va shartnoma" to R.string.qobiq_g_moliya,
    "Hujjat va ombor" to R.string.qobiq_g_hujjat,
)

/** [nom] = `ModulGuruhi.nom`; `null` (reestrda yo'q modullar) -> «Boshqa». */
internal fun guruhSatri(nom: String?): Int? = if (nom == null) R.string.qobiq_g_boshqa else GURUH_SATRI[nom]

/** «Barcha ilovalar» ro'yxati saytdagi guruhlar bo'yicha: modul kodlari tartibi (foydalanuvchi tartibi) guruh ichida saqlanadi. */
internal fun <T> guruhla(items: List<T>, kod: (T) -> String): List<Pair<String?, List<T>>> {
    val byCode = items.associateBy(kod)
    return QobiqIlova.modulGuruhlari(items.map(kod)).map { g -> g.nom to g.kodlar.mapNotNull { byCode[it] } }
}
