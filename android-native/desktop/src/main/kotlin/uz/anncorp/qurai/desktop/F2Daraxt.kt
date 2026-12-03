package uz.anncorp.qurai.desktop

import uz.anncorp.smeta.core.data.ActAmountAccess
import uz.anncorp.smeta.core.data.AktSumma
import uz.anncorp.smeta.core.data.AktSummaRepository

/*
 * F-2 list sums (Windows). One server read per act (`akt_summa_paket_v1`, the same call the selected-act strip makes); the three figures
 * are the SERVER's and shown separately in the owner's order: ustamali (primary), ustamasiz, QQS bilan. Nothing is derived on the device,
 * so a missing figure (no right, offline, old database) is a dash, never 0 - and QQS is never computed as a difference.
 */

/** Cap so a very long act history does not fire hundreds of reads; acts beyond it simply show a dash. */
internal const val ACT_SUMS_CAP = 60

internal suspend fun fetchActSums(c: Ctx, ids: List<Long>): Map<Long, AktSumma> {
    if (ids.isEmpty() || !ActAmountAccess(c.sv.api).canSee(c.place.companyId)) return emptyMap()
    val repo = AktSummaRepository(c.sv.api)
    return ids.take(ACT_SUMS_CAP).associateWith { repo.load(it) }
}

/** The figure of one act for the list column, or null (unknown) when the server gave none. */
internal fun actFigure(sums: Map<Long, AktSumma>, id: Long, pick: (uz.anncorp.smeta.core.data.SumPack) -> Double): Double? =
    (sums[id] as? AktSumma.Known)?.pack?.let(pick)
