package com.grandmasterstudio.app

import android.content.Context
import android.os.StatFs
import com.github.luben.zstd.ZstdInputStream
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.io.RandomAccessFile
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Hardened native Android DLC pack manager.
 *
 * Security & reliability guarantees:
 * - Strict pack ID allowlist and canonical path confinement inside app-private filesDir/dlc
 * - HTTPS-only download host allowlist validated on every redirect hop (max 5 redirects)
 * - Streaming download to `<packId>.part` with HTTP Range resume support
 * - Pause preserves `.part`; Cancel/checksum mismatch/error deletes `.part`
 * - Streaming SHA-256 verification (constant-time equality) before atomic rename
 * - Streaming Zstd decompression for `.sqlite.zst` with size (4 GiB) and ratio (20:1) guards
 */
class DlcPackManager(
    private val context: Context,
    private val onProgressEvent: (JSONObject) -> Unit,
    private val onResultEvent: (String, JSONObject) -> Unit
) {
    companion object {
        private const val DLC_SUBDIR = "dlc"
        private const val CONNECT_TIMEOUT_MS = 20_000
        private const val READ_TIMEOUT_MS = 60_000
        private const val MAX_REDIRECTS = 5
        private const val BUFFER_BYTES = 64 * 1024
        private const val PROGRESS_EMIT_INTERVAL_MS = 120L
        private const val MAX_DECOMPRESSED_BYTES = 4L * 1024L * 1024L * 1024L // 4 GiB
        private const val MAX_DECOMPRESSION_RATIO = 20.0

        private val ALLOWED_PACK_IDS = setOf(
            "book_full",
            "maia3_79m",
            "puzzles_full",
            "tablebases_opt"
        )

        private val ALLOWED_HOSTS = setOf(
            "github.com",
            "objects.githubusercontent.com",
            "release-assets.githubusercontent.com"
        )

        private val SHA256_REGEX = Regex("^[0-9a-fA-F]{64}$")
    }

    private data class ActiveTransfer(
        val cancelled: AtomicBoolean = AtomicBoolean(false),
        val keepTemp: AtomicBoolean = AtomicBoolean(false),
        @Volatile var connection: HttpURLConnection? = null
    )

    private val executor: ExecutorService = Executors.newCachedThreadPool()
    private val activeTransfers = ConcurrentHashMap<String, ActiveTransfer>()

    private fun dlcRoot(): File {
        val dir = File(context.filesDir, DLC_SUBDIR)
        if (!dir.exists() && !dir.mkdirs()) {
            throw IOException("Failed to create DLC directory: ${dir.absolutePath}")
        }
        return dir.canonicalFile
    }

    private fun validatePackId(raw: String): String {
        val id = raw.trim()
        if (id !in ALLOWED_PACK_IDS) {
            throw SecurityException("Disallowed DLC pack id: $id")
        }
        return id
    }

    private fun resolveConfinedFile(relativeName: String): File {
        val cleaned = relativeName.trim()
        if (
            cleaned.isEmpty() ||
            cleaned.contains('\u0000') ||
            cleaned.contains("..") ||
            cleaned.startsWith("/") ||
            cleaned.contains('\\') ||
            cleaned.endsWith("/")
        ) {
            throw SecurityException("Unsafe DLC filename: $relativeName")
        }
        val root = dlcRoot()
        val candidate = File(root, cleaned).canonicalFile
        val rootPath = root.toPath()
        val candidatePath = candidate.toPath()
        if (!candidatePath.startsWith(rootPath) || candidatePath == rootPath) {
            throw SecurityException("DLC path escaped confined root: $relativeName")
        }
        return candidate
    }

    private fun resolveConfinedDir(relativeDir: String): File {
        val cleaned = relativeDir.trim().trimEnd('/')
        if (
            cleaned.isEmpty() ||
            cleaned.contains('\u0000') ||
            cleaned.contains("..") ||
            cleaned.startsWith("/") ||
            cleaned.contains('\\')
        ) {
            throw SecurityException("Unsafe DLC directory: $relativeDir")
        }
        val root = dlcRoot()
        val candidate = File(root, cleaned).canonicalFile
        val rootPath = root.toPath()
        val candidatePath = candidate.toPath()
        if (!candidatePath.startsWith(rootPath) || candidatePath == rootPath) {
            throw SecurityException("DLC directory escaped confined root: $relativeDir")
        }
        return candidate
    }

    private fun readFullyOrEof(input: java.io.InputStream, buf: ByteArray): Int {
        var total = 0
        while (total < buf.size) {
            val n = input.read(buf, total, buf.size - total)
            if (n == -1) break
            total += n
        }
        return total
    }

    private fun parseTarOctal(bytes: ByteArray, offset: Int, length: Int): Long {
        var value = 0L
        var end = offset + length
        for (i in offset until end) {
            val b = bytes[i].toInt() and 0xFF
            if (b == 0) {
                end = i
                break
            }
        }
        val text = String(bytes, offset, end - offset, Charsets.US_ASCII).trim()
        if (text.isEmpty()) return 0L
        for (ch in text) {
            if (ch !in '0'..'7') {
                throw SecurityException("Invalid octal size in tar header: $text")
            }
            value = (value shl 3) + (ch - '0')
        }
        return value
    }

    private fun extractTarZstFlat(part: File, stagingDir: File): Long {
        val compressedSize = part.length().coerceAtLeast(1L)
        val allowedExtensions = setOf(".rtbw", ".rtbz")
        var totalWritten = 0L
        var extractedFiles = 0
        val header = ByteArray(512)
        val buf = ByteArray(BUFFER_BYTES)

        if (stagingDir.exists()) stagingDir.deleteRecursively()
        if (!stagingDir.mkdirs()) {
            throw IOException("Failed to create staging directory: ${stagingDir.name}")
        }

        val stagingRoot = stagingDir.canonicalFile.toPath()
        ZstdInputStream(BufferedInputStream(FileInputStream(part), BUFFER_BYTES)).use { zis ->
            while (true) {
                val readHeader = readFullyOrEof(zis, header)
                if (readHeader == 0) break
                if (readHeader != 512) {
                    throw IOException("Truncated tar header in archive.")
                }
                if (header.all { it == 0.toByte() }) {
                    break
                }

                val nameEnd = header.indexOf(0.toByte()).let { if (it in 0..99) it else 100 }
                val rawName = String(header, 0, nameEnd, Charsets.US_ASCII).trim()
                val typeFlag = header[156].toInt().toChar()
                val fileSize = parseTarOctal(header, 124, 12)

                if (typeFlag == '5') {
                    // Directory header: skip any payload (always 0).
                    continue
                }
                if (typeFlag != '0' && typeFlag != '\u0000') {
                    throw SecurityException("Disallowed tar entry type '$typeFlag' for $rawName")
                }

                val normalizedName = if (rawName.startsWith("./")) rawName.removePrefix("./") else rawName
                if (
                    normalizedName.isEmpty() ||
                    normalizedName.contains("..") ||
                    normalizedName.contains('/') ||
                    normalizedName.contains('\\') ||
                    normalizedName.contains('\u0000') ||
                    allowedExtensions.none { normalizedName.lowercase().endsWith(it) }
                ) {
                    throw SecurityException("Unsafe or disallowed tar entry: $rawName")
                }

                val dest = File(stagingDir, normalizedName).canonicalFile
                if (!dest.toPath().startsWith(stagingRoot)) {
                    throw SecurityException("Tar entry escaped staging root: $rawName")
                }

                var remaining = fileSize
                BufferedOutputStream(FileOutputStream(dest, false), BUFFER_BYTES).use { out ->
                    while (remaining > 0L) {
                        val toRead = minOf(buf.size.toLong(), remaining).toInt()
                        val n = zis.read(buf, 0, toRead)
                        if (n == -1) {
                            throw IOException("Unexpected EOF while extracting $normalizedName")
                        }
                        totalWritten += n
                        remaining -= n
                        if (totalWritten > MAX_DECOMPRESSED_BYTES) {
                            throw SecurityException("Decompressed pack exceeded 4 GiB limit.")
                        }
                        if (totalWritten.toDouble() / compressedSize.toDouble() > MAX_DECOMPRESSION_RATIO) {
                            throw SecurityException("Decompressed pack exceeded 20:1 ratio guard.")
                        }
                        out.write(buf, 0, n)
                    }
                    out.flush()
                }
                extractedFiles += 1

                val pad = ((512L - (fileSize % 512L)) % 512L).toInt()
                if (pad > 0) {
                    val padBuf = ByteArray(pad)
                    if (readFullyOrEof(zis, padBuf) != pad) {
                        throw IOException("Truncated tar padding after $normalizedName")
                    }
                }
            }
        }

        if (extractedFiles == 0) {
            throw IOException("Tablebase archive contained no valid .rtbw/.rtbz files.")
        }
        return totalWritten
    }

    private fun tempFileFor(packId: String): File = resolveConfinedFile("$packId.part")

    private fun validateHttpsAllowlistedUrl(rawUrl: String): URL {
        val uri = URI(rawUrl.trim())
        val scheme = uri.scheme?.lowercase() ?: throw SecurityException("Missing URL scheme")
        val host = uri.host?.lowercase() ?: throw SecurityException("Missing URL host")
        if (scheme != "https") {
            throw SecurityException("DLC downloads require HTTPS (got $scheme)")
        }
        if (host !in ALLOWED_HOSTS) {
            throw SecurityException("DLC download host is not allowlisted: $host")
        }
        return uri.toURL()
    }

    private fun openAllowlistedConnection(rawUrl: String, resumeFromByte: Long): Pair<HttpURLConnection, Int> {
        var currentUrl = rawUrl
        var redirects = 0
        while (true) {
            val validated = validateHttpsAllowlistedUrl(currentUrl)
            val conn = (validated.openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                connectTimeout = CONNECT_TIMEOUT_MS
                readTimeout = READ_TIMEOUT_MS
                requestMethod = "GET"
                setRequestProperty("User-Agent", "GrandmasterStudio-Android/${BuildConfig.VERSION_NAME}")
                setRequestProperty("Accept-Encoding", "identity")
                if (resumeFromByte > 0L) {
                    setRequestProperty("Range", "bytes=$resumeFromByte-")
                }
            }
            val code = conn.responseCode
            if (code in listOf(301, 302, 303, 307, 308)) {
                val location = conn.getHeaderField("Location")
                conn.disconnect()
                if (location.isNullOrBlank()) {
                    throw IOException("HTTP $code redirect missing Location header")
                }
                redirects += 1
                if (redirects > MAX_REDIRECTS) {
                    throw IOException("Too many redirects (>$MAX_REDIRECTS)")
                }
                currentUrl = URI(validated.toURI().toString()).resolve(location).toString()
                continue
            }
            return Pair(conn, code)
        }
    }

    private fun emitError(requestId: String, code: String, message: String) {
        onResultEvent(
            requestId,
            JSONObject().apply {
                put("ok", false)
                put("errorCode", code)
                put("error", message)
            }
        )
    }

    private fun emitOk(requestId: String, data: JSONObject = JSONObject()) {
        data.put("ok", true)
        onResultEvent(requestId, data)
    }

    fun dispatch(requestId: String, action: String, payloadJson: String) {
        executor.execute {
            try {
                val payload = if (payloadJson.isBlank()) JSONObject() else JSONObject(payloadJson)
                when (action) {
                    "getAvailableDiskBytes" -> handleGetAvailableDiskBytes(requestId)
                    "getTempFileSize" -> handleGetTempFileSize(requestId, payload)
                    "downloadToTemp" -> handleDownloadToTemp(requestId, payload)
                    "abortDownload" -> handleAbortDownload(requestId, payload)
                    "hashFile" -> handleHashFile(requestId, payload)
                    "finalizeAtomically" -> handleFinalizeAtomically(requestId, payload)
                    "deleteTempFile" -> handleDeleteTempFile(requestId, payload)
                    "deleteInstalledPack" -> handleDeleteInstalledPack(requestId, payload)
                    "existsInstalled" -> handleExistsInstalled(requestId, payload)
                    else -> emitError(requestId, "DLC_UNKNOWN_ACTION", "Unsupported DLC action: $action")
                }
            } catch (err: Exception) {
                emitError(
                    requestId,
                    if (err is SecurityException) "DLC_SECURITY_VIOLATION" else "DLC_NATIVE_ERROR",
                    err.message ?: err.javaClass.simpleName
                )
            }
        }
    }

    private fun handleGetAvailableDiskBytes(requestId: String) {
        val root = dlcRoot()
        val stat = StatFs(root.absolutePath)
        emitOk(requestId, JSONObject().put("bytes", stat.availableBytes))
    }

    private fun handleGetTempFileSize(requestId: String, payload: JSONObject) {
        val packId = validatePackId(payload.optString("packId", ""))
        val part = tempFileFor(packId)
        val size = if (part.isFile) part.length() else 0L
        emitOk(requestId, JSONObject().put("bytes", size))
    }

    private fun handleAbortDownload(requestId: String, payload: JSONObject) {
        val packId = validatePackId(payload.optString("packId", ""))
        val keepTemp = payload.optBoolean("keepTemp", false)
        val transfer = activeTransfers[packId]
        if (transfer != null) {
            transfer.keepTemp.set(keepTemp)
            transfer.cancelled.set(true)
            try {
                transfer.connection?.disconnect()
            } catch (_: Exception) {
                // Socket close race on abort is expected.
            }
        }
        if (!keepTemp) {
            val part = tempFileFor(packId)
            if (part.exists()) part.delete()
        }
        emitOk(requestId)
    }

    private fun handleDownloadToTemp(requestId: String, payload: JSONObject) {
        val packId = validatePackId(payload.optString("packId", ""))
        val rawUrl = payload.optString("url", "")
        val expectedBytes = payload.optLong("compressedBytes", 0L)
        var resumeFromByte = payload.optLong("resumeFromByte", 0L).coerceAtLeast(0L)

        val part = tempFileFor(packId)
        if (resumeFromByte > 0L && (!part.isFile || part.length() != resumeFromByte)) {
            resumeFromByte = if (part.isFile) part.length() else 0L
        }

        val transfer = ActiveTransfer()
        val existing = activeTransfers.putIfAbsent(packId, transfer)
        if (existing != null) {
            emitError(requestId, "DLC_BUSY", "Download already in progress for $packId")
            return
        }

        var conn: HttpURLConnection? = null
        try {
            val (openedConn, statusCode) = openAllowlistedConnection(rawUrl, resumeFromByte)
            conn = openedConn
            transfer.connection = openedConn

            val resumeSupported = statusCode == HttpURLConnection.HTTP_PARTIAL
            if (statusCode != HttpURLConnection.HTTP_OK && !resumeSupported) {
                throw IOException("Unexpected HTTP status $statusCode while downloading $packId")
            }

            if (!resumeSupported && resumeFromByte > 0L) {
                // Host ignored Range header; restart cleanly from byte 0.
                resumeFromByte = 0L
            }

            val contentLength = openedConn.contentLengthLong
            val totalBytes = when {
                resumeSupported && contentLength > 0L -> resumeFromByte + contentLength
                !resumeSupported && contentLength > 0L -> contentLength
                else -> expectedBytes
            }

            var bytesWritten = resumeFromByte
            var lastEmitMs = 0L
            val buf = ByteArray(BUFFER_BYTES)

            BufferedInputStream(openedConn.inputStream, BUFFER_BYTES).use { input ->
                val outStream = if (resumeSupported && resumeFromByte > 0L) {
                    val raf = RandomAccessFile(part, "rw")
                    raf.seek(resumeFromByte)
                    object : java.io.OutputStream() {
                        override fun write(b: Int) = raf.write(b)
                        override fun write(b: ByteArray, off: Int, len: Int) = raf.write(b, off, len)
                        override fun close() = raf.close()
                    }
                } else {
                    FileOutputStream(part, false)
                }

                outStream.use { output ->
                    while (true) {
                        if (transfer.cancelled.get()) {
                            throw InterruptedException("ABORTED")
                        }
                        val read = input.read(buf)
                        if (read == -1) break
                        output.write(buf, 0, read)
                        bytesWritten += read
                        val now = System.currentTimeMillis()
                        if (now - lastEmitMs >= PROGRESS_EMIT_INTERVAL_MS || (totalBytes > 0L && bytesWritten >= totalBytes)) {
                            lastEmitMs = now
                            onProgressEvent(
                                JSONObject().apply {
                                    put("packId", packId)
                                    put("bytesDownloaded", bytesWritten)
                                    put("totalBytes", totalBytes)
                                    put("resumeSupported", resumeSupported)
                                }
                            )
                        }
                    }
                    output.flush()
                }
            }

            if (transfer.cancelled.get()) {
                throw InterruptedException("ABORTED")
            }

            emitOk(
                requestId,
                JSONObject().apply {
                    put("bytesWritten", bytesWritten)
                    put("resumeSupported", resumeSupported)
                }
            )
        } catch (interrupted: InterruptedException) {
            if (!transfer.keepTemp.get() && part.exists()) {
                part.delete()
            }
            emitError(requestId, "ABORTED", if (transfer.keepTemp.get()) "Download paused." else "Download cancelled.")
        } catch (err: Exception) {
            if (transfer.cancelled.get()) {
                if (!transfer.keepTemp.get() && part.exists()) {
                    part.delete()
                }
                emitError(requestId, "ABORTED", if (transfer.keepTemp.get()) "Download paused." else "Download cancelled.")
            } else {
                if (part.exists()) part.delete()
                emitError(requestId, "DLC_DOWNLOAD_FAILED", err.message ?: err.javaClass.simpleName)
            }
        } finally {
            try {
                conn?.disconnect()
            } catch (_: Exception) {
                // ignore close errors during teardown
            }
            activeTransfers.remove(packId, transfer)
        }
    }

    private fun handleHashFile(requestId: String, payload: JSONObject) {
        val packId = validatePackId(payload.optString("packId", ""))
        val target = payload.optString("target", "temp")
        val targetFilename = payload.optString("targetFilename", "")
        val file = if (target == "installed") resolveConfinedFile(targetFilename) else tempFileFor(packId)
        if (!file.isFile) {
            throw IOException("File not found for hashing: ${file.name}")
        }
        val digest = computeSha256Hex(file)
        emitOk(requestId, JSONObject().put("sha256", digest))
    }

    private fun handleFinalizeAtomically(requestId: String, payload: JSONObject) {
        val packId = validatePackId(payload.optString("packId", ""))
        val format = payload.optString("format", "raw")
        val targetFilename = payload.optString("targetFilename", "")
        val expectedSha = payload.optString("sha256", "").trim().lowercase()

        if (!SHA256_REGEX.matches(expectedSha)) {
            throw SecurityException("Invalid expected SHA-256 digest")
        }

        val part = tempFileFor(packId)
        if (!part.isFile) {
            throw IOException("Temporary DLC file missing: ${part.name}")
        }

        // Re-verify SHA-256 inside native boundary before touching installed target.
        val actualSha = computeSha256Hex(part)
        if (!MessageDigest.isEqual(actualSha.toByteArray(Charsets.US_ASCII), expectedSha.toByteArray(Charsets.US_ASCII))) {
            part.delete()
            throw SecurityException("SHA-256 mismatch inside native finalizer; temp file deleted.")
        }

        if (format == "tar.zst" || targetFilename.endsWith("/")) {
            val finalDir = resolveConfinedDir(targetFilename)
            val stagingDir = resolveConfinedDir("$packId.staging_dir")
            val backupDir = resolveConfinedDir("$packId.old_dir")
            try {
                val installedBytes = extractTarZstFlat(part, stagingDir)
                part.delete()
                if (finalDir.exists()) {
                    if (backupDir.exists()) backupDir.deleteRecursively()
                    if (!finalDir.renameTo(backupDir)) {
                        finalDir.deleteRecursively()
                    }
                    if (!stagingDir.renameTo(finalDir)) {
                        if (backupDir.exists()) backupDir.renameTo(finalDir)
                        throw IOException("Atomic directory rename failed promoting ${finalDir.name}")
                    }
                    backupDir.deleteRecursively()
                } else if (!stagingDir.renameTo(finalDir)) {
                    throw IOException("Atomic directory rename failed promoting ${finalDir.name}")
                }
                emitOk(
                    requestId,
                    JSONObject().apply {
                        put("localPath", finalDir.absolutePath)
                        put("installedBytes", installedBytes)
                    }
                )
            } catch (err: Exception) {
                if (stagingDir.exists()) stagingDir.deleteRecursively()
                throw err
            }
            return
        }

        val finalFile = resolveConfinedFile(targetFilename)
        finalFile.parentFile?.mkdirs()
        val stagingFile = resolveConfinedFile("$packId.staging")
        if (stagingFile.exists()) stagingFile.delete()

        try {
            val installedBytes = when (format) {
                "raw" -> {
                    if (!part.renameTo(stagingFile)) {
                        part.copyTo(stagingFile, overwrite = true)
                        part.delete()
                    }
                    stagingFile.length()
                }
                "zst" -> {
                    val compressedSize = part.length().coerceAtLeast(1L)
                    var written = 0L
                    val buf = ByteArray(BUFFER_BYTES)
                    ZstdInputStream(BufferedInputStream(FileInputStream(part), BUFFER_BYTES)).use { zis ->
                        BufferedOutputStream(FileOutputStream(stagingFile, false), BUFFER_BYTES).use { out ->
                            while (true) {
                                val read = zis.read(buf)
                                if (read == -1) break
                                written += read
                                if (written > MAX_DECOMPRESSED_BYTES) {
                                    throw SecurityException("Decompressed pack exceeded 4 GiB limit.")
                                }
                                if (written.toDouble() / compressedSize.toDouble() > MAX_DECOMPRESSION_RATIO) {
                                    throw SecurityException("Decompressed pack exceeded 20:1 ratio guard.")
                                }
                                out.write(buf, 0, read)
                            }
                            out.flush()
                        }
                    }
                    part.delete()
                    written
                }
                else -> throw IllegalArgumentException("Unsupported DLC pack format: $format")
            }

            if (finalFile.exists()) {
                val backup = resolveConfinedFile("$packId.old")
                if (backup.exists()) backup.delete()
                if (!finalFile.renameTo(backup)) {
                    finalFile.delete()
                }
                if (!stagingFile.renameTo(finalFile)) {
                    if (backup.exists()) backup.renameTo(finalFile)
                    throw IOException("Atomic rename failed promoting ${finalFile.name}")
                }
                backup.delete()
            } else if (!stagingFile.renameTo(finalFile)) {
                throw IOException("Atomic rename failed promoting ${finalFile.name}")
            }

            emitOk(
                requestId,
                JSONObject().apply {
                    put("localPath", finalFile.absolutePath)
                    put("installedBytes", installedBytes)
                }
            )
        } catch (err: Exception) {
            if (stagingFile.exists()) stagingFile.delete()
            throw err
        }
    }

    private fun handleDeleteTempFile(requestId: String, payload: JSONObject) {
        val packId = validatePackId(payload.optString("packId", ""))
        val part = tempFileFor(packId)
        if (part.exists()) part.delete()
        emitOk(requestId)
    }

    private fun handleDeleteInstalledPack(requestId: String, payload: JSONObject) {
        val targetFilename = payload.optString("targetFilename", "")
        if (targetFilename.trim().endsWith("/")) {
            val finalDir = resolveConfinedDir(targetFilename)
            if (finalDir.exists()) finalDir.deleteRecursively()
        } else {
            val finalFile = resolveConfinedFile(targetFilename)
            if (finalFile.exists()) finalFile.delete()
        }
        emitOk(requestId)
    }

    private fun handleExistsInstalled(requestId: String, payload: JSONObject) {
        val targetFilename = payload.optString("targetFilename", "")
        val exists = if (targetFilename.trim().endsWith("/")) {
            val finalDir = resolveConfinedDir(targetFilename)
            finalDir.isDirectory && (finalDir.listFiles()?.any {
                it.isFile && it.length() > 0L && (it.name.endsWith(".rtbw") || it.name.endsWith(".rtbz"))
            } == true)
        } else {
            val finalFile = resolveConfinedFile(targetFilename)
            finalFile.isFile && finalFile.length() > 0L
        }
        emitOk(requestId, JSONObject().put("exists", exists))
    }

    private fun computeSha256Hex(file: File): String {
        val md = MessageDigest.getInstance("SHA-256")
        val buf = ByteArray(BUFFER_BYTES)
        FileInputStream(file).use { fis ->
            while (true) {
                val read = fis.read(buf)
                if (read == -1) break
                md.update(buf, 0, read)
            }
        }
        return md.digest().joinToString("") { "%02x".format(it) }
    }

    fun shutdown() {
        for (transfer in activeTransfers.values) {
            transfer.keepTemp.set(true)
            transfer.cancelled.set(true)
            try {
                transfer.connection?.disconnect()
            } catch (_: Exception) {
                // ignore close errors on destroy
            }
        }
        activeTransfers.clear()
        executor.shutdownNow()
    }
}
