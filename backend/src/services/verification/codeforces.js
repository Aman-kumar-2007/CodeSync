const crypto = require("crypto")
const { platformFetch } = require("../syncTransport")

const generateVerificationCode = () => {
    return `CS-${crypto
        .randomBytes(4)
        .toString("hex")
        .toUpperCase()}`
}

const hashVerificationCode = (code) => {
    return crypto
        .createHash("sha256")
        .update(code)
        .digest("hex")
}

const getCodeforcesUser = async (handle, signal = AbortSignal.timeout(18000)) => {
    for (let attempt = 0; attempt < 2; attempt++) {
        const response = await platformFetch(
            `https://codeforces.com/api/user.info?handles=${encodeURIComponent(handle)}`,
            { cache: "no-store", signal },
            true // Verification takes priority over waiting background requests.
        )
        if (!response.ok) {
            const error = new Error("Codeforces is temporarily unavailable. Please try again shortly.")
            error.statusCode = 503
            throw error
        }
        const data = await response.json()
        if (data.status === "OK") return data.result?.[0] || null
        const comment = String(data.comment || "")
        if (/not found|does not exist/i.test(comment)) return null
        if (attempt === 0 && /call limit exceeded/i.test(comment)) continue
        const error = new Error("Codeforces is busy. Please try again shortly.")
        error.statusCode = 503
        throw error
    }
}

// Retry a missing code once, allowing the public profile time to update.
const verifyCodeforcesProfile = async (handle, hash) => {
    const signal = AbortSignal.timeout(22000)
    for (let attempt = 0; attempt < 2; attempt++) {
        const user = await getCodeforcesUser(handle, signal)
        if (!user || containsVerificationCode(user.organization, hash)) return user
        if (attempt === 1) return user
        // The shared Codeforces gate also enforces spacing between requests.
    }
}

const containsVerificationCode = (
    organization,
    verificationCodeHash
) => {
    if (!organization || !verificationCodeHash) {
        return false
    }

    const matches = organization.match(
        /CS-[A-F0-9]{8}/gi
    )

    if (!matches) {
        return false
    }

    return matches.some(
        (code) =>
            hashVerificationCode(code.toUpperCase()) ===
            verificationCodeHash
    )
}

module.exports = {
    generateVerificationCode,
    hashVerificationCode,
    getCodeforcesUser,
    verifyCodeforcesProfile,
    containsVerificationCode,
}