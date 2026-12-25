import CreatorCredit from "./CreatorCredit"
import {useSiteControls} from "../lib/SiteControls"
import { toast } from "../feedback/store"
import { useState, useEffect, useRef } from "react"
import {
    Code2,
    Eye,
    EyeOff,
    LockKeyhole,
    Mail,
    ArrowRight,
    ShieldCheck,
    Users,
    Trophy,
    BarChart3,
    AlertCircle,
    CheckCircle2,
} from "lucide-react"
import { supabase, STUDENT_STORAGE_KEY } from "../lib/supabase"
import BrandLogo from "./BrandLogo"

import { getAdminClient } from "../../admin/src/adminClient"
import { ADMIN_PATH, ADMIN_LOGIN_PATH, startAdminGoogle } from "../../admin/src/adminOAuth"
import { accountRole, roleNotice, clearStaged, moveStudent, LOGIN_NOTICE, LOGIN_INTENT, messages, noticeTone } from "../../admin/src/loginRouting"

import { readSession } from "../../admin/src/authRecovery"

function AuthPage({ adminMode = false }) {
    const flags=useSiteControls()
    const [notice, setNotice] = useState(() => messages[sessionStorage.getItem(LOGIN_NOTICE)] || "")
    const inFlight = useRef(false)
    useEffect(() => { sessionStorage.removeItem(LOGIN_NOTICE) }, [])
    const [showPassword, setShowPassword] = useState(false)
    const [signingIn, setSigningIn] = useState(false)
    const [resetSending, setResetSending] = useState(false)
    const [resetMessage, setResetMessage] = useState("")
    const [resetError, setResetError] = useState("")

    const [formData, setFormData] = useState({
        email: "",
        password: "",
    })

    const handleChange = (e) => {
        const { name, value } = e.target

        setFormData((prev) => ({
            ...prev,
            [name]: value,
        }))
    }

    const handleSubmit = async (e) => {
        e.preventDefault()

        const identifier = formData.email.trim()

        if (!identifier || (adminMode && !identifier.includes("@"))) {
            toast.warning(adminMode ? "Enter your admin email address." : "Email or username is required.")
            return
        }

        if (inFlight.current) return
        inFlight.current = true
        setSigningIn(true)
        setNotice("")
        let client
        try {
            client=getAdminClient()
            await clearStaged(client)
            sessionStorage.setItem(LOGIN_INTENT, adminMode ? "admin-password" : "student-password")
            let result
            if (identifier.includes("@")) {
                result = await client.auth.signInWithPassword({email: identifier.toLowerCase(), password: formData.password})
            } else {
                const response = await fetch((import.meta.env.VITE_API_URL || "https://codesync-su2x.onrender.com").replace(/\/$/,"") + "/api/auth/login", {
                    method: "POST", redirect: "error",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ username: identifier, password: formData.password }),
                })
                if (response.status === 429) { setNotice("Try again in a minute."); return }
                if (response.status === 401) { setNotice("Invalid username or password."); return }
                if (!response.ok) throw Error()
                const tokens = await response.json()
                if (!tokens.access_token || !tokens.refresh_token) throw Error()
                result = await client.auth.setSession(tokens)
            }
            if (result.error || !result.data?.session) {
                setNotice(result.error?.status===429 ? "Too many attempts. Try again shortly." : "Invalid credentials or sign-in unavailable. Please check your details.")
                return
            }
            const role=await accountRole(client)
            const rejected=roleNotice(role,adminMode?"admin":"student")
            if(rejected){await clearStaged(client);setNotice(messages[rejected]);return}
            if(role==="admin"){
                sessionStorage.removeItem(LOGIN_INTENT)
                window.location.replace(ADMIN_PATH)
            } else {
                await moveStudent(client,supabase,sessionStorage,localStorage,STUDENT_STORAGE_KEY)
                window.location.replace("/")
            }
        } catch {
            if(client)await clearStaged(client).catch(()=>{})
            setNotice(messages.unavailable)
        } finally {
            sessionStorage.removeItem(LOGIN_INTENT)
            inFlight.current = false
            setSigningIn(false)
        }
    }

    const handleForgotPassword = async () => {
        const email = formData.email.trim().toLowerCase()
        setResetMessage("")
        setResetError("")

        if (!email || !email.includes("@")) {
            setResetError("Enter the email address linked to your CodeSync account.")
            toast.error("Enter the email address linked to your CodeSync account.")
            return
        }

        setResetSending(true)
        try {
            const { error } = await supabase.auth.resetPasswordForEmail(email, {
                redirectTo: `${window.location.origin}/?reset-password=true`,
            })

            if (error) throw error

            // Avoid revealing whether an account exists for this email.
            setResetMessage("If an account exists for this email, a password reset link has been sent. Check your inbox and spam folder.")
            toast.success("If an account exists for this email, a password reset link has been sent. Check your inbox and spam folder.")
        } catch (error) {

            setResetError("Could not send the reset email. Please try again.")
            toast.error("Could not send the reset email. Please try again.")
        } finally {
            setResetSending(false)
        }
    }

    const handleGoogleLogin = async () => {
        if (inFlight.current) return
        inFlight.current=true
        setSigningIn(true)
        setNotice("")
        try {
            const client=getAdminClient()
            await clearStaged(client)
            const previous=await readSession(supabase.auth,localStorage,STUDENT_STORAGE_KEY)
            if(previous.session){
                const result=await supabase.auth.signOut({scope:"local"})
                if(result.error)throw result.error
            }
            sessionStorage.setItem(LOGIN_INTENT,adminMode?"admin-google":"student-google")
            await startAdminGoogle(client.auth, window.location.origin)
        } catch {
            sessionStorage.removeItem(LOGIN_INTENT)
            setNotice(messages.oauth)
            inFlight.current=false
            setSigningIn(false)
        }
    }

    const tone = noticeTone(notice)
    const noticeClasses = tone === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" :
        tone === "warning" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-red-200 bg-red-50 text-red-800"

    return (
        <div data-auth-page className="min-h-screen overflow-hidden bg-[#f5f7fb] text-[#111827]">
            <div className="relative min-h-screen">

                {/* Background Grid */}
                <div
                    className="pointer-events-none absolute inset-0 opacity-[0.13]"
                    style={{
                        backgroundImage:
                            "linear-gradient(rgba(99,102,241,0.18) 1px, transparent 1px), linear-gradient(90deg, rgba(99,102,241,0.18) 1px, transparent 1px)",
                        backgroundSize: "48px 48px",
                    }}
                />

                {/* Background Glow */}
                <div className="pointer-events-none absolute -left-40 -top-40 h-[500px] w-[500px] rounded-full bg-indigo-600/[0.10] blur-[130px]" />

                <div className="pointer-events-none absolute -bottom-40 left-[35%] h-[500px] w-[500px] rounded-full bg-violet-600/[0.10] blur-[130px]" />

                <div className="pointer-events-none absolute right-[-200px] top-[20%] h-[500px] w-[500px] rounded-full bg-blue-600/[0.07] blur-[130px]" />

                <div className="relative mx-auto flex min-h-screen max-w-[1600px]">

                    {/* ================================================= */}
                    {/* LEFT SIDE */}
                    {/* ================================================= */}

                    <div className="hidden w-[54%] flex-col px-10 py-5 lg:flex xl:px-16">

                        {/* Header */}
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <BrandLogo className="h-10 w-10 shrink-0" />

                                <div>
                                    <h1 className="text-lg font-bold">
                                        Code
                                        <span className="text-primary">
                                            Sync
                                        </span>
                                    </h1>

                                    <p className="text-[9px] tracking-wide text-muted-foreground">
                                        YOUR CODING JOURNEY
                                    </p>
                                </div>
                            </div>

                            <div className="text-[11px] text-muted-foreground">
                                Track
                                <span className="mx-2">•</span>
                                Compete
                                <span className="mx-2">•</span>
                                Grow
                            </div>
                        </div>

                        {/* Hero */}
                        <div className="mt-20 max-w-[680px]">
                            <div className="inline-flex items-center rounded-full border border-primary/20 bg-primary/[0.07] px-3.5 py-1.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-violet-400">
                                <span className="mr-2 h-1.5 w-1.5 rounded-full bg-violet-400" />
                                All your coding progress. One platform.
                            </div>

                            <h2 className="mt-7 text-[54px] font-extrabold leading-[1.02] tracking-[-0.04em] xl:text-[62px]">
                                Code. Compete.
                                <br />

                                <span className="bg-gradient-to-r from-violet-400 via-indigo-400 to-blue-400 bg-clip-text text-transparent">
                                    Grow Together.
                                </span>
                            </h2>

                            <p className="mt-7 max-w-[620px] text-[15px] leading-7 text-slate-500">
                                Track your progress across LeetCode,
                                Codeforces, GeeksforGeeks and GitHub.
                                Compete with peers, improve your skills,
                                and become a better problem solver with
                                a community that grows together.
                            </p>
                        </div>

                        {/* Platforms */}
                        <div className="mt-10 flex items-center gap-9">
                            <Platform
                                symbol="LC"
                                name="LeetCode"
                                className="text-amber-400"
                            />

                            <Platform
                                symbol="CF"
                                name="Codeforces"
                                className="text-blue-400"
                            />

                            <Platform
                                symbol="GFG"
                                name="GeeksforGeeks"
                                className="text-green-400"
                            />

                            <Platform
                                symbol="GH"
                                name="GitHub"
                                className="text-slate-500"
                            />

                            <div className="h-8 w-px bg-[#dce1eb]" />

                            <span className="text-[10px] text-muted-foreground">
                                and more...
                            </span>
                        </div>

                        {/* Coding Visual */}
                        <div className="relative mt-12 min-h-[270px] max-w-[730px] overflow-hidden rounded-3xl border border-[#dce1eb] bg-white/95">

                            <div className="absolute right-[-80px] top-[-100px] h-[320px] w-[320px] rounded-full bg-primary/[0.10] blur-[90px]" />

                            {/* Code Editor */}
                            <div className="absolute bottom-[-10px] right-[-10px] h-[220px] w-[410px] rotate-[-2deg] rounded-xl border border-[#dce1eb] bg-[#f8f9fc] p-5 shadow-2xl">

                                <div className="mb-4 flex items-center gap-1.5">
                                    <span className="h-2 w-2 rounded-full bg-red-400/60" />
                                    <span className="h-2 w-2 rounded-full bg-yellow-400/60" />
                                    <span className="h-2 w-2 rounded-full bg-green-400/60" />
                                </div>

                                <div className="space-y-2 font-mono text-[9px]">
                                    <CodeLine
                                        number="01"
                                        text="function solve(arr) {"
                                        className="text-violet-300"
                                    />

                                    <CodeLine
                                        number="02"
                                        text="  let answer = 0;"
                                        className="text-slate-500"
                                    />

                                    <CodeLine
                                        number="03"
                                        text="  for (const x of arr) {"
                                        className="text-blue-300"
                                    />

                                    <CodeLine
                                        number="04"
                                        text="    answer += process(x);"
                                        className="text-slate-500"
                                    />

                                    <CodeLine
                                        number="05"
                                        text="  }"
                                        className="text-blue-300"
                                    />

                                    <CodeLine
                                        number="06"
                                        text="  return answer;"
                                        className="text-emerald-300"
                                    />

                                    <CodeLine
                                        number="07"
                                        text="}"
                                        className="text-violet-300"
                                    />
                                </div>
                            </div>

                            {/* Quote */}
                            <div className="relative z-10 max-w-[330px] px-9 py-9">
                                <div className="text-3xl text-primary">
                                    "
                                </div>

                                <p className="mt-2 text-[23px] font-semibold leading-9 text-slate-500">
                                    Discipline today,
                                    <br />

                                    <span className="text-blue-400">
                                        extraordinary
                                    </span>{" "}
                                    tomorrow.
                                </p>

                                <div className="mt-5 h-[2px] w-10 rounded-full bg-primary" />
                            </div>
                        </div>

                        {/* Features */}
                        <div className="mt-auto flex items-center gap-8 pt-9">
                            <Feature
                                icon={BarChart3}
                                text="Track Progress"
                            />

                            <Feature
                                icon={Users}
                                text="Compete with Peers"
                            />

                            <Feature
                                icon={Trophy}
                                text="Build Your Profile"
                            />

                            <Feature
                                icon={Code2}
                                text="Be Job Ready"
                            />
                        </div>
                    </div>

                    {/* ================================================= */}
                    {/* RIGHT SIDE */}
                    {/* ================================================= */}

                    <div className="flex w-full items-center justify-center px-5 py-8 lg:w-[46%] lg:px-10">

                        <div className="w-full max-w-[500px]">

                            {/* Login Card */}
                            <div className="relative overflow-hidden rounded-[24px] border border-[#dce1eb] bg-white/95 p-6 shadow-[0_20px_70px_rgba(15,23,42,0.10)] backdrop-blur-xl sm:p-8">

                                {/* Glow */}
                                <div className="pointer-events-none absolute left-1/2 top-[-160px] h-[280px] w-[420px] -translate-x-1/2 rounded-full bg-primary/[0.08] blur-[90px]" />

                                <div className="relative">

                                    {/* Header */}
                                    <div className="mb-4 text-center">
                                        <BrandLogo className="mx-auto mb-5 h-11 w-11" />

                                        <h2 className="text-[29px] font-bold tracking-tight">
                                            Welcome Back
                                        </h2>

                                        <p className="mt-2 text-xs text-muted-foreground">
                                            {adminMode ? "Sign in to the CodeSync admin console." : "Sign in to continue your coding journey."}
                                        </p>
                                    </div>

                                    <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-[#dce1eb] bg-[#f5f7fb] p-1 text-xs font-semibold">
                                        <a href="/login" aria-current={!adminMode ? "page" : undefined}
                                            className={"flex items-center justify-center gap-2 rounded-lg px-2 py-2.5 " + (!adminMode ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500 hover:text-indigo-600")}>
                                            <Users size={16}/> Student Login
                                        </a>
                                        <a href={ADMIN_LOGIN_PATH} aria-current={adminMode ? "page" : undefined}
                                            className={"flex items-center justify-center gap-2 rounded-lg px-2 py-2.5 " + (adminMode ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500 hover:text-indigo-600")}>
                                            <ShieldCheck size={16}/> Admin Login
                                        </a>
                                    </div>
                                    {notice && <div role={tone === "success" ? "status" : "alert"} className={`mb-4 flex gap-2 rounded-lg border p-3 text-xs font-semibold leading-5 ${noticeClasses}`}>
                                        {tone === "success" ? <CheckCircle2 size={16} className="mt-0.5 shrink-0"/> : <AlertCircle size={16} className="mt-0.5 shrink-0"/>}
                                        <div>{notice}
                                            {notice === messages["use-admin"] && <a href={ADMIN_LOGIN_PATH} className="mt-1 block underline underline-offset-2">Go to Admin Login</a>}
                                            {notice === messages.denied && <a href="/login" className="mt-1 block underline underline-offset-2">Go to Student Login</a>}
                                        </div>
                                    </div>}
                                    {adminMode && <div className="mb-4 flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-semibold leading-5 text-red-800"><ShieldCheck size={16} className="mt-0.5 shrink-0"/><span>Authorized staff only. Authenticator verification is required after sign-in.</span></div>}
                                    <form
                                        onSubmit={handleSubmit}
                                        className="space-y-5"
                                    >

                                        {/* Email */}
                                        <InputField
                                            label={adminMode ? "Admin email" : "Email or Username"}
                                            icon={Mail}
                                            type={adminMode ? "email" : "text"}
                                            name="email"
                                            value={formData.email}
                                            onChange={handleChange}
                                            placeholder={adminMode ? "you@example.com" : "you@example.com or username"}
                                        />

                                        {/* Password */}
                                        <div>
                                            <div className="mb-2 flex items-center justify-between">
                                                <label className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                                                    Password
                                                </label>

                                                <button
                                                    type="button"
                                                    onClick={handleForgotPassword}
                                                    disabled={resetSending}
                                                    className="text-[10px] font-semibold text-violet-600 transition-colors hover:text-violet-700 disabled:cursor-not-allowed disabled:opacity-60"
                                                >
                                                    {resetSending ? "Sending link..." : "Forgot password?"}
                                                </button>
                                            </div>

                                            <div className="flex h-[54px] items-center gap-3 rounded-xl border border-[#dce1eb] bg-white px-4 transition-all focus-within:border-violet-500/50 focus-within:bg-[#f8f9fc]">

                                                <LockKeyhole
                                                    size={17}
                                                    className="shrink-0 text-slate-500"
                                                />

                                                <input
                                                    type={
                                                        showPassword
                                                            ? "text"
                                                            : "password"
                                                    }
                                                    name="password"
                                                    value={
                                                        formData.password
                                                    }
                                                    onChange={
                                                        handleChange
                                                    }
                                                    placeholder="Enter your password"
                                                    required
                                                    className="w-full bg-transparent text-xs text-[#111827] outline-none placeholder:text-slate-500"
                                                />

                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setShowPassword(
                                                            (prev) =>
                                                                !prev
                                                        )
                                                    }
                                                    className="text-slate-500 transition-colors hover:text-slate-500"
                                                >
                                                    {showPassword ? (
                                                        <EyeOff size={17} />
                                                    ) : (
                                                        <Eye size={17} />
                                                    )}
                                                </button>
                                            </div>
                                        </div>

                                        {(resetMessage || resetError) && (
                                            <p role="status" className={`text-xs leading-5 ${resetError ? "text-red-600" : "text-emerald-700"}`}>
                                                {resetError || resetMessage}
                                            </p>
                                        )}

                                        {/* Sign In */}
                                        <button
                                            type="submit" disabled={signingIn}
                                            className="group flex h-[54px] w-full items-center justify-center gap-3 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 text-sm font-semibold text-white shadow-[0_10px_35px_rgba(99,102,241,0.22)] transition-all duration-200 hover:-translate-y-0.5 hover:from-indigo-400 hover:to-violet-400 hover:shadow-[0_14px_40px_rgba(99,102,241,0.30)]"
                                        >
                                            {adminMode ? "Sign In as Admin" : "Sign In"}

                                            <ArrowRight
                                                size={17}
                                                className="transition-transform duration-200 group-hover:translate-x-1"
                                            />
                                        </button>
                                    </form>

                                    {/* Divider */}
                                    <div className="my-6 flex items-center gap-3">
                                        <div className="h-px flex-1 bg-[#dce1eb]" />

                                        <span className="text-[9px] uppercase tracking-wider text-muted-foreground">
                                            or continue with
                                        </span>

                                        <div className="h-px flex-1 bg-[#dce1eb]" />
                                    </div>

                                    {/* Google */}
                                    <button
                                        type="button"
                                        onClick={handleGoogleLogin}
                                        disabled={signingIn}
                                        className="flex h-[53px] w-full items-center justify-center gap-3 rounded-xl border border-[#dce1eb] bg-white text-xs font-semibold text-slate-500 transition-all hover:border-slate-600 hover:bg-[#f1f3f8]"
                                    >
                                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white font-bold text-[#4285F4]">
                                            G
                                        </span>

                                        {notice === messages.oauth ? "Retry Google Login" : "Continue with Google"}
                                    </button>
                                    <p className="mt-2 text-center text-[11px] text-slate-500">Google sign-in uses your basic identity details to open the correct CodeSync account.</p>

                                    {/* Security */}
                                    <div className="mt-7 flex items-center justify-center gap-3">
                                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-400">
                                            <ShieldCheck size={18} />
                                        </div>

                                        <div>
                                            <p className="text-[10px] font-medium text-slate-500">
                                                Secure & Private
                                            </p>

                                            <p className="mt-0.5 text-[9px] text-muted-foreground">
                                                Built for coders, by coders.
                                            </p>
                                        </div>
                                    </div>

                                    {!adminMode && !flags.registration && <p className="text-sm text-amber-700">New registrations are temporarily paused. Existing accounts can sign in.</p>}
                                    <div className="mt-7 border-t border-[#dce1eb] pt-6 text-center">
                                        <p className="text-[10px] text-muted-foreground">
                                            Don't have access?
                                            <span className="ml-1.5 font-semibold text-violet-400">
                                                Contact your administrator
                                            </span>
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {/* Footer */}
                            <div className="mt-5 text-center">
                                <p className="text-[9px] text-muted-foreground">
                                    CodeSync • Track your journey. Build your future.
                                </p>
                                <div className="mt-3 flex items-center justify-center gap-4 text-[10px]">
                                    <a
                                        href="/privacy-policy"
                                        className="text-slate-500 transition-colors hover:text-violet-600 hover:underline"
                                    >
                                        Privacy Policy
                                    </a>
                                    <span className="text-slate-300">·</span>
                                    <a
                                        href="/terms"
                                        className="text-slate-500 transition-colors hover:text-violet-600 hover:underline"
                                    >
                                        Terms of Service
                                    </a>
                                </div>
                                <CreatorCredit light className="mt-3"/>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}

/* ========================================================= */
/* COMPONENTS                                                */
/* ========================================================= */

function Platform({ symbol, name, className }) {
    return (
        <div className="flex min-w-[70px] flex-col items-center gap-2">
            <div
                className={`flex h-12 w-12 items-center justify-center rounded-xl border border-[#dce1eb] bg-[#f1f3f8] font-mono text-[10px] font-bold ${className}`}
            >
                {symbol}
            </div>

            <span className="text-[9px] text-muted-foreground">
                {name}
            </span>
        </div>
    )
}

function Feature({ icon: Icon, text }) {
    return (
        <div className="flex items-center gap-2 text-[10px] text-slate-500">
            <Icon size={14} className="text-primary" />
            <span>{text}</span>
        </div>
    )
}

function CodeLine({ number, text, className }) {
    return (
        <div className="flex gap-4">
            <span className="w-4 text-right text-slate-500">
                {number}
            </span>

            <span className={className}>
                {text}
            </span>
        </div>
    )
}

function InputField({
    label,
    icon: Icon,
    type,
    name,
    value,
    onChange,
    placeholder,
}) {
    return (
        <div>
            <label className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                {label}
            </label>

            <div className="flex h-[54px] items-center gap-3 rounded-xl border border-[#dce1eb] bg-white px-4 transition-all focus-within:border-violet-500/50 focus-within:bg-[#f8f9fc]">
                <Icon
                    size={17}
                    className="shrink-0 text-slate-500"
                />

                <input
                    type={type}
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

export default AuthPage