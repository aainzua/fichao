package app.fichao

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import org.json.JSONObject

class Vault(context: Context) {
    private val prefs = context.getSharedPreferences("attendance", Context.MODE_PRIVATE)
    private val alias = "fichao.local.v1"

    private fun key(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(alias, null) as? SecretKey)?.let {
            return it
        }
        return KeyGenerator.getInstance("AES", "AndroidKeyStore")
            .apply {
                init(
                    KeyGenParameterSpec.Builder(
                            alias,
                            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
                        )
                        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                        .build()
                )
            }
            .generateKey()
    }

    fun read(id: String): JSONObject {
        val value = prefs.getString(id, null) ?: return JSONObject()
        val parts = value.split('.')
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, Base64.decode(parts[0], 2)))
        return JSONObject(String(cipher.doFinal(Base64.decode(parts[1], 2)), Charsets.UTF_8))
    }

    fun write(id: String, obj: JSONObject) {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key())
        val bytes = cipher.doFinal(obj.toString().toByteArray())
        check(
            prefs
                .edit()
                .putString(
                    id,
                    Base64.encodeToString(cipher.iv, 2) + "." + Base64.encodeToString(bytes, 2),
                )
                .commit()
        )
    }
}
