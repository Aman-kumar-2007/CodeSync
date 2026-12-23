const USERNAME = /^[A-Za-z0-9_][A-Za-z0-9_.-]{2,29}$/;
function profileError(statusCode, message) {
    return Object.assign(new Error(message), { statusCode });
}
function validateIdentity({ fullName, username }) {
    if (typeof fullName !== "string" || !fullName.trim() || fullName.trim().length > 120) {
        throw profileError(400, "Enter a full name between 1 and 120 characters.");
    }
    if (username !== undefined && (typeof username !== "string" || !USERNAME.test(username.trim()))) {
        throw profileError(400, "Username must be 3–30 characters: letters, numbers, underscores, dots or hyphens; start with a letter, number or underscore.");
    }
    return { fullName: fullName.trim(), username: username === undefined ? null : username.trim() };
}
async function saveIdentity(db, userId, input) {
    if (!userId) throw profileError(401, "Authentication required.");
    const { fullName, username } = validateIdentity(input);
    const { data, error } = await db.rpc("cs_update_own_profile", {
        p_uid: userId, p_full_name: fullName, p_username: username,
    });
    if (error) {
        if (error.code === "23505") throw profileError(409, "That username is already taken.");
        if (error.code === "22023") throw profileError(400, "Check your name and username.");
        if (error.code === "42501") throw profileError(403, "Profile update is not available for this account.");
        if (error.code === "P0002") throw profileError(404, "Complete your CodeSync profile first.");
        throw profileError(503, "Profile update is temporarily unavailable. Please try again.");
    }
    return data;
}
function literalUsernamePattern(username) {
    // Match the existing case-insensitive username login, not a LIKE wildcard.
    if (typeof username !== "string" || !username.trim() || /[*\\]/.test(username)) {
        throw profileError(400, "Invalid username.");
    }
    return username.trim().replaceAll("_", "\\_").replaceAll("%", "\\%");
}
module.exports = { validateIdentity, saveIdentity, literalUsernamePattern };
