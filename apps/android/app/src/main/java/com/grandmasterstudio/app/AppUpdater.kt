package com.grandmasterstudio.app

import android.app.PendingIntent
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.Log
import androidx.core.content.FileProvider
import androidx.core.content.pm.PackageInfoCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

data class WebBundleDescriptor(
    val versionCode: Int,
    val versionName: String,
    val url: String,
    val sha256: String,
    val byteSize: Long,
    val minNativeVersionCode: Int,
    val nativeFingerprint: String
)

data class DeltaPatchDescriptor(
    val baseVersionCode: Int,
    val baseVersionName: String,
    val baseSha256: String,
    val url: String,
    val sha256: String,
    val byteSize: Long
)

data class ReleaseManifest(
    val versionCode: Int,
    val versionName: String,
    val apkUrl: String,
    val sha256: String,
    val releaseNotes: String,
    val signerSha256: String? = null,
    val releaseUrl: String? = null,
    val byteSize: Long = -1L,
    val nativeFingerprint: String? = null,
    val webBundle: WebBundleDescriptor? = null,
    val deltas: List<DeltaPatchDescriptor> = emptyList()
)

private sealed class DeliveryPlan {
    data class WebBundle(val bundle: WebBundleDescriptor) : DeliveryPlan()
    data class ApkDelta(val delta: DeltaPatchDescriptor, val installedBaseSha256: String) : DeliveryPlan()
    data object ApkFull : DeliveryPlan()
}

private data class ArchiveValidationError(
    val errorCode: String,
    val message: String
)

private sealed class HttpFetchResult {
    data class Success(val code: Int, val body: String) : HttpFetchResult()
    data class HttpError(val code: Int, val message: String) : HttpFetchResult()
    data class NetworkError(val message: String) : HttpFetchResult()
}

private sealed class ManifestLookupResult {
    data class Found(val manifest: ReleaseManifest) : ManifestLookupResult()
    data class ExternalRelease(
        val versionName: String,
        val releaseUrl: String,
        val releaseNotes: String
    ) : ManifestLookupResult()
    data class ExternalUpToDate(
        val versionName: String,
        val releaseUrl: String?
    ) : ManifestLookupResult()
    data class Unavailable(val errorCode: String, val reason: String) : ManifestLookupResult()
    data class Failure(val errorCode: String, val message: String) : ManifestLookupResult()
}

private sealed class DownloadResult {
    data class Completed(val file: File, val bytesTotal: Long, val sha256Hex: String) : DownloadResult()
    data object Cancelled : DownloadResult()
    data class Failed(val errorCode: String, val message: String) : DownloadResult()
}

data class UpdateStatusSnapshot(
    val status: String = "idle",
    val isManual: Boolean = false,
    val currentVersion: String = BuildConfig.VERSION_NAME,
    val currentVersionCode: Int = BuildConfig.VERSION_CODE,
    val nativeVersion: String = BuildConfig.VERSION_NAME,
    val nativeVersionCode: Int = BuildConfig.VERSION_CODE,
    val latestVersion: String? = null,
    val latestVersionCode: Int? = null,
    val bytesDownloaded: Long = 0L,
    val totalBytes: Long = -1L,
    val progressPercent: Int = 0,
    val releaseNotes: String? = null,
    val expectedSha256: String? = null,
    val installerMode: String? = null,
    val errorCode: String? = null,
    val errorMessage: String? = null,
    val isCancelled: Boolean = false,
    val updateSource: String? = null,
    val releaseUrl: String? = null,
    val updateDelivery: String? = null,
    val downloadBytes: Long = -1L,
    val fullApkBytes: Long = -1L,
    val patchBaseVersionCode: Int? = null
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("status", status)
        put("isManual", isManual)
        put("currentVersion", currentVersion)
        put("currentVersionCode", currentVersionCode)
        put("nativeVersion", nativeVersion)
        put("nativeVersionCode", nativeVersionCode)
        put("latestVersion", latestVersion ?: JSONObject.NULL)
        put("latestVersionCode", latestVersionCode ?: JSONObject.NULL)
        put("bytesDownloaded", bytesDownloaded)
        put("totalBytes", totalBytes)
        put("progressPercent", progressPercent)
        put("releaseNotes", releaseNotes ?: JSONObject.NULL)
        put("expectedSha256", expectedSha256 ?: JSONObject.NULL)
        put("installerMode", installerMode ?: JSONObject.NULL)
        put("errorCode", errorCode ?: JSONObject.NULL)
        put("errorMessage", errorMessage ?: JSONObject.NULL)
        put("isCancelled", isCancelled)
        put("updateSource", updateSource ?: JSONObject.NULL)
        put("releaseUrl", releaseUrl ?: JSONObject.NULL)
        put("updateDelivery", updateDelivery ?: JSONObject.NULL)
        put("downloadBytes", downloadBytes)
        put("fullApkBytes", fullApkBytes)
        put("patchBaseVersionCode", patchBaseVersionCode ?: JSONObject.NULL)
    }
}

class AppUpdater(
    private val context: Context,
    private val onStateChanged: (JSONObject) -> Unit
) {
    companion object {
        private const val TAG = "AppUpdater"
        private const val UPDATES_SUBDIR = "updates"
        private const val MIN_APK_BYTES = 100_000L
        private const val AUTO_CHECK_COOLDOWN_MS = 2 * 60 * 1000L
        private val SHA256_REGEX = Regex("^[0-9a-fA-F]{64}$")
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private val executor: ExecutorService = Executors.newSingleThreadExecutor()
    private val isBusy = AtomicBoolean(false)
    private val cancelRequested = AtomicBoolean(false)

    @Volatile
    private var snapshot = createBaseSnapshot()

    @Volatile
    private var activeManifest: ReleaseManifest? = null

    @Volatile
    private var pendingApkFile: File? = null

    @Volatile
    private var snoozedVersionCode: Int? = null

    @Volatile
    private var snoozedVersionName: String? = null

    @Volatile
    private var lastAutoCheckAtMs: Long = 0L

    @Volatile
    private var forceFullFallbackVersionCode: Int? = null

    init {
        UpdateInstallEvents.setListener { outcome ->
            handlePackageInstallOutcome(outcome)
        }
    }

    private fun effectiveCurrentVersionCode(): Int {
        val ota = WebOtaStore.resolveActiveInfo(context)
        return if (ota != null && ota.versionCode > BuildConfig.VERSION_CODE) {
            ota.versionCode
        } else {
            BuildConfig.VERSION_CODE
        }
    }

    private fun effectiveCurrentVersionName(): String {
        val ota = WebOtaStore.resolveActiveInfo(context)
        return if (ota != null && ota.versionCode > BuildConfig.VERSION_CODE) {
            ota.versionName
        } else {
            BuildConfig.VERSION_NAME
        }
    }

    private fun createBaseSnapshot(status: String = "idle", isManual: Boolean = false): UpdateStatusSnapshot {
        return UpdateStatusSnapshot(
            status = status,
            isManual = isManual,
            currentVersion = effectiveCurrentVersionName(),
            currentVersionCode = effectiveCurrentVersionCode(),
            nativeVersion = BuildConfig.VERSION_NAME,
            nativeVersionCode = BuildConfig.VERSION_CODE
        )
    }

    fun getSnapshotJson(): JSONObject = snapshot.toJson()

    fun dismissForSession(versionCode: Int, versionName: String? = null) {
        if (versionCode > 0) {
            snoozedVersionCode = versionCode
        }
        val resolvedName = versionName?.trim()?.takeIf { it.isNotEmpty() }
            ?: snapshot.latestVersion?.trim()?.takeIf { it.isNotEmpty() }
        if (!resolvedName.isNullOrEmpty()) {
            snoozedVersionName = normalizeVersionTag(resolvedName)
        }
        val activeCode = activeManifest?.versionCode ?: snapshot.latestVersionCode
        if (activeCode == null || versionCode <= 0 || activeCode == versionCode) {
            emitState(
                snapshot.copy(
                    status = "idle",
                    isManual = false,
                    errorCode = null,
                    errorMessage = null,
                    isCancelled = false
                )
            )
        }
    }

    fun checkForUpdatesIfDue(reason: String, minIntervalMs: Long = AUTO_CHECK_COOLDOWN_MS) {
        val currentStatus = snapshot.status
        if (
            currentStatus == "available" ||
            currentStatus == "downloading" ||
            currentStatus == "verifying" ||
            currentStatus == "permission_required" ||
            currentStatus == "installing" ||
            currentStatus == "ready"
        ) {
            return
        }
        if (isBusy.get()) return
        val now = System.currentTimeMillis()
        if (lastAutoCheckAtMs > 0L && now - lastAutoCheckAtMs < minIntervalMs) {
            return
        }
        Log.d(TAG, "Triggering automatic update check ($reason)")
        checkForUpdates(isManual = false)
    }

    fun checkForUpdates(isManual: Boolean) {
        if (isManual) {
            snoozedVersionCode = null
            snoozedVersionName = null
            forceFullFallbackVersionCode = null
        } else {
            lastAutoCheckAtMs = System.currentTimeMillis()
        }

        if (!isBusy.compareAndSet(false, true)) {
            if (isManual) {
                emitState(snapshot.copy(isManual = true))
            }
            return
        }

        if (!isNetworkAvailable()) {
            isBusy.set(false)
            if (isManual) {
                emitState(
                    snapshot.copy(
                        status = "error",
                        isManual = true,
                        errorCode = "offline",
                        errorMessage = "You are offline. Connect to the internet to check for APK updates."
                    )
                )
            }
            return
        }

        cancelRequested.set(false)
        emitState(
            createBaseSnapshot(
                status = "checking",
                isManual = isManual
            )
        )

        executor.execute {
            try {
                val manifest = when (val lookup = fetchLatestManifest()) {
                    is ManifestLookupResult.Found -> lookup.manifest
                    is ManifestLookupResult.ExternalRelease -> {
                        activeManifest = null
                        pendingApkFile = null
                        val normalizedTag = normalizeVersionTag(lookup.versionName)
                        if (!isManual && snoozedVersionName == normalizedTag) {
                            emitState(UpdateStatusSnapshot(status = "idle", isManual = false))
                            return@execute
                        }
                        emitState(
                            UpdateStatusSnapshot(
                                status = "available",
                                isManual = isManual,
                                latestVersion = lookup.versionName,
                                latestVersionCode = null,
                                releaseNotes = lookup.releaseNotes,
                                updateSource = "github_release",
                                releaseUrl = lookup.releaseUrl
                            )
                        )
                        return@execute
                    }
                    is ManifestLookupResult.ExternalUpToDate -> {
                        activeManifest = null
                        pendingApkFile = null
                        emitState(
                            UpdateStatusSnapshot(
                                status = "up_to_date",
                                isManual = isManual,
                                latestVersion = lookup.versionName,
                                latestVersionCode = BuildConfig.VERSION_CODE,
                                progressPercent = 100,
                                updateSource = "github_release",
                                releaseUrl = lookup.releaseUrl
                            )
                        )
                        return@execute
                    }
                    is ManifestLookupResult.Unavailable -> {
                        if (isManual) {
                            emitState(
                                UpdateStatusSnapshot(
                                    status = "unavailable",
                                    isManual = true,
                                    errorCode = lookup.errorCode,
                                    errorMessage = lookup.reason,
                                    releaseUrl = defaultGitHubReleasesUrl()
                                )
                            )
                        } else {
                            emitState(UpdateStatusSnapshot(status = "idle", isManual = false))
                        }
                        return@execute
                    }
                    is ManifestLookupResult.Failure -> {
                        handleCheckFailure(isManual, lookup.errorCode, lookup.message)
                        return@execute
                    }
                }

                val currentEffectiveCode = effectiveCurrentVersionCode()
                val currentEffectiveName = effectiveCurrentVersionName()
                val isNewer = manifest.versionCode > currentEffectiveCode ||
                    (manifest.webBundle != null &&
                        BuildConfig.NATIVE_FINGERPRINT.isNotBlank() &&
                        manifest.webBundle.nativeFingerprint.equals(BuildConfig.NATIVE_FINGERPRINT, ignoreCase = true) &&
                        BuildConfig.VERSION_CODE >= manifest.webBundle.minNativeVersionCode &&
                        manifest.webBundle.versionCode > currentEffectiveCode)

                if (!isNewer) {
                    activeManifest = null
                    pendingApkFile = null
                    emitState(
                        createBaseSnapshot(status = "up_to_date", isManual = isManual).copy(
                            currentVersion = currentEffectiveName,
                            currentVersionCode = currentEffectiveCode,
                            latestVersion = manifest.versionName,
                            latestVersionCode = manifest.versionCode,
                            releaseNotes = manifest.releaseNotes,
                            expectedSha256 = manifest.sha256,
                            progressPercent = 100,
                            updateSource = "in_app_manifest",
                            releaseUrl = manifest.releaseUrl ?: defaultGitHubReleasesUrl(),
                            fullApkBytes = manifest.byteSize
                        )
                    )
                    return@execute
                }

                activeManifest = manifest

                if (!isManual && snoozedVersionCode == manifest.versionCode) {
                    emitState(createBaseSnapshot(status = "idle", isManual = false))
                    return@execute
                }

                val plan = resolveDeliveryPlan(manifest, forceFullApk = forceFullFallbackVersionCode == manifest.versionCode)
                val cachedApk = resolveTargetApkFile(manifest)
                val hasVerifiedCache =
                    plan !is DeliveryPlan.WebBundle &&
                    cachedApk.exists() &&
                    isValidDownloadedApk(cachedApk, manifest) == null

                if (hasVerifiedCache) {
                    pendingApkFile = cachedApk
                }

                val (deliveryTag, plannedDownloadBytes, baseCode) = when (plan) {
                    is DeliveryPlan.WebBundle -> Triple("web_bundle", plan.bundle.byteSize, null)
                    is DeliveryPlan.ApkDelta -> Triple("apk_delta", plan.delta.byteSize, plan.delta.baseVersionCode)
                    is DeliveryPlan.ApkFull -> Triple("apk_full", manifest.byteSize, null)
                }

                val expectedTotal = if (hasVerifiedCache) cachedApk.length() else plannedDownloadBytes
                emitState(
                    createBaseSnapshot(status = "available", isManual = isManual).copy(
                        currentVersion = currentEffectiveName,
                        currentVersionCode = currentEffectiveCode,
                        latestVersion = manifest.versionName,
                        latestVersionCode = manifest.versionCode,
                        releaseNotes = manifest.releaseNotes,
                        expectedSha256 = if (plan is DeliveryPlan.WebBundle) plan.bundle.sha256 else manifest.sha256,
                        bytesDownloaded = if (hasVerifiedCache) cachedApk.length() else 0L,
                        totalBytes = expectedTotal,
                        progressPercent = if (hasVerifiedCache) 100 else 0,
                        updateSource = "in_app_manifest",
                        releaseUrl = manifest.releaseUrl ?: defaultGitHubReleasesUrl(),
                        updateDelivery = if (hasVerifiedCache) "apk_full" else deliveryTag,
                        downloadBytes = expectedTotal,
                        fullApkBytes = manifest.byteSize,
                        patchBaseVersionCode = baseCode
                    )
                )
            } catch (err: Exception) {
                Log.w(TAG, "Update manifest check failed", err)
                handleCheckFailure(
                    isManual,
                    "network_error",
                    err.localizedMessage ?: "Failed to check for APK updates."
                )
            } finally {
                isBusy.set(false)
            }
        }
    }

    fun startUpdateDownload(forceFullApk: Boolean = false) {
        val manifest = activeManifest
        if (manifest == null) {
            checkForUpdates(isManual = true)
            return
        }

        if (!isBusy.compareAndSet(false, true)) {
            return
        }

        if (!isNetworkAvailable()) {
            isBusy.set(false)
            emitState(
                snapshot.copy(
                    status = "error",
                    isManual = true,
                    errorCode = "offline",
                    errorMessage = "You are offline. Reconnect and retry the update download."
                )
            )
            return
        }

        if (forceFullApk) {
            forceFullFallbackVersionCode = manifest.versionCode
        }
        cancelRequested.set(false)

        executor.execute {
            try {
                val updatesDir = getUpdatesDir()
                val targetFile = resolveTargetApkFile(manifest)
                val plan = resolveDeliveryPlan(
                    manifest,
                    forceFullApk = forceFullApk || forceFullFallbackVersionCode == manifest.versionCode
                )

                // Reuse already-verified cached APK if downloading APK update
                if (plan !is DeliveryPlan.WebBundle && targetFile.exists()) {
                    val existingError = isValidDownloadedApk(targetFile, manifest)
                    if (existingError == null) {
                        pendingApkFile = targetFile
                        proceedToInstallerGate(targetFile, manifest, isManual = true)
                        return@execute
                    } else {
                        targetFile.delete()
                    }
                }

                cleanOldUpdates(updatesDir, targetFile.name)

                when (plan) {
                    is DeliveryPlan.WebBundle -> {
                        executeWebBundleUpdate(manifest, plan.bundle, updatesDir)
                        return@execute
                    }
                    is DeliveryPlan.ApkDelta -> {
                        executeDeltaApkUpdate(manifest, plan.delta, plan.installedBaseSha256, updatesDir, targetFile)
                        return@execute
                    }
                    is DeliveryPlan.ApkFull -> {
                        executeFullApkDownload(manifest, targetFile)
                        return@execute
                    }
                }
            } catch (err: Exception) {
                Log.e(TAG, "Unexpected error during APK update download", err)
                emitState(
                    snapshot.copy(
                        status = "error",
                        isManual = true,
                        errorCode = "network_error",
                        errorMessage = err.localizedMessage ?: "Failed to download APK update."
                    )
                )
            } finally {
                isBusy.set(false)
            }
        }
    }

    private fun executeWebBundleUpdate(
        manifest: ReleaseManifest,
        bundle: WebBundleDescriptor,
        updatesDir: File
    ) {
        val zipFile = File(updatesDir, "web-bundle-v${bundle.versionCode}.zip")
        val releaseUrl = manifest.releaseUrl ?: defaultGitHubReleasesUrl()

        emitState(
            createBaseSnapshot(status = "downloading", isManual = true).copy(
                latestVersion = manifest.versionName,
                latestVersionCode = manifest.versionCode,
                releaseNotes = manifest.releaseNotes,
                expectedSha256 = bundle.sha256,
                bytesDownloaded = 0L,
                totalBytes = bundle.byteSize,
                progressPercent = 0,
                updateSource = "in_app_manifest",
                releaseUrl = releaseUrl,
                updateDelivery = "web_bundle",
                downloadBytes = bundle.byteSize,
                fullApkBytes = manifest.byteSize
            )
        )

        val dlResult = downloadAndHashFile(
            bundle.url,
            zipFile,
            expectedTotalBytes = bundle.byteSize
        ) { down, total, pct ->
            emitState(
                createBaseSnapshot(status = "downloading", isManual = true).copy(
                    latestVersion = manifest.versionName,
                    latestVersionCode = manifest.versionCode,
                    releaseNotes = manifest.releaseNotes,
                    expectedSha256 = bundle.sha256,
                    bytesDownloaded = down,
                    totalBytes = total,
                    progressPercent = pct,
                    updateSource = "in_app_manifest",
                    releaseUrl = releaseUrl,
                    updateDelivery = "web_bundle",
                    downloadBytes = total,
                    fullApkBytes = manifest.byteSize
                )
            )
        }

        when (dlResult) {
            is DownloadResult.Cancelled -> {
                zipFile.delete()
                emitState(
                    createBaseSnapshot(status = "available", isManual = true).copy(
                        latestVersion = manifest.versionName,
                        latestVersionCode = manifest.versionCode,
                        releaseNotes = manifest.releaseNotes,
                        expectedSha256 = bundle.sha256,
                        totalBytes = bundle.byteSize,
                        errorCode = "download_cancelled",
                        errorMessage = "Download cancelled; partial file removed.",
                        isCancelled = true,
                        updateSource = "in_app_manifest",
                        releaseUrl = releaseUrl,
                        updateDelivery = "web_bundle",
                        downloadBytes = bundle.byteSize,
                        fullApkBytes = manifest.byteSize
                    )
                )
                return
            }
            is DownloadResult.Failed -> {
                zipFile.delete()
                forceFullFallbackVersionCode = manifest.versionCode
                emitState(
                    createBaseSnapshot(status = "error", isManual = true).copy(
                        latestVersion = manifest.versionName,
                        latestVersionCode = manifest.versionCode,
                        releaseNotes = manifest.releaseNotes,
                        expectedSha256 = manifest.sha256,
                        errorCode = "patch_fallback_available",
                        errorMessage = "${dlResult.message} You can retry using the full APK.",
                        updateSource = "in_app_manifest",
                        releaseUrl = releaseUrl,
                        updateDelivery = "apk_full",
                        downloadBytes = manifest.byteSize,
                        fullApkBytes = manifest.byteSize
                    )
                )
                return
            }
            is DownloadResult.Completed -> {
                emitState(
                    createBaseSnapshot(status = "verifying", isManual = true).copy(
                        latestVersion = manifest.versionName,
                        latestVersionCode = manifest.versionCode,
                        releaseNotes = manifest.releaseNotes,
                        expectedSha256 = bundle.sha256,
                        bytesDownloaded = dlResult.bytesTotal,
                        totalBytes = dlResult.bytesTotal,
                        progressPercent = 100,
                        updateSource = "in_app_manifest",
                        releaseUrl = releaseUrl,
                        updateDelivery = "web_bundle",
                        downloadBytes = dlResult.bytesTotal,
                        fullApkBytes = manifest.byteSize
                    )
                )

                val installResult = WebOtaStore.installBundleZip(
                    context = context,
                    zipFile = dlResult.file,
                    expectedSha256 = bundle.sha256,
                    versionCode = bundle.versionCode,
                    versionName = bundle.versionName,
                    nativeFingerprint = bundle.nativeFingerprint
                )
                dlResult.file.delete()

                installResult.fold(
                    onSuccess = { activeInfo ->
                        emitState(
                            createBaseSnapshot(status = "ready", isManual = true).copy(
                                currentVersion = activeInfo.versionName,
                                currentVersionCode = activeInfo.versionCode,
                                latestVersion = manifest.versionName,
                                latestVersionCode = manifest.versionCode,
                                releaseNotes = manifest.releaseNotes,
                                expectedSha256 = bundle.sha256,
                                installerMode = "web_reload",
                                bytesDownloaded = dlResult.bytesTotal,
                                totalBytes = dlResult.bytesTotal,
                                progressPercent = 100,
                                updateSource = "in_app_manifest",
                                releaseUrl = releaseUrl,
                                updateDelivery = "web_bundle",
                                downloadBytes = dlResult.bytesTotal,
                                fullApkBytes = manifest.byteSize
                            )
                        )
                    },
                    onFailure = { err ->
                        forceFullFallbackVersionCode = manifest.versionCode
                        emitState(
                            createBaseSnapshot(status = "error", isManual = true).copy(
                                latestVersion = manifest.versionName,
                                latestVersionCode = manifest.versionCode,
                                releaseNotes = manifest.releaseNotes,
                                expectedSha256 = manifest.sha256,
                                errorCode = "patch_fallback_available",
                                errorMessage = "${err.localizedMessage ?: "Web bundle verification failed."} You can install the full APK instead.",
                                updateSource = "in_app_manifest",
                                releaseUrl = releaseUrl,
                                updateDelivery = "apk_full",
                                downloadBytes = manifest.byteSize,
                                fullApkBytes = manifest.byteSize
                            )
                        )
                    }
                )
            }
        }
    }

    private fun executeDeltaApkUpdate(
        manifest: ReleaseManifest,
        delta: DeltaPatchDescriptor,
        installedBaseSha256: String,
        updatesDir: File,
        targetApkFile: File
    ) {
        val patchFile = File(updatesDir, "delta-v${delta.baseVersionCode}-to-v${manifest.versionCode}.gmsdelta")
        val releaseUrl = manifest.releaseUrl ?: defaultGitHubReleasesUrl()

        emitState(
            createBaseSnapshot(status = "downloading", isManual = true).copy(
                latestVersion = manifest.versionName,
                latestVersionCode = manifest.versionCode,
                releaseNotes = manifest.releaseNotes,
                expectedSha256 = manifest.sha256,
                bytesDownloaded = 0L,
                totalBytes = delta.byteSize,
                progressPercent = 0,
                updateSource = "in_app_manifest",
                releaseUrl = releaseUrl,
                updateDelivery = "apk_delta",
                downloadBytes = delta.byteSize,
                fullApkBytes = manifest.byteSize,
                patchBaseVersionCode = delta.baseVersionCode
            )
        )

        val dlResult = downloadAndHashFile(
            delta.url,
            patchFile,
            expectedTotalBytes = delta.byteSize
        ) { down, total, pct ->
            emitState(
                createBaseSnapshot(status = "downloading", isManual = true).copy(
                    latestVersion = manifest.versionName,
                    latestVersionCode = manifest.versionCode,
                    releaseNotes = manifest.releaseNotes,
                    expectedSha256 = manifest.sha256,
                    bytesDownloaded = down,
                    totalBytes = total,
                    progressPercent = pct,
                    updateSource = "in_app_manifest",
                    releaseUrl = releaseUrl,
                    updateDelivery = "apk_delta",
                    downloadBytes = total,
                    fullApkBytes = manifest.byteSize,
                    patchBaseVersionCode = delta.baseVersionCode
                )
            )
        }

        when (dlResult) {
            is DownloadResult.Cancelled -> {
                patchFile.delete()
                emitState(
                    createBaseSnapshot(status = "available", isManual = true).copy(
                        latestVersion = manifest.versionName,
                        latestVersionCode = manifest.versionCode,
                        releaseNotes = manifest.releaseNotes,
                        expectedSha256 = manifest.sha256,
                        totalBytes = delta.byteSize,
                        errorCode = "download_cancelled",
                        errorMessage = "Download cancelled; partial patch removed.",
                        isCancelled = true,
                        updateSource = "in_app_manifest",
                        releaseUrl = releaseUrl,
                        updateDelivery = "apk_delta",
                        downloadBytes = delta.byteSize,
                        fullApkBytes = manifest.byteSize,
                        patchBaseVersionCode = delta.baseVersionCode
                    )
                )
                return
            }
            is DownloadResult.Failed -> {
                patchFile.delete()
                forceFullFallbackVersionCode = manifest.versionCode
                emitState(
                    createBaseSnapshot(status = "error", isManual = true).copy(
                        latestVersion = manifest.versionName,
                        latestVersionCode = manifest.versionCode,
                        releaseNotes = manifest.releaseNotes,
                        expectedSha256 = manifest.sha256,
                        errorCode = "patch_fallback_available",
                        errorMessage = "${dlResult.message} Download the full APK to continue.",
                        updateSource = "in_app_manifest",
                        releaseUrl = releaseUrl,
                        updateDelivery = "apk_full",
                        downloadBytes = manifest.byteSize,
                        fullApkBytes = manifest.byteSize
                    )
                )
                return
            }
            is DownloadResult.Completed -> {
                if (!dlResult.sha256Hex.equals(delta.sha256, ignoreCase = true)) {
                    dlResult.file.delete()
                    forceFullFallbackVersionCode = manifest.versionCode
                    emitState(
                        createBaseSnapshot(status = "error", isManual = true).copy(
                            latestVersion = manifest.versionName,
                            latestVersionCode = manifest.versionCode,
                            releaseNotes = manifest.releaseNotes,
                            expectedSha256 = manifest.sha256,
                            errorCode = "patch_fallback_available",
                            errorMessage = "Delta patch checksum mismatch; deleted for safety. You can fall back to the full APK.",
                            updateSource = "in_app_manifest",
                            releaseUrl = releaseUrl,
                            updateDelivery = "apk_full",
                            downloadBytes = manifest.byteSize,
                            fullApkBytes = manifest.byteSize
                        )
                    )
                    return
                }

                emitState(
                    createBaseSnapshot(status = "verifying", isManual = true).copy(
                        latestVersion = manifest.versionName,
                        latestVersionCode = manifest.versionCode,
                        releaseNotes = manifest.releaseNotes,
                        expectedSha256 = manifest.sha256,
                        bytesDownloaded = dlResult.bytesTotal,
                        totalBytes = dlResult.bytesTotal,
                        progressPercent = 10,
                        updateSource = "in_app_manifest",
                        releaseUrl = releaseUrl,
                        updateDelivery = "apk_delta",
                        downloadBytes = dlResult.bytesTotal,
                        fullApkBytes = manifest.byteSize,
                        patchBaseVersionCode = delta.baseVersionCode
                    )
                )

                val baseApkFile = File(context.applicationInfo.sourceDir)
                val patchResult = GmsDeltaPatcher.applyPatch(
                    baseApkFile = baseApkFile,
                    patchFile = dlResult.file,
                    targetApkFile = targetApkFile,
                    installedBaseSha256 = installedBaseSha256,
                    expectedTargetSha256 = manifest.sha256
                ) { written, totalTarget ->
                    val pct = if (totalTarget > 0L) {
                        ((written * 100L) / totalTarget).toInt().coerceIn(10, 99)
                    } else 50
                    emitState(
                        createBaseSnapshot(status = "verifying", isManual = true).copy(
                            latestVersion = manifest.versionName,
                            latestVersionCode = manifest.versionCode,
                            releaseNotes = manifest.releaseNotes,
                            expectedSha256 = manifest.sha256,
                            bytesDownloaded = dlResult.bytesTotal,
                            totalBytes = dlResult.bytesTotal,
                            progressPercent = pct,
                            updateSource = "in_app_manifest",
                            releaseUrl = releaseUrl,
                            updateDelivery = "apk_delta",
                            downloadBytes = dlResult.bytesTotal,
                            fullApkBytes = manifest.byteSize,
                            patchBaseVersionCode = delta.baseVersionCode
                        )
                    )
                }
                dlResult.file.delete()

                val assembledFile = patchResult.getOrElse { err ->
                    targetApkFile.delete()
                    forceFullFallbackVersionCode = manifest.versionCode
                    emitState(
                        createBaseSnapshot(status = "error", isManual = true).copy(
                            latestVersion = manifest.versionName,
                            latestVersionCode = manifest.versionCode,
                            releaseNotes = manifest.releaseNotes,
                            expectedSha256 = manifest.sha256,
                            errorCode = "patch_fallback_available",
                            errorMessage = "Delta reconstruction failed (${err.localizedMessage ?: "base mismatch"}). Use full APK download instead.",
                            updateSource = "in_app_manifest",
                            releaseUrl = releaseUrl,
                            updateDelivery = "apk_full",
                            downloadBytes = manifest.byteSize,
                            fullApkBytes = manifest.byteSize
                        )
                    )
                    return
                }

                val archiveError = verifyArchiveIdentity(
                    assembledFile,
                    manifest.versionCode,
                    manifest.signerSha256
                )
                if (archiveError != null) {
                    assembledFile.delete()
                    emitState(
                        createBaseSnapshot(status = "error", isManual = true).copy(
                            latestVersion = manifest.versionName,
                            latestVersionCode = manifest.versionCode,
                            releaseNotes = manifest.releaseNotes,
                            expectedSha256 = manifest.sha256,
                            errorCode = archiveError.errorCode,
                            errorMessage = archiveError.message,
                            updateSource = "in_app_manifest",
                            releaseUrl = releaseUrl,
                            updateDelivery = "apk_delta",
                            downloadBytes = dlResult.bytesTotal,
                            fullApkBytes = manifest.byteSize
                        )
                    )
                    return
                }

                pendingApkFile = assembledFile
                proceedToInstallerGate(assembledFile, manifest, isManual = true)
            }
        }
    }

    private fun executeFullApkDownload(manifest: ReleaseManifest, targetFile: File) {
        val releaseUrl = manifest.releaseUrl ?: defaultGitHubReleasesUrl()
        emitState(
            createBaseSnapshot(status = "downloading", isManual = true).copy(
                latestVersion = manifest.versionName,
                latestVersionCode = manifest.versionCode,
                releaseNotes = manifest.releaseNotes,
                expectedSha256 = manifest.sha256,
                bytesDownloaded = 0L,
                totalBytes = manifest.byteSize,
                progressPercent = 0,
                updateSource = "in_app_manifest",
                releaseUrl = releaseUrl,
                updateDelivery = "apk_full",
                downloadBytes = manifest.byteSize,
                fullApkBytes = manifest.byteSize
            )
        )

        val downloadResult = downloadAndHashFile(
            manifest.apkUrl,
            targetFile,
            expectedTotalBytes = manifest.byteSize
        ) { down, total, pct ->
            emitState(
                createBaseSnapshot(status = "downloading", isManual = true).copy(
                    latestVersion = manifest.versionName,
                    latestVersionCode = manifest.versionCode,
                    releaseNotes = manifest.releaseNotes,
                    expectedSha256 = manifest.sha256,
                    bytesDownloaded = down,
                    totalBytes = total,
                    progressPercent = pct,
                    updateSource = "in_app_manifest",
                    releaseUrl = releaseUrl,
                    updateDelivery = "apk_full",
                    downloadBytes = total,
                    fullApkBytes = manifest.byteSize
                )
            )
        }

        when (downloadResult) {
            is DownloadResult.Cancelled -> {
                targetFile.delete()
                emitState(
                    createBaseSnapshot(status = "available", isManual = true).copy(
                        latestVersion = manifest.versionName,
                        latestVersionCode = manifest.versionCode,
                        releaseNotes = manifest.releaseNotes,
                        expectedSha256 = manifest.sha256,
                        totalBytes = manifest.byteSize,
                        errorCode = "download_cancelled",
                        errorMessage = "Download cancelled; partial file removed.",
                        isCancelled = true,
                        updateSource = "in_app_manifest",
                        releaseUrl = releaseUrl,
                        updateDelivery = "apk_full",
                        downloadBytes = manifest.byteSize,
                        fullApkBytes = manifest.byteSize
                    )
                )
            }
            is DownloadResult.Failed -> {
                targetFile.delete()
                emitState(
                    createBaseSnapshot(status = "error", isManual = true).copy(
                        latestVersion = manifest.versionName,
                        latestVersionCode = manifest.versionCode,
                        releaseNotes = manifest.releaseNotes,
                        expectedSha256 = manifest.sha256,
                        errorCode = downloadResult.errorCode,
                        errorMessage = downloadResult.message,
                        updateSource = "in_app_manifest",
                        releaseUrl = releaseUrl,
                        updateDelivery = "apk_full",
                        downloadBytes = manifest.byteSize,
                        fullApkBytes = manifest.byteSize
                    )
                )
            }
            is DownloadResult.Completed -> {
                emitState(
                    createBaseSnapshot(status = "verifying", isManual = true).copy(
                        latestVersion = manifest.versionName,
                        latestVersionCode = manifest.versionCode,
                        releaseNotes = manifest.releaseNotes,
                        expectedSha256 = manifest.sha256,
                        bytesDownloaded = downloadResult.bytesTotal,
                        totalBytes = downloadResult.bytesTotal,
                        progressPercent = 100,
                        updateSource = "in_app_manifest",
                        releaseUrl = releaseUrl,
                        updateDelivery = "apk_full",
                        downloadBytes = downloadResult.bytesTotal,
                        fullApkBytes = manifest.byteSize
                    )
                )

                if (!downloadResult.sha256Hex.equals(manifest.sha256, ignoreCase = true)) {
                    downloadResult.file.delete()
                    emitState(
                        createBaseSnapshot(status = "error", isManual = true).copy(
                            latestVersion = manifest.versionName,
                            latestVersionCode = manifest.versionCode,
                            releaseNotes = manifest.releaseNotes,
                            expectedSha256 = manifest.sha256,
                            errorCode = "checksum_mismatch",
                            errorMessage = "Downloaded APK failed SHA-256 verification and was deleted for safety. Please retry.",
                            updateSource = "in_app_manifest",
                            releaseUrl = releaseUrl,
                            updateDelivery = "apk_full",
                            downloadBytes = manifest.byteSize,
                            fullApkBytes = manifest.byteSize
                        )
                    )
                    return
                }

                val archiveError = verifyArchiveIdentity(
                    downloadResult.file,
                    manifest.versionCode,
                    manifest.signerSha256
                )
                if (archiveError != null) {
                    downloadResult.file.delete()
                    emitState(
                        createBaseSnapshot(status = "error", isManual = true).copy(
                            latestVersion = manifest.versionName,
                            latestVersionCode = manifest.versionCode,
                            releaseNotes = manifest.releaseNotes,
                            expectedSha256 = manifest.sha256,
                            errorCode = archiveError.errorCode,
                            errorMessage = archiveError.message,
                            updateSource = "in_app_manifest",
                            releaseUrl = releaseUrl,
                            updateDelivery = "apk_full",
                            downloadBytes = manifest.byteSize,
                            fullApkBytes = manifest.byteSize
                        )
                    )
                    return
                }

                pendingApkFile = downloadResult.file
                proceedToInstallerGate(downloadResult.file, manifest, isManual = true)
            }
        }
    }

    private fun resolveDeliveryPlan(manifest: ReleaseManifest, forceFullApk: Boolean): DeliveryPlan {
        if (!forceFullApk && manifest.webBundle != null) {
            val wb = manifest.webBundle
            val currentFp = BuildConfig.NATIVE_FINGERPRINT.trim().lowercase()
            val effectiveCurCode = effectiveCurrentVersionCode()
            if (
                currentFp.isNotEmpty() &&
                wb.nativeFingerprint.equals(currentFp, ignoreCase = true) &&
                BuildConfig.VERSION_CODE >= wb.minNativeVersionCode &&
                wb.versionCode > effectiveCurCode
            ) {
                return DeliveryPlan.WebBundle(wb)
            }
        }

        if (!forceFullApk && manifest.versionCode > BuildConfig.VERSION_CODE && manifest.deltas.isNotEmpty()) {
            val installedSha = computeInstalledApkSha256()
            if (installedSha != null) {
                val matched = manifest.deltas.firstOrNull { delta ->
                    delta.baseVersionCode == BuildConfig.VERSION_CODE &&
                        delta.baseSha256.equals(installedSha, ignoreCase = true) &&
                        (manifest.byteSize <= 0L || delta.byteSize < manifest.byteSize)
                }
                if (matched != null) {
                    return DeliveryPlan.ApkDelta(matched, installedSha)
                }
            }
        }

        return DeliveryPlan.ApkFull
    }

    private fun computeInstalledApkSha256(): String? {
        val sourcePath = context.applicationInfo?.sourceDir ?: return null
        val apkFile = File(sourcePath)
        if (!apkFile.isFile) return null

        val cacheKey = "${apkFile.absolutePath}|${apkFile.length()}|${apkFile.lastModified()}"
        val prefs = context.getSharedPreferences("app_updater_prefs", Context.MODE_PRIVATE)
        val cachedKey = prefs.getString("installed_apk_key", null)
        val cachedSha = prefs.getString("installed_apk_sha256", null)
        if (cachedKey == cacheKey && !cachedSha.isNullOrBlank() && SHA256_REGEX.matches(cachedSha)) {
            return cachedSha.lowercase()
        }

        val computed = computeFileSha256(apkFile)?.lowercase() ?: return null
        prefs.edit()
            .putString("installed_apk_key", cacheKey)
            .putString("installed_apk_sha256", computed)
            .apply()
        return computed
    }

    fun cancelDownload() {
        cancelRequested.set(true)
    }

    fun installPendingUpdate() {
        val file = pendingApkFile
        val manifest = activeManifest
        if (file == null || !file.exists() || manifest == null) {
            if (manifest != null) {
                startUpdateDownload()
            } else {
                checkForUpdates(isManual = true)
            }
            return
        }
        attemptInstallApk(file, manifest)
    }

    fun openInstallPermissionSettings() {
        val intent = Intent(
            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
            Uri.parse("package:${context.packageName}")
        ).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try {
            context.startActivity(intent)
        } catch (err: ActivityNotFoundException) {
            Log.w(TAG, "Could not launch unknown app sources settings", err)
            emitState(
                snapshot.copy(
                    status = "error",
                    isManual = true,
                    errorCode = "settings_unavailable",
                    errorMessage = "Unable to open Android 'Install unknown apps' settings screen."
                )
            )
        }
    }

    fun onActivityResumed() {
        val file = pendingApkFile
        val manifest = activeManifest
        if (file != null && manifest != null && file.exists()) {
            if (snapshot.status == "permission_required" && canRequestInstalls()) {
                attemptInstallApk(file, manifest)
                return
            }
        }
        checkForUpdatesIfDue("resume")
    }

    fun shutdown() {
        cancelRequested.set(true)
        UpdateInstallEvents.setListener(null)
        executor.shutdownNow()
    }

    private fun proceedToInstallerGate(
        apkFile: File,
        manifest: ReleaseManifest,
        isManual: Boolean
    ) {
        if (canRequestInstalls()) {
            emitState(
                createBaseSnapshot(status = "ready", isManual = isManual).copy(
                    latestVersion = manifest.versionName,
                    latestVersionCode = manifest.versionCode,
                    releaseNotes = manifest.releaseNotes,
                    expectedSha256 = manifest.sha256,
                    bytesDownloaded = apkFile.length(),
                    totalBytes = apkFile.length(),
                    progressPercent = 100,
                    updateDelivery = snapshot.updateDelivery,
                    downloadBytes = snapshot.downloadBytes.takeIf { it > 0 } ?: apkFile.length(),
                    fullApkBytes = manifest.byteSize
                )
            )
            mainHandler.post { launchInstallerWithFallback(apkFile) }
        } else {
            emitState(
                createBaseSnapshot(status = "permission_required", isManual = isManual).copy(
                    latestVersion = manifest.versionName,
                    latestVersionCode = manifest.versionCode,
                    releaseNotes = manifest.releaseNotes,
                    expectedSha256 = manifest.sha256,
                    bytesDownloaded = apkFile.length(),
                    totalBytes = apkFile.length(),
                    progressPercent = 100,
                    errorCode = "permission_denied",
                    errorMessage = "Allow Grandmaster Studio to install unknown apps so Android can apply this update.",
                    updateDelivery = snapshot.updateDelivery,
                    downloadBytes = snapshot.downloadBytes.takeIf { it > 0 } ?: apkFile.length(),
                    fullApkBytes = manifest.byteSize
                )
            )
        }
    }

    private fun attemptInstallApk(apkFile: File, manifest: ReleaseManifest) {
        if (!canRequestInstalls()) {
            emitState(
                snapshot.copy(
                    status = "permission_required",
                    isManual = true,
                    errorCode = "permission_denied",
                    errorMessage = "Allow Grandmaster Studio to install unknown apps in Android Settings."
                )
            )
            openInstallPermissionSettings()
            return
        }

        val recheckError = isValidDownloadedApk(apkFile, manifest)
        if (recheckError != null) {
            apkFile.delete()
            pendingApkFile = null
            emitState(
                snapshot.copy(
                    status = "error",
                    isManual = true,
                    errorCode = recheckError.errorCode,
                    errorMessage = recheckError.message
                )
            )
            return
        }

        launchInstallerWithFallback(apkFile)
    }

    private fun canRequestInstalls(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.packageManager.canRequestPackageInstalls()
        } else {
            true
        }
    }

    private fun launchInstallerWithFallback(apkFile: File) {
        val sessionError = tryPackageInstallerSession(apkFile)
        if (sessionError == null) {
            emitState(
                snapshot.copy(
                    status = "installing",
                    isManual = true,
                    installerMode = "package_installer",
                    progressPercent = 100,
                    errorCode = null,
                    errorMessage = null
                )
            )
            return
        }
        Log.w(TAG, "PackageInstaller session failed ($sessionError); falling back to FileProvider")
        launchFileProviderInstaller(apkFile, sessionError)
    }

    private fun tryPackageInstallerSession(apkFile: File): String? {
        val packageInstaller = context.packageManager.packageInstaller
        var sessionId = -1
        return try {
            val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
                setSize(apkFile.length())
                setAppPackageName(context.packageName)
            }
            sessionId = packageInstaller.createSession(params)
            val session = packageInstaller.openSession(sessionId)
            session.use { activeSession ->
                FileInputStream(apkFile).use { input ->
                    activeSession.openWrite("base.apk", 0, apkFile.length()).use { out ->
                        val buffer = ByteArray(64 * 1024)
                        while (true) {
                            val read = input.read(buffer)
                            if (read == -1) break
                            out.write(buffer, 0, read)
                        }
                        activeSession.fsync(out)
                    }
                }

                val callbackIntent = Intent(context, UpdateInstallReceiver::class.java).apply {
                    action = UpdateInstallReceiver.ACTION_INSTALL_COMMIT
                }
                val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
                val pendingIntent = PendingIntent.getBroadcast(
                    context,
                    sessionId,
                    callbackIntent,
                    flags
                )
                activeSession.commit(pendingIntent.intentSender)
            }
            null
        } catch (err: Exception) {
            if (sessionId != -1) {
                try {
                    packageInstaller.abandonSession(sessionId)
                } catch (abandonErr: Exception) {
                    Log.w(TAG, "Failed to abandon PackageInstaller session $sessionId", abandonErr)
                }
            }
            err.localizedMessage ?: err.javaClass.simpleName
        }
    }

    private fun launchFileProviderInstaller(apkFile: File, priorSessionReason: String?) {
        try {
            val contentUri = FileProvider.getUriForFile(
                context,
                "${context.packageName}.fileprovider",
                apkFile
            )
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(contentUri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            context.startActivity(intent)
            emitState(
                snapshot.copy(
                    status = "installing",
                    isManual = true,
                    installerMode = "file_provider",
                    progressPercent = 100,
                    errorCode = null,
                    errorMessage = null
                )
            )
        } catch (err: Exception) {
            Log.e(TAG, "FileProvider installer fallback failed", err)
            val detail = listOfNotNull(
                priorSessionReason?.takeIf { it.isNotBlank() },
                err.localizedMessage ?: err.javaClass.simpleName
            ).joinToString(" / ")
            emitState(
                snapshot.copy(
                    status = "error",
                    isManual = true,
                    installerMode = "file_provider",
                    errorCode = "installer_fallback_failed",
                    errorMessage = "Could not launch the Android package installer ($detail)."
                )
            )
        }
    }

    private fun handlePackageInstallOutcome(outcome: PackageInstallOutcome) {
        when (outcome) {
            is PackageInstallOutcome.PendingUserAction -> {
                emitState(
                    snapshot.copy(
                        status = "installing",
                        installerMode = "package_installer",
                        errorCode = null,
                        errorMessage = null
                    )
                )
            }
            is PackageInstallOutcome.Succeeded -> {
                emitState(
                    snapshot.copy(
                        status = "up_to_date",
                        installerMode = "package_installer",
                        progressPercent = 100,
                        errorCode = null,
                        errorMessage = null
                    )
                )
            }
            is PackageInstallOutcome.Failed -> {
                val apkFile = pendingApkFile
                if (outcome.shouldFallbackToFileProvider && apkFile != null && apkFile.exists()) {
                    Log.w(TAG, "PackageInstaller reported ${outcome.errorCode}; attempting FileProvider fallback")
                    mainHandler.post { launchFileProviderInstaller(apkFile, outcome.message) }
                    return
                }
                emitState(
                    snapshot.copy(
                        status = "error",
                        isManual = true,
                        installerMode = "package_installer",
                        errorCode = outcome.errorCode,
                        errorMessage = outcome.message
                    )
                )
            }
        }
    }

    private fun getUpdatesDir(): File {
        return File(context.cacheDir, UPDATES_SUBDIR).apply { mkdirs() }
    }

    private fun resolveTargetApkFile(manifest: ReleaseManifest): File {
        val safeTag = manifest.versionName.replace(Regex("[^a-zA-Z0-9._-]"), "_")
        return File(getUpdatesDir(), "grandmaster-studio-v${manifest.versionCode}-$safeTag.apk")
    }

    private fun cleanOldUpdates(updatesDir: File, keepFileName: String) {
        updatesDir.listFiles()?.forEach { old ->
            if (old.name != keepFileName && !old.delete()) {
                Log.w(TAG, "Unable to delete stale cached update file: ${old.name}")
            }
        }
    }

    private fun parseManifestJson(rawBody: String): ManifestLookupResult {
        val json = try {
            JSONObject(rawBody)
        } catch (err: Exception) {
            return ManifestLookupResult.Failure(
                "manifest_invalid_json",
                "Update manifest could not be parsed as JSON: ${err.localizedMessage ?: "invalid format"}"
            )
        }

        if (json.has("available") && !json.optBoolean("available", true)) {
            return ManifestLookupResult.Unavailable(
                "manifest_unavailable",
                json.optString("message").ifBlank { "No newer public APK release is published yet." }
            )
        }

        val versionCode = json.optInt("versionCode", -1)
        val versionName = json.optString("versionName", "").trim()
        val apkUrl = json.optString("apkUrl", "").trim()
        val sha256 = json.optString("sha256", "").trim().lowercase()
        val rawSignerSha256 = json.optString("signerSha256", "").trim().replace(":", "").lowercase()
        val signerSha256 = rawSignerSha256.takeIf { it.isNotEmpty() }
        val notes = json.optString("notes", "").ifBlank { json.optString("releaseNotes", "") }.trim()
        val byteSize = json.optLong("apkBytes", json.optLong("byteSize", -1L))
        val rawNativeFp = json.optString("nativeFingerprint", "").trim().lowercase()
        val nativeFp = rawNativeFp.takeIf { SHA256_REGEX.matches(it) }

        if (versionCode <= 0 || versionName.isEmpty()) {
            return ManifestLookupResult.Failure(
                "manifest_invalid_version",
                "Update manifest is missing a valid positive versionCode or versionName."
            )
        }
        if (!isTrustedDownloadUrl(apkUrl)) {
            return ManifestLookupResult.Failure(
                "untrusted_url",
                "Update download URL failed HTTPS and trusted-host validation."
            )
        }
        if (!SHA256_REGEX.matches(sha256)) {
            return ManifestLookupResult.Failure(
                "manifest_invalid_sha256",
                "Update manifest is missing a valid 64-character SHA-256 checksum and was rejected for safety."
            )
        }
        if (signerSha256 != null && !SHA256_REGEX.matches(signerSha256)) {
            return ManifestLookupResult.Failure(
                "manifest_invalid_signer",
                "Update manifest contains a malformed signerSha256 certificate digest and was rejected."
            )
        }

        val parsedWebBundle = json.optJSONObject("webBundle")?.let { wb ->
            val wbCode = wb.optInt("versionCode", versionCode)
            val wbName = wb.optString("versionName", versionName).trim().ifEmpty { versionName }
            val wbUrl = wb.optString("url", "").trim()
            val wbSha = wb.optString("sha256", "").trim().lowercase()
            val wbBytes = wb.optLong("byteSize", -1L)
            val wbMinNative = wb.optInt("minNativeVersionCode", 1)
            val wbFp = wb.optString("nativeFingerprint", rawNativeFp).trim().lowercase()
            if (
                wbCode > 0 &&
                wbBytes > 0L &&
                isTrustedDownloadUrl(wbUrl) &&
                SHA256_REGEX.matches(wbSha) &&
                SHA256_REGEX.matches(wbFp)
            ) {
                WebBundleDescriptor(
                    versionCode = wbCode,
                    versionName = wbName,
                    url = wbUrl,
                    sha256 = wbSha,
                    byteSize = wbBytes,
                    minNativeVersionCode = wbMinNative,
                    nativeFingerprint = wbFp
                )
            } else {
                null
            }
        }

        val parsedDeltas = buildList {
            val arr = json.optJSONArray("deltas")
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    val d = arr.optJSONObject(i) ?: continue
                    val baseCode = d.optInt("baseVersionCode", -1)
                    val baseName = d.optString("baseVersionName", "").trim()
                    val baseSha = d.optString("baseSha256", "").trim().lowercase()
                    val dUrl = d.optString("url", "").trim()
                    val dSha = d.optString("sha256", "").trim().lowercase()
                    val dBytes = d.optLong("byteSize", -1L)
                    if (
                        baseCode > 0 &&
                        baseCode < versionCode &&
                        dBytes > 0L &&
                        SHA256_REGEX.matches(baseSha) &&
                        isTrustedDownloadUrl(dUrl) &&
                        SHA256_REGEX.matches(dSha)
                    ) {
                        add(
                            DeltaPatchDescriptor(
                                baseVersionCode = baseCode,
                                baseVersionName = baseName,
                                baseSha256 = baseSha,
                                url = dUrl,
                                sha256 = dSha,
                                byteSize = dBytes
                            )
                        )
                    }
                }
            }
        }

        return ManifestLookupResult.Found(
            ReleaseManifest(
                versionCode = versionCode,
                versionName = versionName,
                apkUrl = apkUrl,
                sha256 = sha256,
                releaseNotes = notes,
                signerSha256 = signerSha256,
                releaseUrl = defaultGitHubReleasesUrl(),
                byteSize = byteSize,
                nativeFingerprint = nativeFp,
                webBundle = parsedWebBundle,
                deltas = parsedDeltas
            )
        )
    }

    private fun fetchLatestManifest(): ManifestLookupResult {
        val endpoints = buildList {
            if (BuildConfig.WEB_UPDATE_MANIFEST_URL.startsWith("https://")) {
                add(BuildConfig.WEB_UPDATE_MANIFEST_URL)
            }
            add(BuildConfig.UPDATE_MANIFEST_URL)
        }

        var lastExplicitFailure: ManifestLookupResult.Failure? = null
        var sawUnavailable = false

        for (endpoint in endpoints) {
            when (val res = fetchHttpText(endpoint)) {
                is HttpFetchResult.Success -> {
                    when (val parsed = parseManifestJson(res.body)) {
                        is ManifestLookupResult.Found,
                        is ManifestLookupResult.ExternalRelease,
                        is ManifestLookupResult.ExternalUpToDate -> return parsed
                        is ManifestLookupResult.Unavailable -> sawUnavailable = true
                        is ManifestLookupResult.Failure -> lastExplicitFailure = parsed
                    }
                }
                is HttpFetchResult.HttpError -> {
                    if (res.code == 404 || res.code == 401 || res.code == 403 || res.code == 429) {
                        sawUnavailable = true
                    } else {
                        lastExplicitFailure = ManifestLookupResult.Failure(
                            "network_error",
                            "Update server returned HTTP ${res.code}: ${res.message}"
                        )
                    }
                }
                is HttpFetchResult.NetworkError -> {
                    lastExplicitFailure = ManifestLookupResult.Failure("network_error", res.message)
                }
            }
        }

        // Fallback to GitHub Releases API when apk-version.json is missing, unavailable,
        // or unreachable so users still receive a proactive update popup pointing to GitHub.
        val fallback = fetchGitHubReleaseFallback()
        if (
            fallback is ManifestLookupResult.Found ||
            fallback is ManifestLookupResult.ExternalRelease ||
            fallback is ManifestLookupResult.ExternalUpToDate
        ) {
            return fallback
        }

        if (lastExplicitFailure != null) {
            return lastExplicitFailure
        }
        if (sawUnavailable) {
            return ManifestLookupResult.Unavailable(
                "manifest_unavailable",
                "No newer public APK release manifest (with SHA-256 checksum) is published yet."
            )
        }

        return fallback
    }

    private fun defaultGitHubReleasesUrl(): String {
        return BuildConfig.UPDATE_MANIFEST_URL
            .substringBefore("/releases/latest/download/")
            .let { "$it/releases/latest" }
    }

    private fun normalizeVersionTag(raw: String): String {
        return raw.trim().removePrefix("v").removePrefix("V")
    }

    private fun compareSemver(remote: String, current: String): Int {
        val partsA = normalizeVersionTag(remote)
            .split(".")
            .map { it.takeWhile { ch -> ch.isDigit() }.toIntOrNull() ?: 0 }
        val partsB = normalizeVersionTag(current)
            .split(".")
            .map { it.takeWhile { ch -> ch.isDigit() }.toIntOrNull() ?: 0 }
        val maxLen = maxOf(partsA.size, partsB.size)
        for (i in 0 until maxLen) {
            val va = partsA.getOrElse(i) { 0 }
            val vb = partsB.getOrElse(i) { 0 }
            if (va != vb) return if (va > vb) 1 else -1
        }
        return 0
    }

    private fun parseGitHubReleaseObject(release: JSONObject): ManifestLookupResult? {
        if (release.optBoolean("draft", false)) return null
        val assets = release.optJSONArray("assets")
        var apkDownloadUrl: String? = null
        var manifestAssetUrl: String? = null
        if (assets != null) {
            for (i in 0 until assets.length()) {
                val asset = assets.optJSONObject(i) ?: continue
                val name = asset.optString("name", "").trim()
                val url = asset.optString("browser_download_url", "").trim()
                if (name.equals("apk-version.json", ignoreCase = true) && isTrustedDownloadUrl(url)) {
                    manifestAssetUrl = url
                } else if (name.endsWith(".apk", ignoreCase = true) && isTrustedDownloadUrl(url)) {
                    apkDownloadUrl = url
                }
            }
        }

        val htmlUrl = release.optString("html_url", "").trim()
        val releasePageUrl = when {
            isTrustedDownloadUrl(htmlUrl) -> htmlUrl
            apkDownloadUrl != null -> apkDownloadUrl
            else -> defaultGitHubReleasesUrl()
        }

        if (manifestAssetUrl != null) {
            val mRes = fetchHttpText(manifestAssetUrl)
            if (mRes is HttpFetchResult.Success) {
                val parsed = parseManifestJson(mRes.body)
                if (parsed is ManifestLookupResult.Found) {
                    return ManifestLookupResult.Found(
                        parsed.manifest.copy(releaseUrl = releasePageUrl)
                    )
                }
            }
        }

        val tagName = release.optString("tag_name", "").trim()
        val normalizedTag = normalizeVersionTag(tagName)
        if (normalizedTag.isEmpty()) return null
        val notes = release.optString("body", "").trim()

        return if (compareSemver(normalizedTag, BuildConfig.VERSION_NAME) > 0) {
            ManifestLookupResult.ExternalRelease(
                versionName = normalizedTag,
                releaseUrl = releasePageUrl,
                releaseNotes = notes
            )
        } else {
            ManifestLookupResult.ExternalUpToDate(
                versionName = normalizedTag,
                releaseUrl = releasePageUrl
            )
        }
    }

    private fun fetchGitHubReleaseFallback(): ManifestLookupResult {
        val latestRes = fetchHttpText(BuildConfig.GITHUB_RELEASES_API_URL)
        if (latestRes is HttpFetchResult.Success) {
            try {
                val relObj = JSONObject(latestRes.body)
                val parsed = parseGitHubReleaseObject(relObj)
                if (parsed != null) return parsed
            } catch (err: Exception) {
                Log.w(TAG, "Malformed GitHub latest release response", err)
            }
        }

        val listRes = fetchHttpText(BuildConfig.GITHUB_RELEASES_LIST_API_URL)
        if (listRes is HttpFetchResult.Success) {
            try {
                val arr = JSONArray(listRes.body)
                if (arr.length() > 0) {
                    val first = arr.optJSONObject(0)
                    if (first != null) {
                        val parsed = parseGitHubReleaseObject(first)
                        if (parsed != null) return parsed
                    }
                }
            } catch (err: Exception) {
                Log.w(TAG, "Malformed GitHub releases list response", err)
                return ManifestLookupResult.Failure(
                    "manifest_invalid_json",
                    "Could not parse release feed: ${err.localizedMessage ?: "invalid JSON"}"
                )
            }
        }

        return ManifestLookupResult.Unavailable(
            "manifest_unavailable",
            "No public APK release manifest found yet."
        )
    }

    private fun isTrustedDownloadUrl(rawUrl: String): Boolean {
        val uri = try {
            Uri.parse(rawUrl)
        } catch (err: Exception) {
            Log.w(TAG, "Invalid URL rejected: $rawUrl", err)
            return false
        }
        if (!"https".equals(uri.scheme, ignoreCase = true)) return false
        val host = uri.host?.lowercase() ?: return false
        val webHost = BuildConfig.WEB_APP_HOST.lowercase()
        val devHost = BuildConfig.DEV_WEB_APP_HOST.lowercase()
        val preHost = BuildConfig.PRE_WEB_APP_HOST.lowercase()
        return host == "github.com" ||
            host.endsWith(".github.com") ||
            host == "githubusercontent.com" ||
            host.endsWith(".githubusercontent.com") ||
            (webHost.isNotBlank() && host == webHost) ||
            (devHost.isNotBlank() && host == devHost) ||
            (preHost.isNotBlank() && host == preHost)
    }

    private fun openTrustedConnection(rawUrl: String): Pair<HttpURLConnection?, String?> {
        var currentUrl = rawUrl
        for (hop in 0 until 6) {
            if (!isTrustedDownloadUrl(currentUrl)) {
                return null to "Update URL failed HTTPS or trusted-host verification."
            }
            val conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                connectTimeout = 15_000
                readTimeout = 30_000
                instanceFollowRedirects = false
                setRequestProperty("User-Agent", "GrandmasterStudio-Android/${BuildConfig.VERSION_NAME}")
                setRequestProperty("Cache-Control", "no-cache")
            }
            val code = conn.responseCode
            if (code in 300..399) {
                val location = conn.getHeaderField("Location")
                conn.disconnect()
                if (location.isNullOrBlank()) {
                    return null to "Update server returned a redirect without a Location header."
                }
                currentUrl = URL(URL(currentUrl), location).toString()
                continue
            }
            return conn to null
        }
        return null to "Too many redirects while contacting update server."
    }

    private fun fetchHttpText(rawUrl: String): HttpFetchResult {
        val (conn, connErr) = try {
            openTrustedConnection(rawUrl)
        } catch (err: Exception) {
            Log.w(TAG, "Connection failed for $rawUrl", err)
            return HttpFetchResult.NetworkError(err.localizedMessage ?: "Network connection failed.")
        }
        if (conn == null) {
            return HttpFetchResult.NetworkError(connErr ?: "Untrusted or unreachable update URL.")
        }

        return try {
            val code = conn.responseCode
            if (code !in 200..299) {
                HttpFetchResult.HttpError(code, conn.responseMessage ?: "HTTP error")
            } else {
                val text = conn.inputStream.bufferedReader().use { it.readText() }
                HttpFetchResult.Success(code, text)
            }
        } catch (err: Exception) {
            Log.w(TAG, "HTTP read failed for $rawUrl", err)
            HttpFetchResult.NetworkError(err.localizedMessage ?: "Failed reading update response.")
        } finally {
            conn.disconnect()
        }
    }

    private fun downloadAndHashFile(
        apkUrl: String,
        targetFile: File,
        expectedTotalBytes: Long = -1L,
        onProgress: (bytesDownloaded: Long, totalBytes: Long, percent: Int) -> Unit
    ): DownloadResult {
        val tempFile = File(targetFile.parentFile, "${targetFile.name}.tmp")
        if (tempFile.exists() && !tempFile.delete()) {
            Log.w(TAG, "Could not remove old temp file ${tempFile.name}")
        }

        val (conn, connErr) = try {
            openTrustedConnection(apkUrl)
        } catch (err: Exception) {
            return DownloadResult.Failed("network_error", err.localizedMessage ?: "Failed to connect to download host.")
        }
        if (conn == null) {
            val isTrustIssue = connErr?.contains("verification", ignoreCase = true) == true
            return DownloadResult.Failed(
                if (isTrustIssue) "untrusted_url" else "network_error",
                connErr ?: "Could not open trusted update download connection."
            )
        }

        return try {
            val code = conn.responseCode
            if (code !in 200..299) {
                return DownloadResult.Failed("network_error", "Update download returned HTTP $code.")
            }

            val totalBytes = conn.contentLengthLong.takeIf { it > 0L } ?: expectedTotalBytes
            var downloadedBytes = 0L
            var lastReportedPct = -1
            var lastReportedTime = 0L
            val digest = MessageDigest.getInstance("SHA-256")

            conn.inputStream.use { input ->
                FileOutputStream(tempFile).use { output ->
                    val buffer = ByteArray(16 * 1024)
                    while (true) {
                        if (cancelRequested.get()) {
                            tempFile.delete()
                            return DownloadResult.Cancelled
                        }
                        val read = input.read(buffer)
                        if (read == -1) break
                        digest.update(buffer, 0, read)
                        output.write(buffer, 0, read)
                        downloadedBytes += read

                        val now = System.currentTimeMillis()
                        val pct = if (totalBytes > 0) {
                            ((downloadedBytes * 100L) / totalBytes).toInt().coerceIn(0, 99)
                        } else {
                            0
                        }
                        val shouldEmit = if (totalBytes > 0) {
                            pct >= lastReportedPct + 2 || pct == 99 || now - lastReportedTime >= 250L
                        } else {
                            now - lastReportedTime >= 250L
                        }
                        if (shouldEmit) {
                            lastReportedPct = pct
                            lastReportedTime = now
                            onProgress(downloadedBytes, totalBytes, pct)
                        }
                    }
                    output.flush()
                }
            }

            if (targetFile.exists() && !targetFile.delete()) {
                tempFile.delete()
                return DownloadResult.Failed("storage_error", "Could not replace previous cached APK file.")
            }
            if (!tempFile.renameTo(targetFile)) {
                tempFile.delete()
                return DownloadResult.Failed("storage_error", "Could not finalize downloaded APK in app cache.")
            }

            val computedHex = digest.digest().joinToString("") { "%02x".format(it) }
            DownloadResult.Completed(targetFile, downloadedBytes, computedHex)
        } catch (err: Exception) {
            tempFile.delete()
            if (cancelRequested.get()) {
                return DownloadResult.Cancelled
            }
            Log.w(TAG, "APK stream download failed", err)
            DownloadResult.Failed("network_error", err.localizedMessage ?: "Download interrupted.")
        } finally {
            conn.disconnect()
        }
    }

    private fun isValidDownloadedApk(apkFile: File, manifest: ReleaseManifest): ArchiveValidationError? {
        val archiveErr = verifyArchiveIdentity(apkFile, manifest.versionCode, manifest.signerSha256)
        if (archiveErr != null) return archiveErr
        val actualSha = computeFileSha256(apkFile)
            ?: return ArchiveValidationError(
                "invalid_archive",
                "Could not compute SHA-256 checksum for cached APK."
            )
        if (!actualSha.equals(manifest.sha256, ignoreCase = true)) {
            return ArchiveValidationError(
                "checksum_mismatch",
                "Cached APK failed SHA-256 integrity verification and was removed."
            )
        }
        return null
    }

    private fun computeFileSha256(file: File): String? {
        return try {
            val digest = MessageDigest.getInstance("SHA-256")
            FileInputStream(file).use { input ->
                val buffer = ByteArray(32 * 1024)
                while (true) {
                    val read = input.read(buffer)
                    if (read == -1) break
                    digest.update(buffer, 0, read)
                }
            }
            digest.digest().joinToString("") { "%02x".format(it) }
        } catch (err: Exception) {
            Log.w(TAG, "SHA-256 computation failed for ${file.name}", err)
            null
        }
    }

    private fun getSigningFlags(): Int {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            PackageManager.GET_SIGNING_CERTIFICATES
        } else {
            @Suppress("DEPRECATION")
            PackageManager.GET_SIGNATURES
        }
    }

    private fun extractCertSha256Digests(info: PackageInfo): Set<String> {
        val rawCerts = mutableListOf<ByteArray>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val signingInfo = info.signingInfo
            if (signingInfo != null) {
                signingInfo.apkContentsSigners?.forEach { sig -> rawCerts.add(sig.toByteArray()) }
                if (!signingInfo.hasMultipleSigners()) {
                    signingInfo.signingCertificateHistory?.forEach { sig -> rawCerts.add(sig.toByteArray()) }
                }
            }
        } else {
            @Suppress("DEPRECATION")
            info.signatures?.forEach { sig -> rawCerts.add(sig.toByteArray()) }
        }
        return rawCerts.mapNotNull { bytes ->
            try {
                MessageDigest.getInstance("SHA-256")
                    .digest(bytes)
                    .joinToString("") { "%02x".format(it) }
            } catch (err: Exception) {
                Log.w(TAG, "Failed to hash signing certificate", err)
                null
            }
        }.toSet()
    }

    private fun verifyArchiveIdentity(
        apkFile: File,
        expectedVersionCode: Int,
        expectedSignerSha256: String? = null
    ): ArchiveValidationError? {
        if (!apkFile.exists() || apkFile.length() < MIN_APK_BYTES) {
            return ArchiveValidationError("invalid_archive", "Downloaded APK file is missing or incomplete.")
        }
        val signingFlags = getSigningFlags()
        val info: PackageInfo = try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                context.packageManager.getPackageArchiveInfo(
                    apkFile.absolutePath,
                    PackageManager.PackageInfoFlags.of(signingFlags.toLong())
                )
            } else {
                @Suppress("DEPRECATION")
                context.packageManager.getPackageArchiveInfo(apkFile.absolutePath, signingFlags)
            }
        } catch (err: Exception) {
            Log.w(TAG, "getPackageArchiveInfo failed for ${apkFile.name}", err)
            return ArchiveValidationError("invalid_archive", "Downloaded APK could not be inspected by Android.")
        } ?: return ArchiveValidationError("invalid_archive", "Downloaded file is not a valid Android APK package.")

        if (info.packageName != context.packageName) {
            return ArchiveValidationError(
                "invalid_archive",
                "Downloaded APK package name (${info.packageName}) does not match Grandmaster Studio."
            )
        }
        val archiveVersionCode = PackageInfoCompat.getLongVersionCode(info)
        if (archiveVersionCode < expectedVersionCode.toLong()) {
            return ArchiveValidationError(
                "invalid_archive",
                "Downloaded APK versionCode ($archiveVersionCode) is older than manifest versionCode ($expectedVersionCode)."
            )
        }
        if (archiveVersionCode <= BuildConfig.VERSION_CODE.toLong()) {
            return ArchiveValidationError(
                "invalid_archive",
                "Downloaded APK is not newer than the currently installed build."
            )
        }

        val archiveSigners = extractCertSha256Digests(info)
        if (archiveSigners.isEmpty()) {
            return ArchiveValidationError(
                "installer_conflict",
                "Downloaded APK does not expose a readable signing certificate and was rejected."
            )
        }
        if (expectedSignerSha256 != null && !archiveSigners.contains(expectedSignerSha256.lowercase())) {
            return ArchiveValidationError(
                "installer_conflict",
                "Downloaded APK signing key does not match the release manifest signer digest and was deleted."
            )
        }

        val installedInfo: PackageInfo = try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                context.packageManager.getPackageInfo(
                    context.packageName,
                    PackageManager.PackageInfoFlags.of(signingFlags.toLong())
                )
            } else {
                @Suppress("DEPRECATION")
                context.packageManager.getPackageInfo(context.packageName, signingFlags)
            }
        } catch (err: Exception) {
            Log.w(TAG, "getPackageInfo failed for installed app", err)
            return ArchiveValidationError(
                "invalid_archive",
                "Could not read the currently installed app signing certificate to verify upgrade compatibility."
            )
        }

        val installedSigners = extractCertSha256Digests(installedInfo)
        if (installedSigners.isEmpty() || installedSigners.intersect(archiveSigners).isEmpty()) {
            return ArchiveValidationError(
                "installer_conflict",
                "Update APK was signed with a different key than the installed app. Android requires the same signing key for in-place updates; this download was deleted."
            )
        }
        return null
    }

    private fun isNetworkAvailable(): Boolean {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            ?: return false
        val network = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(network) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    private fun handleCheckFailure(isManual: Boolean, errorCode: String, message: String) {
        if (isManual) {
            emitState(
                snapshot.copy(
                    status = "error",
                    isManual = true,
                    errorCode = errorCode,
                    errorMessage = message
                )
            )
        } else {
            emitState(UpdateStatusSnapshot(status = "idle", isManual = false))
        }
    }

    private fun emitState(next: UpdateStatusSnapshot) {
        snapshot = next
        val json = next.toJson()
        mainHandler.post {
            onStateChanged(json)
        }
    }
}
