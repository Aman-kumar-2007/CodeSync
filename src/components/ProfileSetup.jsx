import { toast, confirmAction, copyText } from "../feedback/store"
import { useEffect, useRef, useState } from "react"
import {
    Code2,
    User,
    LockKeyhole,
    Eye,
    EyeOff,
    Check,
    ArrowRight,
    ShieldCheck,
    ExternalLink,
    GitBranch,
    Trophy,
    Copy,
    RefreshCw,
    X,
} from "lucide-react"
import { supabase } from "../lib/supabase"
import BrandLogo from "./BrandLogo"

const API_BASE_URL =
    import.meta.env.VITE_API_URL ||
    "https://codesync-su2x.onrender.com"

const platformMap = {
    leetcode: "leetcode",
    codeforces: "codeforces",
    gfg: "gfg",
}

const platformInstructions = {
    leetcode: [
        "Open your LeetCode profile.",
        "Go to your profile's Edit Profile section.",
        "Find the read me section.",
        "Paste the verification code there.",
        "Save your profile.",
        "Come back here and click Verify Account.",
    ],

    codeforces: [
        "Open your Codeforces profile.",
        "Go to Settings -> Social.",
        "Find the Organization field.",
        "Paste the verification code there.",
        "Save your profile.",
        "Come back here and click Verify Account.",
    ],

    gfg: [
        "Open your GeeksforGeeks profile.",
        "Go to Edit Profile.",
        "Find the About Me section.",
        "Paste the verification code there.",
        "Save your profile.",
        "Come back here and click Verify Account.",
    ],
}

function ProfileSetup({ onComplete }) {
    const submitLock = useRef(false)
    const [submitting, setSubmitting] = useState(false)
    const [showPassword, setShowPassword] =
        useState(false)

    const [showConfirmPassword, setShowConfirmPassword] =
        useState(false)

    const githubPollRef = useRef(null)

    const [formData, setFormData] = useState({
        username: "",
        password: "",
        confirmPassword: "",
        leetcode: "",
        codeforces: "",
        gfg: "",
        github: "",
    })

    const [verification, setVerification] = useState({
        leetcode: {
            status: "idle",
            code: "",
            instructions: "",
        },

        codeforces: {
            status: "idle",
            code: "",
            instructions: "",
        },

        gfg: {
            status: "idle",
            code: "",
            instructions: "",
        },

        github: {
            status: "idle",
            code: "",
            instructions: "",
        },
    })

    useEffect(() => {
        return () => {
            if (githubPollRef.current) {
                clearInterval(githubPollRef.current)
            }
        }
    }, [])

    const handleChange = (e) => {
        const { name, value } = e.target

        setFormData((prev) => ({
            ...prev,
            [name]: value,
        }))

        // If user removes username before verification,
        // reset that platform's pending state.
        if (
            ["leetcode", "codeforces", "gfg"].includes(
                name
            ) &&
            !value.trim()
        ) {
            setVerification((prev) => ({
                ...prev,
                [name]: {
                    status: "idle",
                    code: "",
                    instructions: "",
                },
            }))
        }
    }

    const getAccessToken = async () => {
        const {
            data: { session },
            error,
        } = await supabase.auth.getSession()

        if (error || !session?.access_token) {
            toast.error(
                "Your session has expired. Please login again."
            )
            return null
        }

        return session.access_token
    }

    // =====================================================
    // START VERIFICATION
    // =====================================================

    const handleVerifyClick = async (platform) => {
        const username = formData[platform]?.trim()

        if (!username) {
            return
        }

        const token = await getAccessToken()

        if (!token) {
            return
        }

        try {
            setVerification((prev) => ({
                ...prev,
                [platform]: {
                    ...prev[platform],
                    status: "loading",
                    code: "",
                    instructions: "",
                },
            }))

            const response = await fetch(
                `${API_BASE_URL}/api/verification/${platformMap[platform]}/start`,
                {
                    method: "POST",

                    headers: {
                        "Content-Type":
                            "application/json",
                        Authorization: `Bearer ${token}`,
                    },

                    body: JSON.stringify({
                        username,
                    }),
                }
            )

            const data = await response.json()

            if (!response.ok) {
                throw new Error(
                    data.error ||
                    data.message ||
                    "Unable to start verification."
                )
            }

            if (!data.verificationCode) {
                throw new Error(
                    "Verification code was not generated."
                )
            }

            setVerification((prev) => ({
                ...prev,

                [platform]: {
                    status: "pending",
                    code: data.verificationCode,

                    instructions:
                        data.instructions ||
                        getFallbackInstructions(
                            platform
                        ),
                },
            }))
        } catch (error) {
            console.error(
                `${platform} verification start error:`,
                error
            )

            setVerification((prev) => ({
                ...prev,

                [platform]: {
                    status: "idle",
                    code: "",
                    instructions: "",
                },
            }))

            toast.error(
                error.message ||
                "Unable to start verification."
            )
        }
    }

    // =====================================================
    // VERIFY ACCOUNT
    // =====================================================

    const handleVerifyAccount = async (platform) => {
        const token = await getAccessToken()

        if (!token) {
            return
        }

        try {
            setVerification((prev) => ({
                ...prev,

                [platform]: {
                    ...prev[platform],
                    status: "loading",
                },
            }))

            const response = await fetch(
                `${API_BASE_URL}/api/verification/${platformMap[platform]}/verify`,
                {
                    method: "POST",

                    headers: {
                        "Content-Type":
                            "application/json",
                        Authorization: `Bearer ${token}`,
                    },

                    body: JSON.stringify({}),
                }
            )

            const data = await response.json()

            if (!response.ok || data.success !== true) {
                throw new Error(
                    data.error ||
                    data.message ||
                    "Verification failed."
                )
            }

            if (data.status !== "VERIFIED") {
                throw new Error(
                    "Account could not be verified."
                )
            }

            setVerification((prev) => ({
                ...prev,

                [platform]: {
                    status: "verified",
                    code: "",
                    instructions: "",
                },
            }))

            toast.success("Platform verified successfully.")
            if (data.username) {
                setFormData((prev) => ({
                    ...prev,
                    [platform]: data.username,
                }))
            }
        } catch (error) {
            console.error(
                `${platform} verification error:`,
                error
            )

            setVerification((prev) => ({
                ...prev,

                [platform]: {
                    ...prev[platform],
                    status: "pending",
                },
            }))

            toast.error(
                error.message ||
                "Verification failed."
            )
        }
    }

    // =====================================================
    // DISCONNECT
    // =====================================================

    const handleDisconnect = async (platform) => {
        if (!await confirmAction("Disconnect this platform account?", {title:"Disconnect platform",confirmLabel:"Disconnect",danger:true})) return
        try {
            if (
                platform === "github" &&
                githubPollRef.current
            ) {
                clearInterval(
                    githubPollRef.current
                )

                githubPollRef.current = null
            }

            const token = await getAccessToken()

            if (!token) {
                return
            }

            const backendPlatform = {
                leetcode: "LEETCODE",
                codeforces: "CODEFORCES",
                gfg: "GFG",
                github: "GITHUB",
            }[platform]

            if (!backendPlatform) {
                throw new Error(
                    "Invalid platform."
                )
            }

            const response = await fetch(
                `${API_BASE_URL}/api/verification/account/${backendPlatform}`,
                {
                    method: "DELETE",

                    headers: {
                        Authorization:
                            `Bearer ${token}`,
                    },
                }
            )

            const data = await response.json()

            if (
                !response.ok ||
                data.success !== true
            ) {
                throw new Error(
                    data.error ||
                    data.message ||
                    "Failed to disconnect account."
                )
            }

            setVerification((prev) => ({
                ...prev,

                [platform]: {
                    status: "idle",
                    code: "",
                    instructions: "",
                },
            }))

            setFormData((prev) => ({
                ...prev,
                [platform]: "",
            }))
            toast.success("Platform disconnected.")
        } catch (error) {
            console.error(
                `${platform} disconnect error:`,
                error
            )

            toast.error(
                error.message ||
                "Failed to disconnect account."
            )
        }
    }

    // =====================================================
    // GITHUB CHECK
    // =====================================================

    const checkGithubVerification = async (userId) => {
        const {
            data,
            error,
        } = await supabase
            .from("platform_accounts")
            .select(
                "username, verification_status"
            )
            .eq("user_id", userId)
            .eq("platform", "GITHUB")
            .maybeSingle()

        if (error) {
            console.error(
                "GitHub verification check error:",
                error
            )

            return false
        }

        if (
            data?.verification_status ===
            "VERIFIED"
        ) {
            setFormData((prev) => ({
                ...prev,
                github: data.username || "",
            }))

            setVerification((prev) => ({
                ...prev,

                github: {
                    status: "verified",
                    code: "",
                    instructions: "",
                },
            }))

            return true
        }

        return false
    }

    // =====================================================
    // GITHUB CONNECT
    // =====================================================

    const handleGithubConnect = async () => {
        try {
            const token = await getAccessToken()

            if (!token) {
                return
            }

            const response = await fetch(
                `${API_BASE_URL}/api/verification/github/start`,
                {
                    method: "POST",

                    headers: {
                        Authorization:
                            `Bearer ${token}`,
                    },
                }
            )

            const data = await response.json()

            if (!response.ok) {
                throw new Error(
                    data.error ||
                    "Unable to start GitHub verification."
                )
            }

            const popup = window.open(
                data.authorizationUrl,
                "githubOAuth",
                "width=600,height=700"
            )

            if (!popup) {
                toast.error(
                    "Popup was blocked. Please allow popups for CodeSync."
                )
                return
            }

            const {
                data: { user },
            } = await supabase.auth.getUser()

            if (!user) {
                return
            }

            if (githubPollRef.current) {
                clearInterval(
                    githubPollRef.current
                )
            }

            githubPollRef.current =
                setInterval(async () => {
                    try {
                        const verified =
                            await checkGithubVerification(
                                user.id
                            )

                        if (verified) {
                            toast.success("GitHub connected successfully.")
                            clearInterval(
                                githubPollRef.current
                            )

                            githubPollRef.current =
                                null
                        }
                    } catch (error) {
                        console.error(
                            "GitHub verification check error:",
                            error
                        )
                    }
                }, 2000)

            setTimeout(() => {
                if (githubPollRef.current) {
                    clearInterval(
                        githubPollRef.current
                    )

                    githubPollRef.current = null
                }
            }, 120000)
        } catch (error) {
            console.error(
                "GitHub connect error:",
                error
            )

            toast.error(
                error.message ||
                "Unable to connect GitHub."
            )
        }
    }

    // =====================================================
    // SUBMIT
    // =====================================================

    const handleSubmit = async (e) => {
        e.preventDefault()
        if (submitLock.current) return
        submitLock.current = true
        setSubmitting(true)
        try {

        if (
            formData.password !==
            formData.confirmPassword
        ) {
            toast.warning("Passwords do not match.")
            return
        }

        if (formData.password.length < 8) {
            toast.error(
                "Password must be at least 8 characters."
            )
            return
        }

        if (
            !/^[A-Za-z0-9_][A-Za-z0-9_.-]{2,29}$/.test(formData.username.trim())
        ) {
            toast.error(
                "Username: 3–30 letters, numbers, underscores, dots or hyphens; start with a letter, number or underscore."
            )
            return
        }

        const {
            data: { user },
            error: userError,
        } = await supabase.auth.getUser()

        if (userError || !user) {
            toast.error(
                "Your session has expired. Please login again."
            )
            return
        }

        const platformNames = {
            leetcode: "LeetCode",
            codeforces: "Codeforces",
            gfg: "GeeksforGeeks",
            github: "GitHub",
        }

        const platforms = [
            "leetcode",
            "codeforces",
            "gfg",
            "github",
        ]

        // IMPORTANT:
        // Empty platform = completely optional.
        //
        // Filled platform = must be verified.
        for (const platform of platforms) {
            const username =
                formData[platform]?.trim()

            if (
                username &&
                verification[platform].status !==
                "verified"
            ) {
                toast.error(
                    `${platformNames[platform]} account is not verified. Please verify it before completing setup.`
                )

                return
            }
        }

        if (
            Object.values(
                verification
            ).some(
                (item) =>
                    item.status === "loading"
            )
        ) {
            toast.error(
                "Please wait for account verification to finish."
            )

            return
        }

        // =================================================
        // NAME
        // =================================================

        const metadata =
            user.user_metadata || {}

        const fullName =
            metadata.full_name ||
            metadata.fullName ||
            metadata.name ||
            user.email?.split("@")[0] ||
            "Student"

        // =================================================
        // PASSWORD
        // =================================================

        const { error: passwordError } =
            await supabase.auth.updateUser({
                password:
                    formData.password,
            })

        if (passwordError) {
            toast.error(passwordError.message)
            return
        }

        // =================================================
        // STUDENT PROFILE
        // =================================================

        const {
            error: studentProfileError,
        } = await supabase
            .from("student_profiles")
            .upsert(
                {
                    user_id: user.id,
                    full_name: fullName,
                    branch: "CSE",
                },
                {
                    onConflict: "user_id",
                }
            )

        if (studentProfileError) {
            console.error(
                "Student profile save error:",
                studentProfileError
            )

            toast.error(
                studentProfileError.message ||
                "Failed to save student profile."
            )

            return
        }

        // =================================================
        // PUBLIC USERS
        // =================================================

        const {
            error: profileError,
        } = await supabase
            .from("users")
            .update({
                username:
                    formData.username.trim(),

                profile_setup_completed:
                    true,
            })
            .eq("id", user.id)

        if (profileError) {
            console.error(
                "Profile update error:",
                profileError
            )

            toast.error(profileError.code === "23505" ? "That username is already taken." : profileError.message)
            return
        }

        // =================================================
        // FIRST PLATFORM SYNC
        // =================================================

        try {
            const {
                data: { session },
            } =
                await supabase.auth.getSession()

            if (session?.access_token && Object.values(verification).some(item => item.status === "verified")) {
                try { sessionStorage.setItem(`codesync_initial_import_${user.id}`, String(Date.now())) } catch {}
                fetch(
                    `${API_BASE_URL}/api/platform-sync/first-sync`,
                    {
                        method: "POST",

                        headers: {
                            "Content-Type":
                                "application/json",

                            Authorization:
                                `Bearer ${session.access_token}`,
                        },
                    }
                ).catch((error) => {
                    console.error(
                        "Initial platform sync request failed:",
                        error
                    )
                })
            }
        } catch (error) {
            console.error(
                "Initial platform sync trigger error:",
                error
            )
        }

        toast.success(
            "Account setup completed successfully."
        )

        if (onComplete) {
            onComplete()
        }
        } catch (error) {
            toast.error(error.message || "Unable to complete setup.")
        } finally {
            submitLock.current = false
            setSubmitting(false)
        }
    }

    const verifiedCount =
        Object.values(verification).filter(
            (platform) =>
                platform.status === "verified"
        ).length

    return (
        <div data-auth-page className="min-h-screen overflow-hidden bg-[#f5f7fb] text-[#111827]">
            <div className="relative min-h-screen">

                {/* Background */}
                <div
                    className="pointer-events-none absolute inset-0 opacity-[0.12]"
                    style={{
                        backgroundImage:
                            "linear-gradient(rgba(99,102,241,0.18) 1px, transparent 1px), linear-gradient(90deg, rgba(99,102,241,0.18) 1px, transparent 1px)",
                        backgroundSize:
                            "48px 48px",
                    }}
                />

                <div className="pointer-events-none absolute left-[-180px] top-[-180px] h-[500px] w-[500px] rounded-full bg-indigo-600/[0.10] blur-[130px]" />

                <div className="pointer-events-none absolute bottom-[-200px] right-[-120px] h-[500px] w-[500px] rounded-full bg-violet-600/[0.10] blur-[130px]" />

                <div className="relative mx-auto flex min-h-screen max-w-[1050px] items-center justify-center px-5 py-10">
                    <div className="w-full">

                        {/* Brand */}
                        <div className="mb-7 text-center">
                            <BrandLogo className="mx-auto h-11 w-11" />

                            <h1 className="mt-3 text-xl font-bold">
                                Code
                                <span className="text-primary">
                                    Sync
                                </span>
                            </h1>

                            <p className="mt-1 text-[10px] text-muted-foreground">
                                YOUR CODING JOURNEY
                            </p>
                        </div>

                        {/* Main Card */}
                        <div className="relative overflow-hidden rounded-[24px] border border-[#dce1eb] bg-white/95 p-6 shadow-[0_20px_70px_rgba(15,23,42,0.10)] backdrop-blur-xl sm:p-8">
                            <div className="relative">

                                {/* Header */}
                                <div className="mb-8 flex flex-col items-center text-center">
                                    <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/[0.06] px-3 py-1.5 text-[9px] font-semibold uppercase tracking-wider text-violet-400">
                                        <ShieldCheck size={12} />
                                        One-time setup
                                    </div>

                                    <h2 className="text-[28px] font-bold tracking-tight">
                                        Complete your profile
                                    </h2>

                                    <p className="mt-2 max-w-[600px] text-xs leading-5 text-muted-foreground">
                                        Create your CodeSync identity
                                        and connect only the coding
                                        platforms you use.
                                    </p>
                                </div>

                                <form
                                    onSubmit={handleSubmit}
                                    className="space-y-7"
                                >

                                    {/* ACCOUNT */}
                                    <section>
                                        <SectionTitle
                                            number="01"
                                            title="Create your CodeSync account"
                                            description="This username and password will be used for future logins."
                                        />

                                        <div className="mt-4 grid gap-4 md:grid-cols-2">

                                            <InputField
                                                label="Username"
                                                icon={User}
                                                name="username"
                                                value={
                                                    formData.username
                                                }
                                                onChange={
                                                    handleChange
                                                }
                                                placeholder="your_username"
                                                prefix="@"
                                            />

                                            <PasswordField
                                                label="Create Password"
                                                name="password"
                                                value={
                                                    formData.password
                                                }
                                                onChange={
                                                    handleChange
                                                }
                                                placeholder="Create a password"
                                                showPassword={
                                                    showPassword
                                                }
                                                setShowPassword={
                                                    setShowPassword
                                                }
                                            />

                                            <div className="md:col-span-2">
                                                <PasswordField
                                                    label="Confirm Password"
                                                    name="confirmPassword"
                                                    value={
                                                        formData.confirmPassword
                                                    }
                                                    onChange={
                                                        handleChange
                                                    }
                                                    placeholder="Confirm your password"
                                                    showPassword={
                                                        showConfirmPassword
                                                    }
                                                    setShowPassword={
                                                        setShowConfirmPassword
                                                    }
                                                />
                                            </div>
                                        </div>
                                    </section>

                                    {/* PLATFORMS */}
                                    <section>
                                        <div className="flex items-start justify-between gap-4">
                                            <div>
                                                <SectionTitle
                                                    number="02"
                                                    title="Connect your coding accounts"
                                                    description="All platforms are optional. Add only the accounts you actually use."
                                                />
                                            </div>

                                            <div className="shrink-0 rounded-lg border border-[#dce1eb] bg-secondary px-3 py-1.5">
                                                <span className="font-mono text-[9px] text-muted-foreground">
                                                    {
                                                        verifiedCount
                                                    }
                                                    /4 verified
                                                </span>
                                            </div>
                                        </div>

                                        {/* Important Guide */}
                                        <div className="mt-4 rounded-xl border border-primary/15 bg-primary/[0.035] p-4">
                                            <div className="flex gap-3">
                                                <ShieldCheck
                                                    size={17}
                                                    className="mt-0.5 shrink-0 text-primary"
                                                />

                                                <div>
                                                    <p className="text-xs font-semibold text-[#111827]">
                                                        How platform verification works
                                                    </p>

                                                    <p className="mt-1 text-[10px] leading-5 text-muted-foreground">
                                                        Enter a username only
                                                        if you have that
                                                        platform account.
                                                        Click Verify to get
                                                        a unique code. Put
                                                        that code in the
                                                        location shown in
                                                        the card, save your
                                                        profile, then click
                                                        Verify Account.
                                                    </p>

                                                    <p className="mt-2 text-[10px] font-medium text-amber-300">
                                                        You do not need to
                                                        connect every
                                                        platform.
                                                    </p>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="mt-4 grid gap-3 md:grid-cols-2">

                                            <PlatformCard
                                                name="LeetCode"
                                                optional
                                                label="LeetCode username"
                                                placeholder="leetcode_username"
                                                icon={Code2}
                                                iconClass="text-amber-400"
                                                value={
                                                    formData.leetcode
                                                }
                                                onChange={
                                                    handleChange
                                                }
                                                inputName="leetcode"
                                                platform="leetcode"
                                                verification={
                                                    verification.leetcode
                                                }
                                                onVerify={() =>
                                                    handleVerifyClick(
                                                        "leetcode"
                                                    )
                                                }
                                                onVerified={() =>
                                                    handleVerifyAccount(
                                                        "leetcode"
                                                    )
                                                }
                                                onDisconnect={() =>
                                                    handleDisconnect(
                                                        "leetcode"
                                                    )
                                                }
                                            />

                                            <PlatformCard
                                                name="Codeforces"
                                                optional
                                                label="Codeforces handle"
                                                placeholder="codeforces_handle"
                                                icon={Trophy}
                                                iconClass="text-blue-400"
                                                value={
                                                    formData.codeforces
                                                }
                                                onChange={
                                                    handleChange
                                                }
                                                inputName="codeforces"
                                                platform="codeforces"
                                                verification={
                                                    verification.codeforces
                                                }
                                                onVerify={() =>
                                                    handleVerifyClick(
                                                        "codeforces"
                                                    )
                                                }
                                                onVerified={() =>
                                                    handleVerifyAccount(
                                                        "codeforces"
                                                    )
                                                }
                                                onDisconnect={() =>
                                                    handleDisconnect(
                                                        "codeforces"
                                                    )
                                                }
                                            />

                                            <PlatformCard
                                                name="GeeksforGeeks"
                                                optional
                                                label="GFG username"
                                                placeholder="gfg_username"
                                                icon={Code2}
                                                iconClass="text-green-400"
                                                value={
                                                    formData.gfg
                                                }
                                                onChange={
                                                    handleChange
                                                }
                                                inputName="gfg"
                                                platform="gfg"
                                                verification={
                                                    verification.gfg
                                                }
                                                onVerify={() =>
                                                    handleVerifyClick(
                                                        "gfg"
                                                    )
                                                }
                                                onVerified={() =>
                                                    handleVerifyAccount(
                                                        "gfg"
                                                    )
                                                }
                                                onDisconnect={() =>
                                                    handleDisconnect(
                                                        "gfg"
                                                    )
                                                }
                                            />

                                            <PlatformCard
                                                name="GitHub"
                                                optional
                                                label="Connect through GitHub OAuth"
                                                placeholder="GitHub account"
                                                icon={GitBranch}
                                                iconClass="text-slate-500"
                                                value={
                                                    formData.github
                                                }
                                                onChange={
                                                    handleChange
                                                }
                                                inputName="github"
                                                platform="github"
                                                verification={
                                                    verification.github
                                                }
                                                isGithub
                                                onVerify={
                                                    handleGithubConnect
                                                }
                                                onDisconnect={() =>
                                                    handleDisconnect(
                                                        "github"
                                                    )
                                                }
                                            />
                                        </div>

                                        <p className="mt-3 flex items-center gap-1.5 text-[9px] text-muted-foreground">
                                            <ShieldCheck
                                                size={11}
                                                className="text-emerald-400"
                                            />

                                            Only accounts you choose
                                            to connect will be synced.
                                        </p>
                                    </section>

                                    {/* COMPLETE */}
                                    <div className="border-t border-[#dce1eb] pt-6">
                                        <button
                                            type="submit"
                                            disabled={submitting}
                                            className="group flex h-[52px] w-full items-center justify-center gap-3 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 text-sm font-semibold text-white shadow-[0_10px_35px_rgba(99,102,241,0.22)] transition-all duration-200 hover:-translate-y-0.5"
                                        >
                                            {submitting ? "Setting up..." : "Complete Setup"}

                                            <ArrowRight
                                                size={17}
                                                className="transition-transform duration-200 group-hover:translate-x-1"
                                            />
                                        </button>

                                        <p className="mt-3 text-center text-[9px] text-muted-foreground">
                                            You can connect or change
                                            platforms later from
                                            Settings.
                                        </p>
                                    </div>
                                </form>
                            </div>
                        </div>

                        <p className="mt-5 text-center text-[9px] text-muted-foreground">
                            CodeSync • Track your journey. Build your future.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    )
}

/* =========================================================
   SECTION TITLE
========================================================= */

function SectionTitle({
    number,
    title,
    description,
}) {
    return (
        <div className="flex items-start gap-3">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 font-mono text-[9px] font-bold text-primary">
                {number}
            </div>

            <div>
                <h3 className="text-sm font-bold">
                    {title}
                </h3>

                <p className="mt-0.5 text-[10px] text-muted-foreground">
                    {description}
                </p>
            </div>
        </div>
    )
}

/* =========================================================
   INPUT
========================================================= */

function InputField({
    label,
    icon: Icon,
    name,
    value,
    onChange,
    placeholder,
    prefix,
}) {
    return (
        <div>
            <label className="mb-1.5 block text-[9px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                {label}
            </label>

            <div className="flex h-[48px] items-center gap-3 rounded-xl border border-[#dce1eb] bg-white px-4 focus-within:border-violet-500/50">
                {prefix ? (
                    <span className="text-xs font-medium text-slate-500">
                        {prefix}
                    </span>
                ) : (
                    <Icon
                        size={16}
                        className="shrink-0 text-slate-500"
                    />
                )}

                <input
                    type="text"
                    name={name}
                    value={value}
                    onChange={onChange}
                    placeholder={placeholder}
                    required
                    className="w-full bg-transparent text-xs text-[#111827] outline-none placeholder:text-slate-500"
                />
            </div>
        </div>
    )
}

/* =========================================================
   PASSWORD
========================================================= */

function PasswordField({
    label,
    name,
    value,
    onChange,
    placeholder,
    showPassword,
    setShowPassword,
}) {
    return (
        <div>
            <label className="mb-1.5 block text-[9px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                {label}
            </label>

            <div className="flex h-[48px] items-center gap-3 rounded-xl border border-[#dce1eb] bg-white px-4 focus-within:border-violet-500/50">
                <LockKeyhole
                    size={16}
                    className="shrink-0 text-slate-500"
                />

                <input
                    type={
                        showPassword
                            ? "text"
                            : "password"
                    }
                    name={name}
                    value={value}
                    onChange={onChange}
                    placeholder={placeholder}
                    required
                    className="w-full bg-transparent text-xs text-[#111827] outline-none placeholder:text-slate-500"
                />

                <button
                    type="button"
                    onClick={() =>
                        setShowPassword(
                            (prev) => !prev
                        )
                    }
                    className="text-slate-500 hover:text-slate-500"
                >
                    {showPassword ? (
                        <EyeOff size={16} />
                    ) : (
                        <Eye size={16} />
                    )}
                </button>
            </div>
        </div>
    )
}

/* =========================================================
   PLATFORM CARD
========================================================= */

function PlatformCard({
    name,
    optional,
    label,
    placeholder,
    icon: Icon,
    iconClass,
    value,
    onChange,
    inputName,
    platform,
    verification,
    onVerify,
    onVerified,
    onDisconnect,
    isGithub = false,
}) {
    const isPending =
        verification.status === "pending"

    const isLoading =
        verification.status === "loading"

    const isVerified =
        verification.status === "verified"

    const instructions =
        verification.instructions ||
        getFallbackInstructions(platform)

    return (
        <div
            className={`
                rounded-xl border p-4
                transition-all duration-200
                ${isVerified
                    ? "border-emerald-400/25 bg-emerald-400/[0.025]"
                    : "border-[#dce1eb] bg-white hover:border-primary/20"
                }
            `}
        >
            {/* Header */}

            <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                    <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.03] ${iconClass}`}
                    >
                        <Icon size={17} />
                    </div>

                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <p className="text-xs font-semibold">
                                {name}
                            </p>

                            {optional && (
                                <span className="rounded-full border border-[#dce1eb] bg-secondary px-1.5 py-0.5 text-[7px] font-medium uppercase tracking-wider text-muted-foreground">
                                    Optional
                                </span>
                            )}
                        </div>

                        <p className="truncate text-[9px] text-muted-foreground">
                            {label}
                        </p>
                    </div>
                </div>

                {isVerified && (
                    <div className="flex shrink-0 items-center gap-1 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2 py-1 text-[8px] font-semibold text-emerald-400">
                        <Check size={10} />
                        Verified
                    </div>
                )}
            </div>

            {/* VERIFIED */}

            {isVerified ? (
                <div className="mt-4 flex items-center justify-between rounded-lg border border-emerald-400/10 bg-emerald-400/[0.04] px-3 py-2.5">
                    <div>
                        <p className="text-[9px] text-muted-foreground">
                            Connected account
                        </p>

                        <p className="mt-0.5 text-xs font-semibold">
                            @{value}
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={onDisconnect}
                        className="rounded-lg border border-[#dce1eb] p-2 text-muted-foreground hover:bg-secondary hover:text-[#111827]"
                        title="Disconnect"
                    >
                        <X size={12} />
                    </button>
                </div>
            ) : isPending || isLoading ? (
                <div className="mt-4 rounded-lg border border-violet-400/15 bg-violet-400/[0.035] p-3">

                    {/* Guide heading */}

                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <p className="text-[10px] font-semibold text-violet-300">
                                {isLoading
                                    ? (platform === "codeforces" ? "Checking Codeforces profile..." : "Checking...")
                                    : "Where to put the code?"}
                            </p>

                            {!isLoading && (
                                <p className="mt-1 text-[9px] leading-4 text-muted-foreground">
                                    Add the code to the exact profile
                                    field shown below.
                                </p>
                            )}
                        </div>

                        {!isGithub && (
                            <button
                                type="button"
                                onClick={onVerify}
                                disabled={isLoading}
                                title="Generate new code"
                                className="text-muted-foreground hover:text-[#111827] disabled:opacity-40"
                            >
                                <RefreshCw size={13} />
                            </button>
                        )}
                    </div>

                    {!isGithub && !isLoading && (
                        <>
                            {/* Exact Instructions */}

                            <div className="mt-3 rounded-lg border border-[#dce1eb] bg-[#f8f9fc] p-3">
                                <div className="space-y-2">
                                    {instructions
                                        .split(". ")
                                        .filter(Boolean)
                                        .map(
                                            (
                                                text,
                                                index
                                            ) => (
                                                <div
                                                    key={
                                                        index
                                                    }
                                                    className="flex gap-2"
                                                >
                                                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-violet-500/10 text-[8px] font-bold text-violet-300">
                                                        {index +
                                                            1}
                                                    </span>

                                                    <p className="text-[9px] leading-4 text-slate-500">
                                                        {text.endsWith(
                                                            "."
                                                        )
                                                            ? text
                                                            : `${text}.`}
                                                    </p>
                                                </div>
                                            )
                                        )}
                                </div>
                            </div>

                            {/* Code */}

                            <div className="mt-3 flex items-center justify-between rounded-lg border border-violet-400/20 bg-violet-400/[0.05] px-3 py-2.5">
                                <div>
                                    <p className="text-[8px] uppercase tracking-wider text-muted-foreground">
                                        Verification Code
                                    </p>

                                    <span className="font-mono text-sm font-bold tracking-wider text-violet-300">
                                        {
                                            verification.code
                                        }
                                    </span>
                                </div>

                                <button
                                    type="button"
                                    onClick={() =>
                                        copyText(verification.code, "Verification code copied.")
                                    }
                                    className="flex items-center gap-1 text-[8px] text-muted-foreground hover:text-[#111827]"
                                >
                                    <Copy size={10} />
                                    Copy
                                </button>
                            </div>

                            {/* Verify */}

                            <div className="mt-3 flex gap-2">
                                <button
                                    type="button"
                                    onClick={onVerified}
                                    disabled={
                                        isLoading
                                    }
                                    className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-500/10 text-[9px] font-semibold text-emerald-400 hover:bg-emerald-500/15 disabled:opacity-50"
                                >
                                    {isLoading ? (
                                        <>
                                            <RefreshCw
                                                size={
                                                    11
                                                }
                                                className="animate-spin"
                                            />
                                            Checking...
                                        </>
                                    ) : (
                                        <>
                                            <Check
                                                size={
                                                    11
                                                }
                                            />
                                            Verify Account
                                        </>
                                    )}
                                </button>

                                <button
                                    type="button"
                                    onClick={
                                        onDisconnect
                                    }
                                    disabled={
                                        isLoading
                                    }
                                    title="Remove entered account"
                                    className="flex h-8 items-center justify-center rounded-lg border border-[#dce1eb] px-3 text-muted-foreground hover:bg-secondary hover:text-[#111827]"
                                >
                                    <X size={12} />
                                </button>
                            </div>
                        </>
                    )}

                    {isGithub && (
                        <div className="mt-3 flex items-center gap-2 rounded-lg border border-[#dce1eb] bg-[#f8f9fc] px-3 py-2">
                            <RefreshCw
                                size={12}
                                className="animate-spin text-violet-300"
                            />

                            <span className="text-[9px] text-muted-foreground">
                                Waiting for GitHub
                                authorization...
                            </span>
                        </div>
                    )}
                </div>
            ) : (
                /* INPUT */
                <div className="mt-3 flex gap-2">
                    {!isGithub ? (
                        <input
                            type="text"
                            name={inputName}
                            value={value}
                            onChange={onChange}
                            placeholder={
                                placeholder
                            }
                            className="h-9 min-w-0 flex-1 rounded-lg border border-[#dce1eb] bg-white px-3 text-[10px] text-[#111827] outline-none placeholder:text-slate-500 focus:border-violet-500/50"
                        />
                    ) : (
                        <div className="flex h-9 min-w-0 flex-1 items-center rounded-lg border border-[#dce1eb] bg-white px-3 text-[9px] text-muted-foreground">
                            Secure OAuth connection
                        </div>
                    )}

                    <button
                        type="button"
                        onClick={onVerify}
                        disabled={
                            !isGithub &&
                            !value?.trim()
                        }
                        className={`
                            flex h-9 shrink-0
                            items-center gap-1.5
                            rounded-lg px-3
                            text-[9px] font-semibold
                            transition-all
                            ${isGithub ||
                                value?.trim()
                                ? "bg-primary/10 text-primary hover:bg-primary/15"
                                : "cursor-not-allowed bg-secondary text-muted-foreground"
                            }
                        `}
                    >
                        {isGithub ? (
                            <>
                                Connect
                                <ExternalLink
                                    size={10}
                                />
                            </>
                        ) : (
                            <>
                                Verify
                                <ShieldCheck
                                    size={10}
                                />
                            </>
                        )}
                    </button>
                </div>
            )}
        </div>
    )
}

/* =========================================================
   FALLBACK INSTRUCTIONS
========================================================= */

function getFallbackInstructions(
    platform
) {
    return (
        platformInstructions[platform]?.join(
            " "
        ) ||
        "Add the verification code to your public profile, save it, then click Verify Account."
    )
}

export default ProfileSetup