package uz.anncorp.qurai.ui.aosr

import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut

/*
 * An act is not saved silently without an estimate work (site: test02/AktIshTanlash.tsx and `saqla` of TestAosr.tsx): a new act asks for the work first, saving it
 * unlinked is a separate deliberate step, and a link that did not get through is never shown as «saved». Acts that already exist are not asked and not changed.
 * AOSR writes are online only (there is no queue for them): without network nothing is written, the form and the ticked works stay on the screen.
 */

/** «Saqlash» of a NEW act with no work ticked stops and asks. An existing act (its own id) is never asked. */
fun aosrIshSoraladi(f: AosrForma, tanlangan: Set<Long>, ishsiz: Boolean): Boolean = f.id == null && tanlangan.isEmpty() && !ishsiz

/** Works offered inside the form: no resource rows, not the ones already ticked, free text over name / code. */
fun aosrFormaIshlari(ishlar: List<AosrIsh>, tanlangan: Set<Long>, query: String): List<AosrIsh> =
    aosrIshFiltr(ishlar.filter { !aosrResursKatmi(it.kat) && it.qatorId !in tanlangan }, query, false)

/** Ticks survive a re-read of the list; only a work that is no longer in it is dropped. A failed read drops nothing. */
fun aosrBelgiSaqla(belgi: Set<Long>, ishlar: KOut<List<AosrIsh>>?): Set<Long> =
    if (ishlar is KOut.Ok) { val bor = ishlar.v.mapTo(HashSet()) { it.qatorId }; belgi.filterTo(LinkedHashSet()) { it in bor } } else belgi

/** The act exists, closes no work and may still be linked by its author (not approved, not waiting for the counterparty). Unknown count = not claimed. */
fun aosrBogsiz(a: AosrAkt): Boolean = a.holat != "bekor" && a.boglanganIsh == 0
fun aosrUlasaBoladi(a: AosrAkt, taqdim: AosrTaqdim?): Boolean =
    aosrBogsiz(a) && a.holat != "tasdiqlangan" && taqdim?.holat !in setOf("yuborilgan", "ko_rilmoqda")

/** What happened to a new act. */
sealed interface AosrSaqlandi {
    /** Saved and linked. */
    data class Bogli(val aktId: Long) : AosrSaqlandi
    /** Saved, closes no work: [xato] null = the person chose so, otherwise the link did not get through. */
    data class Bogsiz(val aktId: Long, val xato: KOut.Fail?) : AosrSaqlandi
    /** Nothing is known to be saved: press again. */
    data class Xato(val xato: KOut.Fail) : AosrSaqlandi
}

/**
 * One new act of one open form. All presses share one operation id, so a lost answer never makes a second act, and an act that was saved is remembered:
 * the next press only links it. [opId] is made once per form.
 */
class AosrYangiYozuv(private val opId: String) {
    private val urinishlar = HashSet<AosrForma>()
    var aktId: Long? = null
        private set

    suspend fun saqla(api: AosrApi, obyektId: Long, f: AosrForma, ishlar: Set<Long>): AosrSaqlandi {
        val id = aktId ?: when (val r = yoz(api, obyektId, f)) {
            is KOut.Fail -> return AosrSaqlandi.Xato(r)
            is KOut.Ok -> r.v.also { aktId = it }
        }
        if (ishlar.isEmpty()) return AosrSaqlandi.Bogsiz(id, null)
        val b = api.boglash(id, ishlar.toList())
        return if (b is KOut.Fail) AosrSaqlandi.Bogsiz(id, b) else AosrSaqlandi.Bogli(id)
    }

    private suspend fun yoz(api: AosrApi, obyektId: Long, f: AosrForma): KOut<Long> {
        val boshqacha = urinishlar.any { it != f }
        urinishlar += f
        val r = api.yangiYoz(obyektId, f, opId)
        if (r is KOut.Fail) return r
        val (id, takror) = (r as KOut.Ok).v
        if (!takror || !boshqacha) return KOut.Ok(id)
        // An earlier press had reached the server with other text (its answer was lost): what is on the screen now must win. A new act has version 1;
        // when the correction itself was the lost answer the version has moved, so the current one is read.
        var t = api.saqla(obyektId, f.copy(id = id, versiya = 1))
        if (t is KOut.Fail && t.kind == KFail.STALE) {
            val hozir = when (val l = api.akts(obyektId)) { is KOut.Fail -> return l; is KOut.Ok -> l.v.firstOrNull { it.id == id } } ?: return t
            t = api.saqla(obyektId, f.copy(id = id, versiya = hozir.versiya))
        }
        return if (t is KOut.Fail) t else KOut.Ok(id)
    }
}
