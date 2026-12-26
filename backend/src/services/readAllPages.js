// PostgREST can cap responses below the requested range. The caller must
// provide a deterministic unique ordering; only an empty page ends the scan.
async function readAllPages(createQuery, pageSize = 500) {
    const rows = []
    while (true) {
        const { data, error } = await createQuery().range(rows.length, rows.length + pageSize - 1)
            .abortSignal(AbortSignal.timeout(20_000))
        if (error) return { data: null, error }
        if (!Array.isArray(data)) return { data: null, error: new Error("Invalid database page") }
        if (!data.length) return { data: rows, error: null }
        rows.push(...data)
    }
}
module.exports = { readAllPages }
