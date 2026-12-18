package uz.anncorp.qurai.desktop

import java.awt.FileDialog
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import uz.anncorp.qurai.ui.hujjat.HujjatDisk
import uz.anncorp.qurai.ui.hujjat.HujjatPlatforma
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.TizimHujjatYuklash
import uz.anncorp.qurai.ui.hujjat.HujjatSaqlash
import uz.anncorp.qurai.ui.hujjat.HujjatXlsx
import uz.anncorp.smeta.core.data.safeFileName
import uz.anncorp.smeta.core.xlsx.RasmiyTavsif

/** Windows: hujjatni `:shared` dagi yozuvchi bilan yasaydi, «Saqlash» oynasini ko'rsatadi, saqlagach standart dastur (Excel) bilan ochadi. */
class DesktopHujjatPlatforma(private val api: BffApi? = null) : HujjatPlatforma {
    /** Diskka saqlash: saytdagi `diskkaSaqla` bilan bir xil maydonlar; [api] berilmasa saqlanmaydi (false). */
    override suspend fun diskkaSaqla(disk: HujjatDisk, bytes: ByteArray): Boolean = api?.let {
        TizimHujjatYuklash.yukla(it, TizimHujjatYuklash.Param(disk.kompaniyaId, disk.obyektId, disk.loyihaId, disk.turi, disk.davr, disk.manba.turi, disk.manba.id, disk.manba.kalit, disk.manba.nom, disk.manba.shartnomaId, disk.faylNomi, bytes))
    } ?: false

    override suspend fun xlsxYasa(tavsif: JsonObject): HujjatXlsx = withContext(Dispatchers.Default) {
        val n = RasmiyTavsif.yoz(tavsif)
        HujjatXlsx(n.bytes, n.yacheykalar, n.xesh)
    }

    override suspend fun saqla(faylNomi: String, bytes: ByteArray): HujjatSaqlash = withContext(Dispatchers.IO) {
        try {
            val d = FileDialog(null as java.awt.Frame?, "Excel", FileDialog.SAVE)
            d.directory = downloadsDir().path
            d.file = safeFileName(faylNomi, "hujjat.xlsx")
            d.isVisible = true
            val n = d.file ?: return@withContext HujjatSaqlash.Bekor
            val f = File(d.directory, if (n.lowercase().endsWith(".xlsx")) n else "$n.xlsx")
            f.writeBytes(bytes)
            openFile(f)
            HujjatSaqlash.Saqlandi
        } catch (e: Exception) {
            HujjatSaqlash.Xato(e.message ?: "Fayl yozilmadi")
        }
    }
}
