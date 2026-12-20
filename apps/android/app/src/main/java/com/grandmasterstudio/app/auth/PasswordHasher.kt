package com.grandmasterstudio.app.auth

import android.util.Base64
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

object PasswordHasher {
    private const val ALGORITHM = "PBKDF2WithHmacSHA256"
    private const val SALT_BYTES = 16
    private const val ITERATIONS = 120_000
    private const val KEY_BITS = 256

    data class HashedCredential(
        val hashBase64: String,
        val saltBase64: String
    )

    fun hashNewPassword(password: CharArray): HashedCredential {
        val salt = ByteArray(SALT_BYTES)
        SecureRandom().nextBytes(salt)
        val derived = derive(password, salt)
        return try {
            HashedCredential(
                hashBase64 = Base64.encodeToString(derived, Base64.NO_WRAP),
                saltBase64 = Base64.encodeToString(salt, Base64.NO_WRAP)
            )
        } finally {
            derived.fill(0)
            salt.fill(0)
        }
    }

    fun verify(password: CharArray, saltBase64: String, expectedHashBase64: String): Boolean {
        val salt = try {
            Base64.decode(saltBase64, Base64.NO_WRAP)
        } catch (_: IllegalArgumentException) {
            return false
        }
        val expectedHash = try {
            Base64.decode(expectedHashBase64, Base64.NO_WRAP)
        } catch (_: IllegalArgumentException) {
            return false
        }
        val candidate = derive(password, salt)
        return try {
            MessageDigest.isEqual(candidate, expectedHash)
        } finally {
            candidate.fill(0)
            expectedHash.fill(0)
            salt.fill(0)
        }
    }

    private fun derive(password: CharArray, salt: ByteArray): ByteArray {
        val spec = PBEKeySpec(password, salt, ITERATIONS, KEY_BITS)
        return try {
            SecretKeyFactory.getInstance(ALGORITHM).generateSecret(spec).encoded
        } finally {
            spec.clearPassword()
        }
    }
}
