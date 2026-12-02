package app.fichao

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** Device-local contract fixture. Its separate application ID keeps the data isolated. */
class DemoBackend(private val context: Context) : Backend {
    private val vault = Vault(context)

    override fun employers(account: Account) = listOf(Employer("demo", "Fichao Demo"))

    private fun scope(account: Account, company: String) =
        JSONArray(listOf("demo", account.nif, company)).toString()

    override fun history(account: Account, company: String): List<Punch> =
        onlineHistory(account, company).rows("history").map { it.punch() }.sortedBy { it.time }

    private fun onlineHistory(account: Account, company: String): JSONObject {
        if (
            context.getSystemService(android.net.ConnectivityManager::class.java).activeNetwork ==
                null
        )
            throw java.io.IOException()
        return vault.read(scope(account, company))
    }

    override fun punch(account: Account, company: String, punch: Punch) {
        val records = history(account, company)
        if (records.lastOrNull()?.action == punch.action) throw Problem("conflict")
        vault.write(
            scope(account, company),
            JSONObject().put("history", JSONArray((records + punch).map { it.json() })),
        )
    }

    override fun correct(account: Account, company: String, original: Punch, proposed: String) {
        val records =
            history(account, company).map { if (it == original) Punch(proposed, it.action) else it }
        vault.write(
            scope(account, company),
            JSONObject().put("history", JSONArray(records.map { it.json() })),
        )
    }
}
