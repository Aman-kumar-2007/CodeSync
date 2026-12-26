const supabase = require("../config/supabase")

const {
    getLeaderboard,
    invalidateLeaderboard,
} = require("./leaderboard.service")

const {
    getAnalyticsSummary,
} = require("./analytics.service")

const {
    getCombinedDailyActivity,
    readDailyActivity,
} = require("./dailyActivity.service")


const { saveIdentity, validateIdentity, literalUsernamePattern } = require("./profileIdentity");

const PROFILE_BUCKET = "profile-images"

const ALLOWED_IMAGE_TYPES = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
}

const MAX_IMAGE_SIZE = 5 * 1024 * 1024


/* ============================================================= */
/* GET PUBLIC STUDENT PROFILE                                   */
/* ============================================================= */

const getStudentProfile = async (username, ownerId = null, includeFeatured = false) => {
    const query = supabase.from("users").select("id, username, profile_setup_completed");
    const { data: user, error: userError } = await (
        ownerId ? query.eq("id", ownerId) : query.ilike("username", literalUsernamePattern(username))
    ).maybeSingle();

    if (userError) {
        throw new Error(
            `Failed to load user: ${userError.message}`
        )
    }

    if (!user || (!ownerId && user.username?.toLowerCase() !== username.trim().toLowerCase())) {
        const error = new Error(
            "Student not found."
        )

        error.statusCode = 404
        throw error
    }

    const userId = user.id
    if (!ownerId && (!user.profile_setup_completed || !(await require("./studentAccess").studentAllowed(userId)))) throw Object.assign(Error("Student not found."),{statusCode:404});


    /* ========================================================= */
    /* STUDENT PROFILE                                           */
    /* ========================================================= */

    // Share this request’s immutable activity snapshot; no cross-user or cross-request cache.
    const dailyRead = readDailyActivity(userId)
    const [
        {data: profile,error: profileError},
        {data: accounts,error: accountsError},
        {data: socialAccounts,error: socialError},
        leaderboardData, analytics,
        {data: studentAnalytics,error: studentAnalyticsError},
        activity, featuredBadges,
    ] = await Promise.all([
        supabase
        .from("student_profiles")
        .select(
            `
            user_id,
            full_name,
            profile_image,
            branch, college, degree, academic_year, graduation_year, bio
            `
        )
        .eq("user_id", userId)
        .maybeSingle(),
        supabase
        .from("platform_accounts")
        .select(
            `
            id,
            platform,
            username,
            profile_url,
            verification_status
            `
        )
        .eq("user_id", userId)
        .eq(
            "verification_status",
            "VERIFIED"
        ),
        supabase
        .from("social_accounts")
        .select(
            "platform, username, profile_url"
        )
        .eq("user_id", userId),
        getLeaderboard(userId),
        getAnalyticsSummary(userId, dailyRead),
        supabase
        .from("student_analytics")
        .select(
            "current_streak, max_streak"
        )
        .eq("user_id", userId)
        .maybeSingle(),
        getCombinedDailyActivity(userId, dailyRead),
        includeFeatured ? Promise.resolve().then(()=>require("../achievements/service").featured(userId)).catch(e=>{
            console.warn("[badges] unable to load featured badges", e.code || e.name);
            return [];
        }) : Promise.resolve(undefined),
    ]);

    if (profileError) {
        throw new Error(
            `Failed to load student profile: ${profileError.message}`
        )
    }


    /* ========================================================= */
    /* VERIFIED PLATFORM ACCOUNTS                                */
    /* ========================================================= */

    if (accountsError) {
        throw new Error(
            `Failed to load platform accounts: ${accountsError.message}`
        )
    }


    /* ========================================================= */
    /* PLATFORM STATS                                            */
    /* ========================================================= */

    const accountIds =
        (accounts || []).map(
            (account) => account.id
        )

    let platformStats = []

    if (accountIds.length > 0) {
        const {
            data,
            error: statsError,
        } = await supabase
            .from("platform_stats")
            .select(
                `
                platform_account_id,
                problems_solved,
                basic_solved,
                easy_solved,
                medium_solved,
                hard_solved,
                current_rating,
                max_rating,
                contest_count,
                contributions,
                repository_count
                `
            )
            .in(
                "platform_account_id",
                accountIds
            )

        if (statsError) {
            throw new Error(
                `Failed to load platform stats: ${statsError.message}`
            )
        }

        platformStats = data || []
    }


    const statsMap = new Map(
        platformStats.map((stats) => [
            stats.platform_account_id,
            stats,
        ])
    )


    const platforms = {}


    for (const account of accounts || []) {
        const stats =
            statsMap.get(account.id) || {}

        platforms[account.platform] = {
            statsReady: statsMap.has(account.id),
            username:
                account.username,

            profileUrl:
                account.profile_url,

            solved:
                stats.problems_solved || 0,

            basicSolved:
                stats.basic_solved || 0,

            easySolved:
                stats.easy_solved || 0,

            mediumSolved:
                stats.medium_solved || 0,

            hardSolved:
                stats.hard_solved || 0,

            rating:
                stats.current_rating ?? null,

            maxRating:
                stats.max_rating ?? null,

            contests:
                stats.contest_count || 0,

            contributions:
                stats.contributions || 0,

            repositories:
                stats.repository_count || 0,
        }
    }


    /* ========================================================= */
    /* SOCIAL ACCOUNTS                                           */
    /* ========================================================= */

    let social = {}

    if (socialError) {
        console.warn(
            "Social accounts could not be loaded:",
            socialError.message
        )
    } else {
        for (
            const account of socialAccounts || []
        ) {
            social[account.platform] = {
                username:
                    account.username,

                profileUrl:
                    account.profile_url,
            }
        }
    }


    /* ========================================================= */
    /* LEADERBOARD                                               */
    /* ========================================================= */


    const leaderboardStudent =
        leaderboardData.leaderboard.find(
            (student) =>
                student.userId === userId
        )


    /* ========================================================= */
    /* ANALYTICS                                                 */
    /* ========================================================= */


    if (studentAnalyticsError) {
        console.warn(
            "Student analytics could not be loaded:",
            studentAnalyticsError.message
        )
    }


    /* ========================================================= */
    /* CODING ACTIVITY                                           */
    /* ========================================================= */



    /* ========================================================= */
    /* FINAL RESPONSE                                            */
    /* ========================================================= */

    return {
        profile: {
            userId,

            username:
                user.username,

            name:
                profile?.full_name ||
                "Student",

            avatar:
                profile?.profile_image ||
                null,

            branch: profile?.branch || null,
            college: profile?.college ?? null,
            degree: profile?.degree ?? null,
            academicYear: profile?.academic_year ?? null,
            graduationYear: profile?.graduation_year ?? null,
            bio: profile?.bio ?? null,
        },

        ranking: {
            rank:
                leaderboardStudent?.rank ||
                null,

            score:
                leaderboardStudent?.score ||
                0,

            // Personal solved count must not wait for the shared leaderboard TTL.
            solved: analytics?.summary?.totalProblemsSolved ??
                Object.entries(platforms).filter(([key]) => key !== "GITHUB")
                    .reduce((total, [, entry]) => total + (Number(entry.solved) || 0), 0),
        },

        streak: {
            current:
                studentAnalytics?.current_streak ??
                analytics?.summary?.streak ??
                0,

            max:
                studentAnalytics?.max_streak ??
                0,
        },

        platforms,

        social,

        topics:
            analytics?.topicProgress ||
            [],

        contests:
            analytics?.summary
                ?.totalContests ||
            0,

        lastActiveAt:
            analytics?.summary
                ?.lastActiveAt ||
            null,

        activity,
        ...(includeFeatured ? {featuredBadges} : {}),
    }
}


/* ============================================================= */
/* GET MY PROFILE                                                */
/* ============================================================= */

const getMyProfile = async (userId) => {
    if (!userId) {
        const error = new Error(
            "User ID is required."
        )

        error.statusCode = 400
        throw error
    }

    return getStudentProfile(null, userId)

}


/* ============================================================= */
/* UPDATE MY PROFILE                                             */
/* ============================================================= */

const updateMyProfile = async (userId, input) => {
    let identity;
    if (input.academics === undefined) identity = await saveIdentity(supabase, userId, input);
    else {
        const {fullName,username}=validateIdentity(input);
        const {data,error}=await supabase.rpc("cs_update_own_profile_academic",{p_uid:userId,p_full_name:fullName,p_username:username,p_details:input.academics});
        if(error) {
            const statusCode=error.code==="23505"?409:error.code==="42501"?403:["22023","23514","22P02"].includes(error.code)?400:503;
            throw Object.assign(Error(statusCode===409?"That username is already taken.":statusCode===400?"Check all required academic details.":statusCode===403?"Profile update is not available for this account.":"Profile update is temporarily unavailable."),{statusCode});
        }
        identity=data;
    }
    await invalidateLeaderboard();
    try {
        // Preserve the existing response contract whenever stats are available.
        return await getMyProfile(userId);
    } catch {
        // Identity is already committed. Do not report a failed rename just
        // because an unrelated platform analytics query is temporarily down.
        return { profile: identity };
    }
}


/* ============================================================= */
/* UPLOAD PROFILE PHOTO                                          */
/* ============================================================= */

const uploadProfilePhoto = async (
    userId,
    file
) => {
    if (!userId) {
        const error = new Error(
            "User ID is required."
        )

        error.statusCode = 400
        throw error
    }

    if (!file) {
        const error = new Error(
            "Profile photo is required."
        )

        error.statusCode = 400
        throw error
    }

    const extension =
        ALLOWED_IMAGE_TYPES[
            file.mimetype
        ]

    if (!extension) {
        const error = new Error(
            "Only JPG, PNG and WEBP images are allowed."
        )

        error.statusCode = 400
        throw error
    }

    if (file.size > MAX_IMAGE_SIZE) {
        const error = new Error(
            "Profile photo must be smaller than 5MB."
        )

        error.statusCode = 400
        throw error
    }


    /* Remove previous images */

    const possibleOldFiles = [
        `${userId}/profile.jpg`,
        `${userId}/profile.png`,
        `${userId}/profile.webp`,
    ]

    const {
        error: removeError,
    } = await supabase
        .storage
        .from(PROFILE_BUCKET)
        .remove(
            possibleOldFiles
        )

    if (removeError) {
        console.warn(
            "Previous profile image could not be removed:",
            removeError.message
        )
    }


    /* Upload new image */

    const filePath =
        `${userId}/profile.${extension}`

    const {
        error: uploadError,
    } = await supabase
        .storage
        .from(PROFILE_BUCKET)
        .upload(
            filePath,
            file.buffer,
            {
                contentType:
                    file.mimetype,

                cacheControl:
                    "3600",

                upsert:
                    true,
            }
        )

    if (uploadError) {
        throw new Error(
            `Failed to upload profile photo: ${uploadError.message}`
        )
    }


    /* Public URL */

    const {
        data: publicUrlData,
    } = supabase
        .storage
        .from(PROFILE_BUCKET)
        .getPublicUrl(
            filePath
        )

    const profileImage =
        publicUrlData?.publicUrl

    if (!profileImage) {
        throw new Error(
            "Failed to generate profile image URL."
        )
    }


    /* Save URL */

    const {
        error: profileUpdateError,
    } = await supabase
        .from("student_profiles")
        .update({
            profile_image:
                profileImage,
        })
        .eq(
            "user_id",
            userId
        )

    if (profileUpdateError) {
        throw new Error(
            `Failed to save profile image: ${profileUpdateError.message}`
        )
    }

    return {
        success: true,
        avatar: profileImage,
    }
}


/* ============================================================= */
/* REMOVE PROFILE PHOTO                                          */
/* ============================================================= */

const removeProfilePhoto = async (
    userId
) => {
    if (!userId) {
        const error = new Error(
            "User ID is required."
        )

        error.statusCode = 400
        throw error
    }

    const files = [
        `${userId}/profile.jpg`,
        `${userId}/profile.png`,
        `${userId}/profile.webp`,
    ]

    const {
        error: storageError,
    } = await supabase
        .storage
        .from(PROFILE_BUCKET)
        .remove(files)

    if (storageError) {
        throw new Error(
            `Failed to remove profile photo: ${storageError.message}`
        )
    }

    const {
        error: profileError,
    } = await supabase
        .from("student_profiles")
        .update({
            profile_image:
                null,
        })
        .eq(
            "user_id",
            userId
        )

    if (profileError) {
        throw new Error(
            `Failed to remove profile photo: ${profileError.message}`
        )
    }

    return {
        success: true,
        avatar: null,
    }
}


/* ============================================================= */
/* REMOVE CODING PLATFORM ACCOUNT                                */
/* ============================================================= */

const removePlatformAccount = async (
    userId,
    platform
) => {
    if (!userId) {
        const error = new Error(
            "User ID is required."
        )

        error.statusCode = 400
        throw error
    }

    const cleanPlatform =
        platform
            ?.trim()
            .toUpperCase()

    const allowedPlatforms = [
        "LEETCODE",
        "CODEFORCES",
        "GFG",
        "GITHUB",
    ]

    if (
        !allowedPlatforms.includes(
            cleanPlatform
        )
    ) {
        const error = new Error(
            "Unsupported coding platform."
        )

        error.statusCode = 400
        throw error
    }


    /* Find account */

    const {
        data: account,
        error: accountError,
    } = await supabase
        .from("platform_accounts")
        .select("id")
        .eq(
            "user_id",
            userId
        )
        .eq(
            "platform",
            cleanPlatform
        )
        .maybeSingle()

    if (accountError) {
        throw new Error(
            `Failed to find platform account: ${accountError.message}`
        )
    }

    if (!account) {
        return getMyProfile(userId)
    }


    /* Remove stats */

    const {
        error: statsError,
    } = await supabase
        .from("platform_stats")
        .delete()
        .eq(
            "platform_account_id",
            account.id
        )

    if (statsError) {
        throw new Error(
            `Failed to remove platform stats: ${statsError.message}`
        )
    }


    /* Remove daily activity */

    const {
        error: activityError,
    } = await supabase
        .from("daily_activity")
        .delete()
        .eq(
            "user_id",
            userId
        )
        .eq(
            "platform",
            cleanPlatform
        )

    if (activityError) {
        console.warn(
            "Platform activity could not be removed:",
            activityError.message
        )
    }


    /* Remove account */

    const {
        error: deleteError,
    } = await supabase
        .from("platform_accounts")
        .delete()
        .eq(
            "id",
            account.id
        )
        .eq(
            "user_id",
            userId
        )

    if (deleteError) {
        throw new Error(
            `Failed to disconnect platform: ${deleteError.message}`
        )
    }

    return getMyProfile(userId)
}


/* ============================================================= */
/* SAVE SOCIAL ACCOUNT                                           */
/* ============================================================= */

const saveSocialAccount = async (
    userId,
    {
        platform,
        username,
    }
) => {
    if (!userId) {
        throw new Error(
            "User ID is required."
        )
    }

    const cleanPlatform =
        platform
            ?.trim()
            .toUpperCase()

    const cleanUsername =
        username
            ?.trim()
            .replace(
                /^@/,
                ""
            )

    if (!cleanPlatform) {
        throw new Error(
            "Social platform is required."
        )
    }

    if (!cleanUsername) {
        throw new Error(
            "Social username is required."
        )
    }


    const buildUrl = {
        LINKEDIN: (value) =>
            `https://www.linkedin.com/in/${encodeURIComponent(value)}`,

        X: (value) =>
            `https://x.com/${encodeURIComponent(value)}`,

        INSTAGRAM: (value) =>
            `https://www.instagram.com/${encodeURIComponent(value)}`,

        YOUTUBE: (value) =>
            `https://youtube.com/@${encodeURIComponent(value)}`,
    }


    const profileUrl =
        buildUrl[
            cleanPlatform
        ]?.(
            cleanUsername
        )

    if (!profileUrl) {
        throw new Error(
            "Unsupported social platform."
        )
    }


    const {
        error,
    } = await supabase
        .from("social_accounts")
        .upsert(
            {
                user_id:
                    userId,

                platform:
                    cleanPlatform,

                username:
                    cleanUsername,

                profile_url:
                    profileUrl,
            },
            {
                onConflict:
                    "user_id,platform",
            }
        )

    if (error) {
        throw new Error(
            `Failed to save social account: ${error.message}`
        )
    }

    return getMyProfile(userId)
}

/* ============================================================= */
/* REMOVE SOCIAL ACCOUNT                                         */
/* ============================================================= */

const removeSocialAccount = async (
    userId,
    platform
) => {
    if (!userId) {
        throw new Error(
            "User ID is required."
        )
    }

    const cleanPlatform =
        platform
            ?.trim()
            .toUpperCase()

    if (!cleanPlatform) {
        throw new Error(
            "Social platform is required."
        )
    }

    const {
        error,
    } = await supabase
        .from("social_accounts")
        .delete()
        .eq(
            "user_id",
            userId
        )
        .eq(
            "platform",
            cleanPlatform
        )

    if (error) {
        throw new Error(
            `Failed to remove social account: ${error.message}`
        )
    }

    return getMyProfile(userId)
}


/* ============================================================= */
/* EXPORTS                                                       */
/* ============================================================= */

module.exports = {
    getStudentProfile,
    getMyProfile,
    updateMyProfile,
    uploadProfilePhoto,
    removeProfilePhoto,
    removePlatformAccount,
    saveSocialAccount,
    removeSocialAccount,
}