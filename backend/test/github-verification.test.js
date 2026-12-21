const assert = require("node:assert/strict")
const { once } = require("node:events")
const { test } = require("node:test")
const express = require("express")

test("GitHub verification requires the callback receipt, browser nonce and initiating session", async (t) => {
    const origin = "https://code-sync-track.vercel.app"
    const writes = []
    const exchanges = []

    const token = (sessionId) => `fixture.${Buffer.from(JSON.stringify({
        session_id: sessionId,
    })).toString("base64url")}.fixture`
    const initiatingToken = token("initiating-session")
    const sessions = new Map([
        [initiatingToken, "initiator"],
        [token("different-session"), "initiator"],
        [token("different-user-session"), "different-user"],
    ])

    const supabasePath = require.resolve("../src/config/supabase")
    const githubPath = require.resolve("../src/services/verification/github")
    const actualGitHub = require(githubPath)
    t.mock.method(actualGitHub, "exchangeCodeForToken", async (code) => {
        exchanges.push(code)
        return { access_token: "provider-token" }
    })
    t.mock.method(actualGitHub, "getGitHubUser", async () => ({
        login: "fixture-github",
        html_url: "https://github.com/fixture-github",
    }))

    require.cache[supabasePath] = { exports: {
        auth: {
            async getUser(bearer) {
                const id = sessions.get(bearer)
                return { data: { user: id ? { id } : null } }
            },
        },
        from(table) {
            assert.equal(table, "platform_accounts")
            return { upsert: async (row) => { writes.push(row); return {} } }
        },
    } }
    const routerPath = require.resolve("../src/routes/verification.routes")
    t.after(() => {
        delete require.cache[routerPath]
        delete require.cache[supabasePath]
    })

    const app = express()
    app.use(express.json(), require(routerPath))
    const server = app.listen(0, "127.0.0.1")
    t.after(() => new Promise((resolve) => server.close(resolve)))
    await once(server, "listening")
    const base = `http://127.0.0.1:${server.address().port}`

    const post = (endpoint, bearer, body) => fetch(`${base}/github/${endpoint}`, {
        method: "POST",
        headers: {
            Origin: origin,
            "Content-Type": "application/json",
            ...(bearer && { Authorization: `Bearer ${bearer}` }),
        },
        body: JSON.stringify(body),
    })

    const start = await post("start", initiatingToken)
    assert.equal(start.status, 200)
    const { state, browserNonce, authorizationUrl } = await start.json()
    assert.equal(new URL(authorizationUrl).searchParams.get("state"), state)
    assert.ok(browserNonce)
    assert.equal(new URL(authorizationUrl).searchParams.has("browserNonce"), false)

    const callback = await fetch(`${base}/github/callback?${new URLSearchParams({
        state, code: "provider-fixture-code",
    })}`, { redirect: "manual" })
    assert.equal(callback.status, 302)
    const destination = new URL(callback.headers.get("Location"))
    assert.equal(destination.origin, origin)
    assert.equal(destination.pathname, "/github-verification")
    const params = new URLSearchParams(destination.hash.slice(1))
    assert.equal(params.get("state"), state)
    const receipt = params.get("receipt")
    assert.ok(receipt)
    assert.equal(destination.href.includes("provider-fixture-code"), false)

    const finish = { state, browserNonce, receipt }
    assert.equal((await post("finish", undefined, finish)).status, 401)
    assert.equal((await post("finish", initiatingToken, { state, receipt })).status, 400)
    assert.equal((await post("finish", initiatingToken, { state, browserNonce })).status, 400)
    assert.equal((await post("finish", token("different-session"), finish)).status, 400)
    assert.equal((await post("finish", token("different-user-session"), finish)).status, 400)
    assert.deepEqual(exchanges, [])
    assert.deepEqual(writes, [])

    // Concurrent completion requests can use the transaction only once.
    const responses = await Promise.all([
        post("finish", initiatingToken, finish),
        post("finish", initiatingToken, finish),
    ])
    assert.deepEqual(responses.map((response) => response.status).sort(), [200, 400])
    assert.deepEqual(exchanges, ["provider-fixture-code"])
    assert.equal(writes.length, 1)
    assert.equal(writes[0].user_id, "initiator")
    assert.equal(writes[0].platform, "GITHUB")
    assert.equal(writes[0].username, "fixture-github")
    assert.equal(writes[0].verification_status, "VERIFIED")
})
