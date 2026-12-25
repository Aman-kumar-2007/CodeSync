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
import {AcademicFields,academicForm,academicPayload} from "./AcademicDetails"
import {ChevronLeft,GraduationCap,LogOut} from "lucide-react"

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

function ProfileSetup({ onComplete, academicOnly=false, initialProfile={}, onLogout }) {
    const [step,setStep]=useState(academicOnly?1:0)
    const [error,setError]=useState("")
    const submitLock = useRef(false)
    const passwordSetRef=useRef(null)
    const [submitting, setSubmitting] = useState(false)
    const [showPassword, setShowPassword] =
        useState(false)

    const [showConfirmPassword, setShowConfirmPassword] =
        useState(false)

    const githubPollRef = useRef(null)

    const [formData, setFormData] = useState({
        ...academicForm(initialProfile),
        fullName: initialProfile.name||"",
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

    useEffect(()=>{
        let live=true
        supabase.auth.getUser().then(async ({data})=>{
            if(!live||!data?.user)return
            const u=data.user,m=u.user_metadata||{}
            setFormData(prev=>({...prev,fullName:prev.fullName||m.full_name||m.fullName||m.name||u.email?.split("@")[0]||""}))
            if(academicOnly)return
            const {data:accounts,error}=await supabase.from("platform_accounts").select("platform,username,verification_status").eq("user_id",u.id).eq("verification_status","VERIFIED")
            if(!live||error||!Array.isArray(accounts))return
            for(const a of accounts){
                const platform=a.platform?.toLowerCase()
                if(!["leetcode","codeforces","gfg","github"].includes(platform)||!a.username)continue
                setFormData(prev=>({...prev,[platform]:a.username}))
                setVerification(prev=>({...prev,[platform]:{status:"verified",code:"",instructions:""}}))
            }
        }).catch(()=>{})
        return()=>{live=false}
    },[academicOnly])
    const accountValid=()=>{
        if(!formData.fullName.trim()||formData.fullName.trim().length>120)throw Error("Enter your full name.")
        if(!/^[A-Za-z0-9_][A-Za-z0-9_.-]{2,29}$/.test(formData.username.trim()))throw Error("Choose a username with 3–30 valid characters.")
        if(formData.password.length<8)throw Error("Use at least 8 characters for your password.")
        if(formData.password!==formData.confirmPassword)throw Error("Passwords do not match.")
    }
    const nextStep=()=>{
        try{if(step===0)accountValid();else academicPayload(formData);setError("");setStep(x=>x+1)}catch(e){setError(e.message)}
    }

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
        if(!academicOnly&&step<2){nextStep();return}
        if (submitLock.current) return
        submitLock.current=true;setSubmitting(true);setError("")
        try{
            if(!academicOnly)accountValid()
            const details=academicPayload(formData)
            const {data:{user},error:userError}=await supabase.auth.getUser()
            if(userError||!user)throw Error("Your session expired. Sign in again.")
            if(!academicOnly){
                for(const platform of ["leetcode","codeforces","gfg","github"]){
                    if(formData[platform]?.trim()&&verification[platform].status!=="verified")throw Error("Verify or clear unverified coding accounts before continuing.")
                }
                if(Object.values(verification).some(x=>x.status==="loading"))throw Error("Please wait for account verification.")
                // A username conflict can happen after Auth has accepted the password.
                // Retry the database transaction without resetting the same password.
                if(passwordSetRef.current!==formData.password){
                    const {error:passwordError}=await supabase.auth.updateUser({password:formData.password})
                    if(passwordError&&passwordError.code!=="same_password")throw passwordError
                    passwordSetRef.current=formData.password
                }
            }
            const {error:saveError}=await supabase.rpc("cs_complete_academic_setup",{
                p_name:formData.fullName.trim()||user.user_metadata?.full_name||user.email?.split("@")[0]||"Student",
                p_username:academicOnly?null:formData.username.trim(),
                p_details:details
            })
            if(saveError)throw Error(saveError.code==="23505"?"That username is already taken. Go back to Account.":saveError.code==="42501"?"Unable to complete setup. Please sign in again.":saveError.code==="22023"?"Check all required academic details.":"Could not save profile. Please retry.")
            if(!academicOnly){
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


            }
            toast.success("Profile completed successfully.")
            onComplete?.()
        }catch(e){setError(e.message||"Unable to complete setup.")}
        finally{submitLock.current=false;setSubmitting(false)}
    }

    const verifiedCount =
        Object.values(verification).filter(
            (platform) =>
                platform.status === "verified"
        ).length

    return (
      <main className="min-h-screen bg-background text-foreground px-4 py-6 sm:py-10">
        <div className="mx-auto max-w-[680px]">
          <header className="mb-5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2"><BrandLogo className="h-9 w-9"/><strong className="text-xl">Code<span className="text-primary">Sync</span></strong></div>
            {onLogout&&<button type="button" onClick={onLogout} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"><LogOut size={15}/> Sign out</button>}
          </header>
          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
            <h1 className="text-2xl font-bold">{academicOnly?"Complete academic details":"Complete your profile"}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{academicOnly?"Your account and coding progress are already saved. Just add your academic details.":"A few quick details to personalize your coding journey."}</p>
            {!academicOnly&&<ol className="my-5 grid grid-cols-3 gap-2" aria-label="Setup progress">{["Account","Academics","Platforms"].map((name,i)=><li key={name} aria-current={step===i?"step":undefined} className="space-y-1.5"><div className={"h-1.5 rounded-full "+(i<=step?"bg-primary":"bg-muted")}/><div className={"flex items-center gap-1 text-xs font-semibold "+(step===i?"text-primary":"text-muted-foreground")}>{i<step&&<Check size={13}/>} {name}</div></li>)}</ol>}
            <form onSubmit={handleSubmit} className="mt-5 space-y-5">
              {step===0&&<div className="grid gap-3 sm:grid-cols-2">
                <label className="sm:col-span-2 grid gap-1.5 text-xs font-semibold">Full name<input name="fullName" required maxLength={120} value={formData.fullName} onChange={handleChange} className="w-full rounded-xl border border-border bg-background px-3 py-3 text-sm outline-none focus:border-primary"/></label>
                <div className="sm:col-span-2"><InputField label="Username" icon={User} name="username" value={formData.username} onChange={handleChange} placeholder="your_username" prefix="@"/></div>
                <PasswordField label="Create password" name="password" value={formData.password} onChange={handleChange} placeholder="At least 8 characters" showPassword={showPassword} setShowPassword={setShowPassword}/>
                <PasswordField label="Confirm password" name="confirmPassword" value={formData.confirmPassword} onChange={handleChange} placeholder="Repeat password" showPassword={showConfirmPassword} setShowPassword={setShowConfirmPassword}/>
              </div>}
              {step===1&&<><div className="flex items-center gap-2 font-bold"><GraduationCap className="text-primary" size={20}/> Academic details</div><AcademicFields value={formData} onChange={handleChange} disabled={submitting}/></>}
              {step===2&&<><div className="flex items-center justify-between gap-3"><div><h2 className="font-bold">Connect coding accounts</h2><p className="text-xs text-muted-foreground">Optional · verify only the accounts you use.</p></div><span className="text-xs text-primary">{verifiedCount}/4 verified</span></div>
                <details className="rounded-xl border border-border bg-background p-3 text-xs text-muted-foreground"><summary className="cursor-pointer font-semibold text-foreground">How verification works</summary><p className="mt-2">Enter your handle, copy the verification code to the indicated profile field, then verify. You can connect accounts later from Student Profile.</p></details>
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
                                                iconClass="text-muted-foreground"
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


              </>}
              {error&&<p role="alert" className="rounded-lg bg-red-500/10 p-3 text-sm text-red-500">{error}</p>}
              <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
                {!academicOnly&&step>0&&<button type="button" disabled={submitting} onClick={()=>{setStep(x=>x-1);setError("")}} className="inline-flex items-center gap-1 rounded-xl border border-border px-4 py-3 text-sm font-semibold"><ChevronLeft size={16}/> Back</button>}
                <button type="submit" disabled={submitting} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white disabled:opacity-60">{submitting?"Saving…":academicOnly?"Save and continue":step===2?"Complete setup":"Continue"}<ArrowRight size={17}/></button>
              </div>
              {!academicOnly&&step===2&&<p className="text-xs text-center text-muted-foreground">You can finish with no connected platforms.</p>}
            </form>
          </section>
        </div>
      </main>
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
            <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">
                {label}
            </label>

            <div className="flex h-[48px] items-center gap-3 rounded-xl border border-border bg-card px-4 focus-within:border-violet-500/50">
                {prefix ? (
                    <span className="text-xs font-medium text-muted-foreground">
                        {prefix}
                    </span>
                ) : (
                    <Icon
                        size={16}
                        className="shrink-0 text-muted-foreground"
                    />
                )}

                <input
                    type="text"
                    name={name}
                    aria-label={label}
                    value={value}
                    onChange={onChange}
                    placeholder={placeholder}
                    required
                    className="w-full bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground"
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
            <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">
                {label}
            </label>

            <div className="flex h-[48px] items-center gap-3 rounded-xl border border-border bg-card px-4 focus-within:border-violet-500/50">
                <LockKeyhole
                    size={16}
                    className="shrink-0 text-muted-foreground"
                />

                <input
                    type={
                        showPassword
                            ? "text"
                            : "password"
                    }
                    name={name}
                    aria-label={label}
                    value={value}
                    onChange={onChange}
                    placeholder={placeholder}
                    required
                    className="w-full bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground"
                />

                <button
                    type="button"
                    aria-label={showPassword?"Hide password":"Show password"}
                    onClick={() =>
                        setShowPassword(
                            (prev) => !prev
                        )
                    }
                    className="text-muted-foreground hover:text-muted-foreground"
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
                    : "border-border bg-card hover:border-primary/20"
                }
            `}
        >
            {/* Header */}

            <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                    <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-card/[0.03] ${iconClass}`}
                    >
                        <Icon size={17} />
                    </div>

                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <p className="text-xs font-semibold">
                                {name}
                            </p>

                            {optional && (
                                <span className="rounded-full border border-border bg-secondary px-1.5 py-0.5 text-[7px] font-medium uppercase tracking-wider text-muted-foreground">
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
                        className="rounded-lg border border-border p-2 text-muted-foreground hover:bg-secondary hover:text-foreground"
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
                                className="text-muted-foreground hover:text-foreground disabled:opacity-40"
                            >
                                <RefreshCw size={13} />
                            </button>
                        )}
                    </div>

                    {!isGithub && !isLoading && (
                        <>
                            {/* Exact Instructions */}

                            <div className="mt-3 rounded-lg border border-border bg-[#f8f9fc] p-3">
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

                                                    <p className="text-[9px] leading-4 text-muted-foreground">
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
                                    className="flex items-center gap-1 text-[8px] text-muted-foreground hover:text-foreground"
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
                                    className="flex h-8 items-center justify-center rounded-lg border border-border px-3 text-muted-foreground hover:bg-secondary hover:text-foreground"
                                >
                                    <X size={12} />
                                </button>
                            </div>
                        </>
                    )}

                    {isGithub && (
                        <div className="mt-3 flex items-center gap-2 rounded-lg border border-border bg-[#f8f9fc] px-3 py-2">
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
                            className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-card px-3 text-[10px] text-foreground outline-none placeholder:text-muted-foreground focus:border-violet-500/50"
                        />
                    ) : (
                        <div className="flex h-9 min-w-0 flex-1 items-center rounded-lg border border-border bg-card px-3 text-[9px] text-muted-foreground">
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