package com.grandmasterstudio.app

import android.content.Context
import android.util.Log
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStream
import java.security.MessageDigest
import java.util.zip.ZipInputStream

data class ActiveWebOtaInfo(
    val versionCode: Int,
    val versionName: String,
    val nativeVersionCode: Int,
    val nativeFingerprint: String,
    val bundleSha256: String,
    val bundleDir: File
)

/**
 * Manages verified Over-The-Air (OTA) Web Bundle assets under filesDir/web_ota.
 *
 * Security & lifecycle invariants:
 * - Only activates bundles whose nativeVersionCode == BuildConfig.VERSION_CODE and
 *   nativeFingerprint == BuildConfig.NATIVE_FINGERPRINT.
 * - Any newer base APK install automatically invalidates and prunes older OTA directories.
 * - Zip extraction enforces canonical path confinement, entry-count caps, and size caps.
 */
object WebOtaStore {
    private const val TAG = "WebOtaStore"
    private const val OTA_ROOT_DIR = "web_ota"
    private const val ACTIVE_META_FILE = "active.json"
    private const val MAX_ENTRY_COUNT = 5_000
    private const val MAX_SINGLE_ENTRY_BYTES = 25L * 1024L * 1024L
    private const val MAX_TOTAL_UNCOMPRESSED_BYTES = 100L * 1024L * 1024L

    @Volatile
    private var cachedInfo: ActiveWebOtaInfo? = null

    @Volatile
    private var cacheLoaded: Boolean = false

    private fun rootDir(context: Context): File {
        return File(context.filesDir, OTA_ROOT_DIR).apply { mkdirs() }
    }

    @Synchronized
    fun resolveActiveInfo(context: Context): ActiveWebOtaInfo? {
        if (cacheLoaded) {
            val current = cachedInfo
            if (current != null && File(current.bundleDir, "index.html").isFile) {
                return current
            }
        }
        cacheLoaded = true
        val root = rootDir(context)
        val metaFile = File(root, ACTIVE_META_FILE)
        if (!metaFile.isFile) {
            cachedInfo = null
            return null
        }

        val parsed = try {
            JSONObject(metaFile.readText(Charsets.UTF_8))
        } catch (err: Exception) {
            Log.w(TAG, "Corrupt Web OTA metadata; clearing", err)
            clearAll(context)
            return null
        }

        val versionCode = parsed.optInt("versionCode", -1)
        val versionName = parsed.optString("versionName", "").trim()
        val nativeVersionCode = parsed.optInt("nativeVersionCode", -1)
        val nativeFingerprint = parsed.optString("nativeFingerprint", "").trim().lowercase()
        val bundleSha256 = parsed.optString("bundleSha256", "").trim().lowercase()
        val dirName = parsed.optString("dirName", "").trim()

        val currentFp = BuildConfig.NATIVE_FINGERPRINT.trim().lowercase()
        val matchesNative =
            nativeVersionCode == BuildConfig.VERSION_CODE &&
                currentFp.isNotEmpty() &&
                nativeFingerprint == currentFp &&
                versionCode > BuildConfig.VERSION_CODE &&
                versionName.isNotEmpty() &&
                dirName.isNotEmpty()

        if (!matchesNative) {
            Log.i(TAG, "Native APK changed or versionCode updated; purging obsolete Web OTA bundle")
            clearAll(context)
            return null
        }

        val bundleDir = try {
            val candidate = File(root, dirName).canonicalFile
            if (!candidate.toPath().startsWith(root.canonicalFile.toPath())) {
                null
            } else {
                candidate
            }
        } catch (_: Exception) {
            null
        }

        if (bundleDir == null || !File(bundleDir, "index.html").isFile) {
            clearAll(context)
            return null
        }

        val info = ActiveWebOtaInfo(
            versionCode = versionCode,
            versionName = versionName,
            nativeVersionCode = nativeVersionCode,
            nativeFingerprint = nativeFingerprint,
            bundleSha256 = bundleSha256,
            bundleDir = bundleDir
        )
        cachedInfo = info
        return info
    }

    fun openAssetStream(context: Context, relativePath: String): InputStream? {
        val active = resolveActiveInfo(context) ?: return null
        val cleaned = relativePath.trimStart('/')
        if (cleaned.isEmpty() || cleaned.contains('\u0000') || cleaned.contains('\\')) {
            return null
        }
        return try {
            val rootCanonical = active.bundleDir.canonicalFile
            val target = File(rootCanonical, cleaned).canonicalFile
            if (!target.toPath().startsWith(rootCanonical.toPath())) {
                return null
            }
            if (!target.isFile) {
                return null
            }
            FileInputStream(target)
        } catch (_: Exception) {
            null
        }
    }

    @Synchronized
    fun installBundleZip(
        context: Context,
        zipFile: File,
        expectedSha256: String,
        versionCode: Int,
        versionName: String,
        nativeFingerprint: String
    ): Result<ActiveWebOtaInfo> {
        val actualSha = computeSha256Hex(zipFile)
            ?: return Result.failure(IllegalStateException("Could not compute SHA-256 of Web bundle."))
        if (!actualSha.equals(expectedSha256, ignoreCase = true)) {
            return Result.failure(SecurityException("Web bundle failed SHA-256 verification."))
        }

        val root = rootDir(context).canonicalFile
        val finalDirName = "bundle_v$versionCode"
        val stagingDir = File(root, "$finalDirName.tmp")
        val finalDir = File(root, finalDirName)

        deleteRecursively(stagingDir)
        if (!stagingDir.mkdirs()) {
            return Result.failure(IllegalStateException("Could not create Web OTA staging directory."))
        }

        try {
            extractZipSafely(zipFile, stagingDir)
            if (!File(stagingDir, "index.html").isFile) {
                deleteRecursively(stagingDir)
                return Result.failure(IllegalStateException("Web bundle archive is missing index.html."))
            }

            deleteRecursively(finalDir)
            if (!stagingDir.renameTo(finalDir)) {
                deleteRecursively(stagingDir)
                return Result.failure(IllegalStateException("Failed to promote verified Web OTA directory."))
            }

            val metaJson = JSONObject().apply {
                put("versionCode", versionCode)
                put("versionName", versionName)
                put("nativeVersionCode", BuildConfig.VERSION_CODE)
                put("nativeFingerprint", nativeFingerprint.lowercase())
                put("bundleSha256", actualSha.lowercase())
                put("dirName", finalDirName)
            }
            val metaTmp = File(root, "$ACTIVE_META_FILE.tmp")
            val metaDest = File(root, ACTIVE_META_FILE)
            metaTmp.writeText(metaJson.toString(), Charsets.UTF_8)
            if (!metaTmp.renameTo(metaDest)) {
                metaDest.writeText(metaJson.toString(), Charsets.UTF_8)
                metaTmp.delete()
            }

            // Clean up older bundle_* directories
            root.listFiles()?.forEach { child ->
                if (child.isDirectory && child.name != finalDirName && child.name.startsWith("bundle_")) {
                    deleteRecursively(child)
                }
            }

            val info = ActiveWebOtaInfo(
                versionCode = versionCode,
                versionName = versionName,
                nativeVersionCode = BuildConfig.VERSION_CODE,
                nativeFingerprint = nativeFingerprint.lowercase(),
                bundleSha256 = actualSha.lowercase(),
                bundleDir = finalDir
            )
            cachedInfo = info
            cacheLoaded = true
            return Result.success(info)
        } catch (err: Exception) {
            deleteRecursively(stagingDir)
            return Result.failure(err)
        }
    }

    @Synchronized
    fun clearAll(context: Context) {
        cachedInfo = null
        cacheLoaded = true
        val root = File(context.filesDir, OTA_ROOT_DIR)
        if (root.exists()) {
            root.listFiles()?.forEach { deleteRecursively(it) }
        }
    }

    private fun extractZipSafely(zipFile: File, destDir: File) {
        val canonicalRoot = destDir.canonicalFile
        val rootPath = canonicalRoot.toPath()
        var entryCount = 0
        var totalBytes = 0L
        val buffer = ByteArray(32 * 1024)

        ZipInputStream(FileInputStream(zipFile).buffered()).use { zis ->
            while (true) {
                val entry = zis.nextEntry ?: break
                entryCount += 1
                if (entryCount > MAX_ENTRY_COUNT) {
                    throw SecurityException("Web bundle exceeded maximum entry limit.")
                }

                val name = entry.name.trimStart('/')
                if (name.isEmpty() || name.contains('\u0000') || name.contains('\\') || name.contains("..")) {
                    throw SecurityException("Blocked unsafe path in Web bundle: ${entry.name}")
                }

                val outFile = File(canonicalRoot, name).canonicalFile
                if (!outFile.toPath().startsWith(rootPath)) {
                    throw SecurityException("Blocked Zip-Slip escape in Web bundle: ${entry.name}")
                }

                if (entry.isDirectory) {
                    if (!outFile.exists() && !outFile.mkdirs()) {
                        throw IllegalStateException("Could not create directory $name")
                    }
                    zis.closeEntry()
                    continue
                }

                outFile.parentFile?.let { parent ->
                    if (!parent.exists() && !parent.mkdirs()) {
                        throw IllegalStateException("Could not create parent directory for $name")
                    }
                }

                var entryBytes = 0L
                FileOutputStream(outFile).buffered().use { fos ->
                    while (true) {
                        val read = zis.read(buffer)
                        if (read == -1) break
                        entryBytes += read
                        totalBytes += read
                        if (entryBytes > MAX_SINGLE_ENTRY_BYTES) {
                            throw SecurityException("Web bundle entry $name exceeded 25 MiB cap.")
                        }
                        if (totalBytes > MAX_TOTAL_UNCOMPRESSED_BYTES) {
                            throw SecurityException("Web bundle total extracted size exceeded 100 MiB cap.")
                        }
                        fos.write(buffer, 0, read)
                    }
                }
                zis.closeEntry()
            }
        }
    }

    private fun computeSha256Hex(file: File): String? {
        return try {
            val digest = MessageDigest.getInstance("SHA-256")
            FileInputStream(file).use { input ->
                val buffer = ByteArray(32 * 1024)
                while (true) {
                    val n = input.read(buffer)
                    if (n == -1) break
                    digest.update(buffer, 0, n)
                }
            }
            digest.digest().joinToString("") { "%02x".format(it) }
        } catch (_: Exception) {
            null
        }
    }

    private fun deleteRecursively(target: File) {
        if (!target.exists()) return
        if (target.isDirectory) {
            target.listFiles()?.forEach { deleteRecursively(it) }
        }
        target.delete()
    }
}
