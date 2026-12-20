package com.grandmasterstudio.app.auth

import android.content.Context
import android.database.sqlite.SQLiteConstraintException
import android.util.Patterns
import org.json.JSONObject
import java.util.Locale
import java.util.UUID

class LocalAuthRepository(context: Context) {

    companion object {
        private const val MIN_PASSWORD_LENGTH = 8
        private const val MAX_PASSWORD_LENGTH = 128
        private const val MAX_HANDLE_LENGTH = 32
    }

    private val userDao: UserDao = AppDatabase.getInstance(context).userDao()
    private val sessionManager = SessionManager(context)

    fun dispatch(action: String, payloadJson: String): JSONObject {
        val payload = try {
            if (payloadJson.isBlank()) JSONObject() else JSONObject(payloadJson)
        } catch (_: Exception) {
            JSONObject()
        }

        return try {
            when (action) {
                "getSession" -> getSession()
                "signUp" -> signUp(
                    email = payload.optString("email", ""),
                    password = payload.optString("password", ""),
                    displayName = payload.optString("displayName", "")
                )
                "signIn" -> signIn(
                    email = payload.optString("email", ""),
                    password = payload.optString("password", "")
                )
                "signOut" -> signOut()
                "updateDisplayName" -> updateDisplayName(
                    displayName = payload.optString("displayName", "")
                )
                "changePassword" -> changePassword(
                    currentPassword = payload.optString("currentPassword", ""),
                    newPassword = payload.optString("newPassword", "")
                )
                "deleteAccount" -> deleteAccount(
                    currentPassword = payload.optString("currentPassword", "")
                )
                else -> errorResponse("auth/unsupported-action", "Unsupported authentication request.")
            }
        } catch (err: Exception) {
            errorResponse(
                "auth/internal-error",
                err.message?.takeIf { it.isNotBlank() } ?: "Authentication failed."
            )
        }
    }

    private fun getSession(): JSONObject {
        val currentUserId = sessionManager.getCurrentUserId()
            ?: return JSONObject().apply {
                put("ok", true)
                put("user", JSONObject.NULL)
            }

        val entity = userDao.findById(currentUserId)
        if (entity == null) {
            sessionManager.clearSession()
            return JSONObject().apply {
                put("ok", true)
                put("user", JSONObject.NULL)
            }
        }

        return JSONObject().apply {
            put("ok", true)
            put("user", userToJson(entity))
        }
    }

    private fun signUp(email: String, password: String, displayName: String): JSONObject {
        val normalizedEmail = normalizeEmail(email)
            ?: return errorResponse("auth/invalid-email", "Please enter a valid email address.")

        if (password.length < MIN_PASSWORD_LENGTH) {
            return errorResponse(
                "auth/weak-password",
                "Password must be at least $MIN_PASSWORD_LENGTH characters long."
            )
        }
        if (password.length > MAX_PASSWORD_LENGTH) {
            return errorResponse(
                "auth/weak-password",
                "Password must be $MAX_PASSWORD_LENGTH characters or fewer."
            )
        }

        if (userDao.findByEmail(normalizedEmail) != null) {
            return errorResponse(
                "auth/email-already-in-use",
                "An account with this email already exists. Try signing in instead."
            )
        }

        val passwordChars = password.toCharArray()
        val hashed = try {
            PasswordHasher.hashNewPassword(passwordChars)
        } finally {
            passwordChars.fill('\u0000')
        }

        val resolvedName = sanitizeHandle(displayName, normalizedEmail)
        val user = UserEntity(
            userId = UUID.randomUUID().toString(),
            email = normalizedEmail,
            displayName = resolvedName,
            passwordHash = hashed.hashBase64,
            salt = hashed.saltBase64,
            createdAt = System.currentTimeMillis()
        )

        try {
            userDao.insertUser(user)
        } catch (_: SQLiteConstraintException) {
            return errorResponse(
                "auth/email-already-in-use",
                "An account with this email already exists. Try signing in instead."
            )
        }

        sessionManager.setCurrentUserId(user.userId)
        return JSONObject().apply {
            put("ok", true)
            put("user", userToJson(user))
        }
    }

    private fun signIn(email: String, password: String): JSONObject {
        val normalizedEmail = normalizeEmail(email)
            ?: return errorResponse("auth/invalid-email", "Please enter a valid email address.")

        if (password.isEmpty()) {
            return errorResponse("auth/invalid-credential", "Please enter your password.")
        }

        val entity = userDao.findByEmail(normalizedEmail)
            ?: return errorResponse("auth/invalid-credential", "Invalid email or password.")

        val passwordChars = password.toCharArray()
        val verified = try {
            PasswordHasher.verify(passwordChars, entity.salt, entity.passwordHash)
        } finally {
            passwordChars.fill('\u0000')
        }

        if (!verified) {
            return errorResponse("auth/invalid-credential", "Invalid email or password.")
        }

        sessionManager.setCurrentUserId(entity.userId)
        return JSONObject().apply {
            put("ok", true)
            put("user", userToJson(entity))
        }
    }

    private fun signOut(): JSONObject {
        sessionManager.clearSession()
        return JSONObject().apply { put("ok", true) }
    }

    private fun updateDisplayName(displayName: String): JSONObject {
        val currentUserId = sessionManager.getCurrentUserId()
            ?: return errorResponse("auth/not-authenticated", "No active account session.")
        val existing = userDao.findById(currentUserId)
            ?: return errorResponse("auth/not-authenticated", "Account not found on this device.")

        val sanitized = sanitizeHandle(displayName, existing.email)
        userDao.updateDisplayName(currentUserId, sanitized)
        val updated = existing.copy(displayName = sanitized)
        return JSONObject().apply {
            put("ok", true)
            put("user", userToJson(updated))
        }
    }

    private fun changePassword(currentPassword: String, newPassword: String): JSONObject {
        val currentUserId = sessionManager.getCurrentUserId()
            ?: return errorResponse("auth/not-authenticated", "No active account session.")
        val existing = userDao.findById(currentUserId)
            ?: return errorResponse("auth/not-authenticated", "Account not found on this device.")

        val currentChars = currentPassword.toCharArray()
        val verified = try {
            PasswordHasher.verify(currentChars, existing.salt, existing.passwordHash)
        } finally {
            currentChars.fill('\u0000')
        }
        if (!verified) {
            return errorResponse("auth/invalid-credential", "Current password is incorrect.")
        }

        if (newPassword.length < MIN_PASSWORD_LENGTH) {
            return errorResponse(
                "auth/weak-password",
                "New password must be at least $MIN_PASSWORD_LENGTH characters long."
            )
        }
        if (newPassword.length > MAX_PASSWORD_LENGTH) {
            return errorResponse(
                "auth/weak-password",
                "Password must be $MAX_PASSWORD_LENGTH characters or fewer."
            )
        }

        val newChars = newPassword.toCharArray()
        val hashed = try {
            PasswordHasher.hashNewPassword(newChars)
        } finally {
            newChars.fill('\u0000')
        }
        userDao.updatePassword(currentUserId, hashed.hashBase64, hashed.saltBase64)
        return JSONObject().apply { put("ok", true) }
    }

    private fun deleteAccount(currentPassword: String): JSONObject {
        val currentUserId = sessionManager.getCurrentUserId()
            ?: return errorResponse("auth/not-authenticated", "No active account session.")
        val existing = userDao.findById(currentUserId)
            ?: run {
                sessionManager.clearSession()
                return JSONObject().apply { put("ok", true) }
            }

        val currentChars = currentPassword.toCharArray()
        val verified = try {
            PasswordHasher.verify(currentChars, existing.salt, existing.passwordHash)
        } finally {
            currentChars.fill('\u0000')
        }
        if (!verified) {
            return errorResponse("auth/invalid-credential", "Current password is incorrect.")
        }

        userDao.deleteById(currentUserId)
        sessionManager.clearSession()
        return JSONObject().apply { put("ok", true) }
    }

    private fun normalizeEmail(raw: String): String? {
        val trimmed = raw.trim().lowercase(Locale.US)
        if (trimmed.isEmpty() || trimmed.length > 254) return null
        if (!Patterns.EMAIL_ADDRESS.matcher(trimmed).matches()) return null
        return trimmed
    }

    private fun sanitizeHandle(raw: String, email: String): String {
        val cleaned = raw.replace(Regex("[^a-zA-Z0-9_\\-. ]"), "").trim().take(MAX_HANDLE_LENGTH)
        if (cleaned.length >= 2) return cleaned
        val prefix = email.substringBefore('@')
            .replace(Regex("[^a-zA-Z0-9_\\-]"), "")
            .take(MAX_HANDLE_LENGTH)
        return if (prefix.length >= 2) prefix else "GMPlayer"
    }

    private fun userToJson(user: UserEntity): JSONObject {
        return JSONObject().apply {
            put("userId", user.userId)
            put("email", user.email)
            put("displayName", user.displayName)
            put("createdAt", user.createdAt)
        }
    }

    private fun errorResponse(code: String, message: String): JSONObject {
        return JSONObject().apply {
            put("ok", false)
            put("code", code)
            put("error", message)
        }
    }
}
