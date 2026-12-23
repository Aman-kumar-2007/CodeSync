const supabase = require("../config/supabase")

async function inbox(userId, action = "list", id = null, offset = 0) {
    const { data, error } = await supabase.rpc("cs_inbox", {
        p_uid: userId, p_action: action, p_id: id, p_offset: offset,
    }).abortSignal(AbortSignal.timeout(15000))
    if (error) {
        const failure = new Error("Notification operation failed")
        failure.status = error.code === "22023" ? 400 : error.code === "42501" ? 403 : 503
        throw failure
    }
    return data
}
module.exports = {
    getUserNotifications: (uid, offset) => inbox(uid, "list", null, offset),
    markNotificationAsRead: (uid, id) => inbox(uid, "read", id),
    markAllNotificationsAsRead: uid => inbox(uid, "read-all"),
    clearAllNotifications: uid => inbox(uid, "clear"),
}
