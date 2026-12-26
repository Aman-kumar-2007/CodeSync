// Authenticated reads only. No retry or shared persistent response cache.
// Bound the entire fetch, including response body consumption.
export function boundedRead(url, options = {}, timeoutMs = 65_000) {
    const timeout = AbortSignal.timeout(timeoutMs)
    const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout
    return fetch(url, { ...options, cache: "no-store", signal })
}
