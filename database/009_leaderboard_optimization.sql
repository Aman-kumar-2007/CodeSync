CREATE OR REPLACE FUNCTION public.cs_leaderboard_v2()
 RETURNS TABLE("userId" uuid, name text, username text, avatar text, score numeric, solved bigint, "maxStreak" integer, rank bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
    WITH stats AS (
        SELECT
            a.user_id,
            COALESCE(SUM(s.problems_solved)
                FILTER (WHERE a.platform = 'LEETCODE'), 0) AS lc,
            COALESCE(SUM(s.problems_solved)
                FILTER (WHERE a.platform = 'GFG'), 0) AS gfg,
            COALESCE(SUM(s.problems_solved)
                FILTER (WHERE a.platform = 'CODEFORCES'), 0) AS cf,
            COALESCE(MAX(s.current_rating)
                FILTER (WHERE a.platform = 'CODEFORCES'), 0) AS rating
        FROM public.platform_accounts a
        LEFT JOIN public.platform_stats s
            ON s.platform_account_id = a.id
        WHERE a.verification_status = 'VERIFIED'
        GROUP BY a.user_id
    ),
    scores AS (
        SELECT
            u.id AS uid,
            COALESCE(p.full_name, 'Student')::text AS student_name,
            u.username::text AS uname,
            p.profile_image::text AS image,
            (s.lc * 2 + s.gfg * 1.5 + s.cf +
                GREATEST(s.rating - 800, 0) * 0.5)::numeric AS points,
            (s.lc + s.gfg + s.cf)::bigint AS total_solved,
            COALESCE(sa.max_streak, 0)::integer AS streak
        FROM stats s
        JOIN public.users u ON u.id = s.user_id
        LEFT JOIN public.student_profiles p ON p.user_id = u.id
        LEFT JOIN public.student_analytics sa ON sa.user_id = u.id
    )
    SELECT
        uid, student_name, uname, image,
        points, total_solved, streak,
        ROW_NUMBER() OVER (
            ORDER BY points DESC, total_solved DESC,
                     student_name ASC, uid ASC
        )
    FROM scores;
$function$


REVOKE ALL ON FUNCTION public.cs_leaderboard_v2()
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.cs_leaderboard_v2()
TO service_role;
