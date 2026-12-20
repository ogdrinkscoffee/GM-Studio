package com.grandmasterstudio.app.auth

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query

@Dao
interface UserDao {
    @Insert(onConflict = OnConflictStrategy.ABORT)
    fun insertUser(user: UserEntity)

    @Query("SELECT * FROM users WHERE email = :normalizedEmail LIMIT 1")
    fun findByEmail(normalizedEmail: String): UserEntity?

    @Query("SELECT * FROM users WHERE userId = :userId LIMIT 1")
    fun findById(userId: String): UserEntity?

    @Query("UPDATE users SET displayName = :displayName WHERE userId = :userId")
    fun updateDisplayName(userId: String, displayName: String): Int

    @Query("UPDATE users SET passwordHash = :passwordHash, salt = :salt WHERE userId = :userId")
    fun updatePassword(userId: String, passwordHash: String, salt: String): Int

    @Query("DELETE FROM users WHERE userId = :userId")
    fun deleteById(userId: String): Int
}
