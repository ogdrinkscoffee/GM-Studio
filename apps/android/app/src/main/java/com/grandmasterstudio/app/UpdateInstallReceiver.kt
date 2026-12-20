package com.grandmasterstudio.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import android.util.Log

/**
 * Result delivered by [UpdateInstallReceiver] after Android processes a
 * [PackageInstaller.Session.commit] call.
 */
sealed class PackageInstallOutcome {
    data object PendingUserAction : PackageInstallOutcome()
    data object Succeeded : PackageInstallOutcome()
    data class Failed(
        val statusCode: Int,
        val errorCode: String,
        val message: String,
        val shouldFallbackToFileProvider: Boolean
    ) : PackageInstallOutcome()
}

/**
 * Lightweight in-process event hub connecting the manifest-registered
 * [UpdateInstallReceiver] back to the active [AppUpdater] instance.
 */
object UpdateInstallEvents {
    @Volatile
    private var listener: ((PackageInstallOutcome) -> Unit)? = null

    fun setListener(callback: ((PackageInstallOutcome) -> Unit)?) {
        listener = callback
    }

    fun dispatch(outcome: PackageInstallOutcome) {
        listener?.invoke(outcome)
    }
}

/**
 * Non-exported receiver for [PackageInstaller] session commit callbacks.
 * Android's system package installer owns replacing and relaunching the app
 * once the user confirms installation.
 */
class UpdateInstallReceiver : BroadcastReceiver() {

    companion object {
        const val ACTION_INSTALL_COMMIT = "com.grandmasterstudio.app.ACTION_APK_INSTALL_COMMIT"
        private const val TAG = "UpdateInstallReceiver"
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ACTION_INSTALL_COMMIT) {
            return
        }

        val status = intent.getIntExtra(
            PackageInstaller.EXTRA_STATUS,
            PackageInstaller.STATUS_FAILURE
        )
        val rawStatusMessage = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)

        when (status) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                val confirmIntent = extractConfirmIntent(intent)
                if (confirmIntent == null) {
                    UpdateInstallEvents.dispatch(
                        PackageInstallOutcome.Failed(
                            statusCode = status,
                            errorCode = "installer_missing_intent",
                            message = "Android did not return a confirmation dialog intent for the update.",
                            shouldFallbackToFileProvider = true
                        )
                    )
                    return
                }
                confirmIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                try {
                    context.startActivity(confirmIntent)
                    UpdateInstallEvents.dispatch(PackageInstallOutcome.PendingUserAction)
                } catch (err: Exception) {
                    Log.w(TAG, "Failed to launch PackageInstaller confirmation UI", err)
                    UpdateInstallEvents.dispatch(
                        PackageInstallOutcome.Failed(
                            statusCode = status,
                            errorCode = "installer_launch_failed",
                            message = "Could not open the Android install confirmation dialog: ${err.localizedMessage ?: err.javaClass.simpleName}",
                            shouldFallbackToFileProvider = true
                        )
                    )
                }
            }

            PackageInstaller.STATUS_SUCCESS -> {
                UpdateInstallEvents.dispatch(PackageInstallOutcome.Succeeded)
            }

            PackageInstaller.STATUS_FAILURE_ABORTED -> {
                UpdateInstallEvents.dispatch(
                    PackageInstallOutcome.Failed(
                        statusCode = status,
                        errorCode = "installer_aborted",
                        message = "Installation was cancelled before completing.",
                        shouldFallbackToFileProvider = false
                    )
                )
            }

            PackageInstaller.STATUS_FAILURE_CONFLICT -> {
                UpdateInstallEvents.dispatch(
                    PackageInstallOutcome.Failed(
                        statusCode = status,
                        errorCode = "installer_conflict",
                        message = "Android blocked the upgrade because the update APK signing key does not match the installed app.",
                        shouldFallbackToFileProvider = false
                    )
                )
            }

            PackageInstaller.STATUS_FAILURE_INCOMPATIBLE -> {
                UpdateInstallEvents.dispatch(
                    PackageInstallOutcome.Failed(
                        statusCode = status,
                        errorCode = "installer_incompatible",
                        message = rawStatusMessage?.takeIf { it.isNotBlank() }
                            ?: "This APK update is incompatible with your device or Android version.",
                        shouldFallbackToFileProvider = false
                    )
                )
            }

            PackageInstaller.STATUS_FAILURE_STORAGE -> {
                UpdateInstallEvents.dispatch(
                    PackageInstallOutcome.Failed(
                        statusCode = status,
                        errorCode = "installer_storage",
                        message = "Not enough free storage space to install the update.",
                        shouldFallbackToFileProvider = false
                    )
                )
            }

            PackageInstaller.STATUS_FAILURE_INVALID -> {
                UpdateInstallEvents.dispatch(
                    PackageInstallOutcome.Failed(
                        statusCode = status,
                        errorCode = "installer_invalid",
                        message = rawStatusMessage?.takeIf { it.isNotBlank() }
                            ?: "Android rejected the downloaded APK as invalid.",
                        shouldFallbackToFileProvider = false
                    )
                )
            }

            PackageInstaller.STATUS_FAILURE_BLOCKED -> {
                UpdateInstallEvents.dispatch(
                    PackageInstallOutcome.Failed(
                        statusCode = status,
                        errorCode = "installer_blocked",
                        message = "Installation was blocked by Android device policy or security settings.",
                        shouldFallbackToFileProvider = true
                    )
                )
            }

            else -> {
                Log.w(TAG, "PackageInstaller commit failed status=$status msg=$rawStatusMessage")
                UpdateInstallEvents.dispatch(
                    PackageInstallOutcome.Failed(
                        statusCode = status,
                        errorCode = "installer_failed",
                        message = rawStatusMessage?.takeIf { it.isNotBlank() }
                            ?: "Android package installer failed (status $status).",
                        shouldFallbackToFileProvider = true
                    )
                )
            }
        }
    }

    private fun extractConfirmIntent(intent: Intent): Intent? {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent.getParcelableExtra(Intent.EXTRA_INTENT)
        }
    }
}
