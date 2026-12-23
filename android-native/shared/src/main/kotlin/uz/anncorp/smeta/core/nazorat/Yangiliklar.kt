package uz.anncorp.smeta.core.nazorat

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import okhttp3.HttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request
import uz.anncorp.smeta.core.data.arr
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str

/*
 * «Nima yangi» after an update, from the same public file the site reads (`/yangiliklar.json`, built from frontend/yangiliklar;
 * reader logic mirrors frontend/src/_shared/versiya.ts).
 */
data class Yangilik(val id: Long, val sana: String, val sarlavha: String, val bandlar: List<String>)

fun yangiliklarAjrat(text: String): List<Yangilik> = runCatching {
    Json.parseToJsonElement(text).obj()?.get("yozuvlar").arr().orEmpty().mapNotNull { e ->
        val o = e.obj() ?: return@mapNotNull null
        Yangilik(
            o["id"].num()?.toLong() ?: return@mapNotNull null, o["sana"].str().orEmpty(), o["sarlavha"].str() ?: return@mapNotNull null,
            o["bandlar"].arr()?.mapNotNull { it.str() } ?: return@mapNotNull null,
        )
    }.sortedByDescending { it.id }
}.getOrDefault(emptyList())

/** Never seen anything -> only the newest; otherwise the ones above the last seen id, at most [eng]. */
fun korilmaganlar(royxat: List<Yangilik>, korilgan: Long?, eng: Int = 6): List<Yangilik> =
    if (korilgan == null) royxat.take(1) else royxat.filter { it.id > korilgan }.take(eng)

/** What the app remembers between runs: the version it last checked for, and the newest entry already shown. */
interface YangilikXotira {
    var versiya: String?
    var korilgan: Long?
}

/** Plain GET without any credential (the file is public). null = no answer. */
suspend fun yangiliklarMatni(base: HttpUrl, http: OkHttpClient = OkHttpClient()): String? = withContext(Dispatchers.IO) {
    runCatching {
        http.newCall(Request.Builder().url(base.resolve("/yangiliklar.json")!!).build()).execute().use { r ->
            if (!r.isSuccessful) null else r.body?.string()?.takeIf { it.length <= 2_000_000 }
        }
    }.getOrNull()
}

/**
 * Entries to show now: empty unless the app version changed since the last successful check. A failed or unreadable download leaves the
 * stored version alone, so the next start tries again.
 */
suspend fun yangiliklarKutilgan(joriyVersiya: String, xotira: YangilikXotira, olish: suspend () -> String?): List<Yangilik> {
    if (xotira.versiya == joriyVersiya) return emptyList()
    val royxat = olish()?.let(::yangiliklarAjrat)?.takeIf { it.isNotEmpty() } ?: return emptyList()
    val yangi = korilmaganlar(royxat, xotira.korilgan)
    if (yangi.isEmpty()) xotira.versiya = joriyVersiya
    return yangi
}

/** The user closed the sheet: remember it. */
fun yangiliklarKorildi(joriyVersiya: String, xotira: YangilikXotira, korsatilgan: List<Yangilik>) {
    korsatilgan.maxOfOrNull { it.id }?.let { xotira.korilgan = it }
    xotira.versiya = joriyVersiya
}
