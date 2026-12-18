const supabase = require("../config/supabase")

const getUserNotifications = async (userId) => {
    if (!userId) {
        throw new Error("User ID is required.")
    }

    const { data, error } = await supabase
        .from("notification_recipients")
        .select(`
            id,
            notification_id,
            is_read,
            read_at,
            created_at,
            notification:notifications (
                id,
                type,
                title,
                message,
                created_at
            )
        `)
        .eq("user_id", userId)
        .order("created_at", {
            ascending: false,
        })

    if (error) {
        throw new Error(
            `Failed to load notifications: ${error.message}`
        )
    }

    const notifications = (data || [])
        .filter((item) => item.notification)
        .map((item) => ({
            id: item.id,
            notificationId: item.notification_id,
            type: item.notification.type,
            title: item.notification.title,
            description: item.notification.message,
            isRead: item.is_read,
            readAt: item.read_at,
            createdAt: item.notification.created_at,
        }))

    const {data: reminders}=await supabase.from("sr_notices").select("id,title,message,created,seen").eq("uid",userId).eq("hidden",false).order("created",{ascending:false}).limit(100)
    for (const row of reminders||[])notifications.push({id:"sr-"+row.id,type:"REVISION",title:row.title,description:row.message,isRead:row.seen,createdAt:row.created})
    notifications.sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt))
    const unreadCount = notifications.filter(
        (notification) => !notification.isRead
    ).length

    return {
        notifications,
        unreadCount,
    }
}


const markNotificationAsRead = async (
    userId,
    recipientId
) => {
    if (!userId || !recipientId) {
        throw new Error(
            "User ID and notification ID are required."
        )
    }

    if(recipientId.startsWith("sr-")){
        const {error}=await supabase.from("sr_notices").update({seen:true}).eq("uid",userId).eq("id",recipientId.slice(3))
        if(error)throw Error("Could not mark reminder")
        return {id:recipientId,is_read:true}
    }
    const { data, error } = await supabase
        .from("notification_recipients")
        .update({
            is_read: true,
            read_at: new Date().toISOString(),
        })
        .eq("id", recipientId)
        .eq("user_id", userId)
        .select("id, is_read, read_at")
        .single()

    if (error) {
        throw new Error(
            `Failed to mark notification as read: ${error.message}`
        )
    }

    return data
}


const markAllNotificationsAsRead = async (userId) => {
    if (!userId) {
        throw new Error("User ID is required.")
    }

    const { error } = await supabase
        .from("notification_recipients")
        .update({
            is_read: true,
            read_at: new Date().toISOString(),
        })
        .eq("user_id", userId)
        .eq("is_read", false)

    if (error) {
        throw new Error(
            `Failed to mark all notifications as read: ${error.message}`
        )
    }

    await supabase.from("sr_notices").update({seen:true}).eq("uid",userId).eq("hidden",false)
    return {
        success: true,
    }
}


const clearAllNotifications = async (userId) => {
    if (!userId) {
        throw new Error("User ID is required.")
    }

    const { error } = await supabase
        .from("notification_recipients")
        .delete()
        .eq("user_id", userId)

    if (error) {
        throw new Error(
            `Failed to clear notifications: ${error.message}`
        )
    }

    await supabase.from("sr_notices").update({hidden:true,seen:true}).eq("uid",userId).eq("hidden",false)
    return {
        success: true,
    }
}


module.exports = {
    getUserNotifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    clearAllNotifications,
}