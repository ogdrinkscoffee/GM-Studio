package com.grandmasterstudio.app

import com.github.luben.zstd.ZstdInputStream
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.DataInputStream
import java.io.EOFException
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.FilterInputStream
import java.io.IOException
import java.io.InputStream
import java.io.RandomAccessFile
import java.security.MessageDigest
import java.util.zip.InflaterInputStream

/**
 * Streaming GMSD v1 binary APK delta reconstructor.
 *
 * Reads unchanged byte spans (e.g., 178 MB Polyglot book + 70 MB native Stockfish) directly
 * from the installed base APK via RandomAccessFile with negligible RAM overhead, decompressing
 * only modified spans (Zstd or Zlib) and verifying both base and final target SHA-256 digests.
 */
object GmsDeltaPatcher {
    private val MAGIC = byteArrayOf('G'.code.toByte(), 'M'.code.toByte(), 'S'.code.toByte(), 'D'.code.toByte())
    private const val FORMAT_VERSION = 1

    private const val OP_END = 0x00
    private const val OP_COPY = 0x01
    private const val OP_INSERT_ZSTD = 0x02
    private const val OP_INSERT_ZLIB = 0x03

    private const val BUFFER_BYTES = 64 * 1024

    fun applyPatch(
        baseApkFile: File,
        patchFile: File,
        targetApkFile: File,
        installedBaseSha256: String,
        expectedTargetSha256: String,
        onProgress: ((writtenBytes: Long, totalTargetBytes: Long) -> Unit)? = null
    ): Result<File> {
        if (!baseApkFile.isFile || !patchFile.isFile) {
            return Result.failure(IllegalArgumentException("Missing base APK or delta patch file."))
        }

        val tempTarget = File(targetApkFile.parentFile, "${targetApkFile.name}.patch.tmp")
        if (tempTarget.exists()) tempTarget.delete()

        return try {
            val baseLength = baseApkFile.length()
            RandomAccessFile(baseApkFile, "r").use { baseRaf ->
                DataInputStream(BufferedInputStream(FileInputStream(patchFile), BUFFER_BYTES)).use { patchIn ->
                    val magicBuf = ByteArray(4)
                    patchIn.readFully(magicBuf)
                    if (!magicBuf.contentEquals(MAGIC)) {
                        throw SecurityException("Invalid delta patch header magic.")
                    }
                    val version = patchIn.readInt()
                    if (version != FORMAT_VERSION) {
                        throw SecurityException("Unsupported delta patch format version $version.")
                    }

                    val headerBaseSize = patchIn.readLong()
                    val headerBaseShaBytes = ByteArray(32)
                    patchIn.readFully(headerBaseShaBytes)
                    val headerTargetSize = patchIn.readLong()
                    val headerTargetShaBytes = ByteArray(32)
                    patchIn.readFully(headerTargetShaBytes)

                    val headerBaseShaHex = headerBaseShaBytes.toHex()
                    val headerTargetShaHex = headerTargetShaBytes.toHex()

                    if (headerBaseSize != baseLength || !headerBaseShaHex.equals(installedBaseSha256, ignoreCase = true)) {
                        throw SecurityException("Installed base APK does not match delta base checksum.")
                    }
                    if (!headerTargetShaHex.equals(expectedTargetSha256, ignoreCase = true)) {
                        throw SecurityException("Delta target SHA-256 does not match release manifest.")
                    }
                    if (headerTargetSize <= 0L) {
                        throw SecurityException("Delta patch declares non-positive target size.")
                    }

                    val targetDigest = MessageDigest.getInstance("SHA-256")
                    val copyBuffer = ByteArray(BUFFER_BYTES)
                    var writtenTotal = 0L
                    var lastProgressTime = 0L

                    BufferedOutputStream(FileOutputStream(tempTarget), BUFFER_BYTES).use { out ->
                        while (true) {
                            val op = try {
                                patchIn.readUnsignedByte()
                            } catch (_: EOFException) {
                                throw IOException("Delta patch ended unexpectedly before END opcode.")
                            }

                            when (op) {
                                OP_END -> break
                                OP_COPY -> {
                                    val srcOffset = patchIn.readLong()
                                    val spanLength = patchIn.readLong()
                                    if (srcOffset < 0L || spanLength < 0L || srcOffset + spanLength > baseLength) {
                                        throw SecurityException("Delta COPY instruction exceeds base APK bounds.")
                                    }
                                    baseRaf.seek(srcOffset)
                                    var remaining = spanLength
                                    while (remaining > 0L) {
                                        val step = minOf(copyBuffer.size.toLong(), remaining).toInt()
                                        baseRaf.readFully(copyBuffer, 0, step)
                                        targetDigest.update(copyBuffer, 0, step)
                                        out.write(copyBuffer, 0, step)
                                        remaining -= step
                                        writtenTotal += step
                                        val now = System.currentTimeMillis()
                                        if (onProgress != null && now - lastProgressTime >= 150L) {
                                            lastProgressTime = now
                                            onProgress(writtenTotal, headerTargetSize)
                                        }
                                    }
                                }
                                OP_INSERT_ZSTD, OP_INSERT_ZLIB -> {
                                    val compLen = patchIn.readLong()
                                    val rawLen = patchIn.readLong()
                                    if (compLen <= 0L || rawLen < 0L) {
                                        throw SecurityException("Invalid delta INSERT lengths.")
                                    }
                                    val bounded = BoundedNoCloseInputStream(patchIn, compLen)
                                    val decompStream: InputStream = if (op == OP_INSERT_ZSTD) {
                                        ZstdInputStream(bounded)
                                    } else {
                                        InflaterInputStream(bounded)
                                    }
                                    var rawRead = 0L
                                    decompStream.use { ds ->
                                        while (true) {
                                            val n = ds.read(copyBuffer)
                                            if (n == -1) break
                                            rawRead += n
                                            if (rawRead > rawLen) {
                                                throw SecurityException("Delta INSERT payload exceeded declared uncompressed length.")
                                            }
                                            targetDigest.update(copyBuffer, 0, n)
                                            out.write(copyBuffer, 0, n)
                                            writtenTotal += n
                                        }
                                    }
                                    // Ensure any trailing framing bytes inside bounded sub-stream are drained cleanly
                                    bounded.drainRemaining()
                                    if (rawRead != rawLen) {
                                        throw IOException("Delta INSERT short decompression: expected $rawLen, got $rawRead")
                                    }
                                }
                                else -> throw SecurityException("Unknown delta opcode: $op")
                            }
                        }
                        out.flush()
                    }

                    if (writtenTotal != headerTargetSize) {
                        throw IOException("Reconstructed APK size mismatch: expected $headerTargetSize, got $writtenTotal")
                    }
                    val actualTargetShaHex = targetDigest.digest().toHex()
                    if (!actualTargetShaHex.equals(expectedTargetSha256, ignoreCase = true)) {
                        throw SecurityException("Reconstructed APK failed SHA-256 verification.")
                    }
                }
            }

            if (targetApkFile.exists() && !targetApkFile.delete()) {
                throw IOException("Could not replace old APK update cache file.")
            }
            if (!tempTarget.renameTo(targetApkFile)) {
                throw IOException("Failed to finalize reconstructed APK in cache.")
            }
            onProgress?.invoke(targetApkFile.length(), targetApkFile.length())
            Result.success(targetApkFile)
        } catch (err: Exception) {
            tempTarget.delete()
            Result.failure(err)
        }
    }

    private fun ByteArray.toHex(): String = joinToString("") { "%02x".format(it) }

    /**
     * Exposes at most [remaining] bytes from [delegate] without closing [delegate] when the
     * compression wrapper stream closes.
     */
    private class BoundedNoCloseInputStream(
        private val delegate: InputStream,
        private var remaining: Long
    ) : FilterInputStream(delegate) {
        override fun read(): Int {
            if (remaining <= 0L) return -1
            val b = delegate.read()
            if (b >= 0) remaining -= 1L
            return b
        }

        override fun read(b: ByteArray, off: Int, len: Int): Int {
            if (remaining <= 0L) return -1
            val step = minOf(len.toLong(), remaining).toInt()
            val n = delegate.read(b, off, step)
            if (n > 0) remaining -= n.toLong()
            return n
        }

        fun drainRemaining() {
            val skipBuf = ByteArray(1024)
            while (remaining > 0L) {
                val n = read(skipBuf, 0, minOf(skipBuf.size.toLong(), remaining).toInt())
                if (n <= 0) break
            }
        }

        override fun close() {
            // Deliberately do not close underlying DataInputStream across INSERT chunks
        }
    }
}
