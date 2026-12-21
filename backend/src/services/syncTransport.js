// Only the coding-provider modules import this transport. No global fetch override.
const { AsyncLocalStorage } = require("node:async_hooks")
const context = new AsyncLocalStorage()
const delay = (ms, signal) => new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason)
    const onAbort = () => { clearTimeout(timer); reject(signal.reason) }
    const timer = setTimeout(() => { signal?.removeEventListener("abort", onAbort); resolve() }, ms)
    signal?.addEventListener("abort", onAbort, { once: true })
})

async function settleAll(promises) {
    const results = await Promise.allSettled(promises)
    const failure = results.find(r => r.status === "rejected")
    if (failure) throw failure.reason
    return results.map(r => r.value)
}

function runWithSignal(signal, fn) { return context.run({ signal, memo: new Map() }, fn) }

// Deduplicate repeated reads within the same sync, never across users or jobs.
function memoWithinSync(key, fn) {
    const memo = context.getStore()?.memo
    if (!memo) return fn()
    if (!memo.has(key)) memo.set(key, Promise.resolve().then(fn).catch(error => {
        memo.delete(key)
        throw error
    }))
    return memo.get(key)
}

const cfQueue = []
let cfNext = 0, cfTimer = null
function drainCodeforces() {
    clearTimeout(cfTimer)
    cfTimer = null
    if (!cfQueue.length) return
    const wait = cfNext - Date.now()
    if (wait > 0) {
        cfTimer = setTimeout(drainCodeforces, wait)
        return
    }
    const priorityIndex = cfQueue.findIndex(item => item.priority)
    const item = cfQueue.splice(priorityIndex < 0 ? 0 : priorityIndex, 1)[0]
    item.signal?.removeEventListener("abort", item.cancel)
    if (item.signal?.aborted) { item.reject(item.signal.reason); drainCodeforces(); return }
    cfNext = Date.now() + 2100
    item.resolve()
    drainCodeforces()
}
function codeforcesSlot(signal, priority) {
    return new Promise((resolve, reject) => {
        if (signal?.aborted) return reject(signal.reason)
        if (cfQueue.length >= 100) return reject(new Error("Codeforces request queue is busy"))
        const item = { signal, priority, resolve, reject, cancel: () => {
            const index = cfQueue.indexOf(item)
            if (index >= 0) cfQueue.splice(index, 1)
            reject(signal.reason)
            drainCodeforces()
        } }
        signal?.addEventListener("abort", item.cancel, { once: true })
        cfQueue.push(item)
        drainCodeforces()
    })
}


async function platformFetch(input, options = {}, priority = false) {
    const jobSignal = context.getStore()?.signal
    const url = new URL(input instanceof Request ? input.url : input)
    const isCodeforces = url.hostname === "codeforces.com" && url.pathname.startsWith("/api/")
    const callerSignal = options.signal || (input instanceof Request ? input.signal : undefined)
    const signals = [jobSignal, callerSignal].filter(Boolean)
    const parent = signals.length ? AbortSignal.any(signals) : undefined
    const method = String(options.method || (input instanceof Request ? input.method : "GET")).toUpperCase()
    const retryable = method === "GET" || method === "HEAD"
    for (let attempt = 0; ; attempt++) {
        parent?.throwIfAborted()
        if (isCodeforces) await codeforcesSlot(parent, priority)
        const timeout = AbortSignal.timeout(15000)
        const signal = parent ? AbortSignal.any([parent, timeout]) : timeout
        let response
        try {
            response = await globalThis.fetch(input, { ...options, signal })
        } catch (error) {
            if (!retryable || attempt || parent?.aborted || !(timeout.aborted || error instanceof TypeError)) throw error
            await delay(500 + Math.floor(Math.random() * 300), parent)
            continue
        }
        if (!retryable || attempt || ![429, 502, 503, 504].includes(response.status)) return response
        const header = response.headers.get("Retry-After")
        let wait = 750 + Math.floor(Math.random() * 500)
        if (header !== null) {
            const seconds = Number(header)
            const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header) - Date.now()
            if (Number.isFinite(ms)) wait = Math.max(wait, ms)
        }
        // Do not bypass a long upstream Retry-After.
        if (wait > 5000) return response
        await response.body?.cancel().catch(() => {})
        await delay(wait, parent)
    }
}
module.exports = { platformFetch, settleAll, runWithSignal, memoWithinSync }
