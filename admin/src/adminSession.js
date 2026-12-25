// A separate, tab-scoped session; never share student credentials or pass tokens in a URL.
export const ADMIN_STORAGE_KEY = "codesync-admin-auth-v1";

export function adminAuthOptions(storage) {
  return { persistSession: true, storage, storageKey: ADMIN_STORAGE_KEY,
    autoRefreshToken: true, detectSessionInUrl: false, flowType: "pkce" };
}

export function sessionDenied(error) {
  return error?.status === 401 || error?.status === 403 ||
    error?.code === "session_not_found" || error?.code === "refresh_token_not_found" ||
    error?.code === "refresh_token_already_used";
}

// Local assurance only chooses the next screen. The server is the authority.
export async function resumeAdmin(auth, api) {
  const { data, error } = await auth.getSession();
  if (error) throw error;
  if (!data.session) return { mode: "password" };
  if (await api("check") !== true) throw Object.assign(Error("Admin access denied."), {status:403});
  const assurance = await auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error) throw assurance.error;
  if (assurance.data.currentLevel === "aal2") {
    let staff;
    try { staff = await api("me"); } // verified token, active membership, live AAL2 session
    catch(error) {
      if(!["MFA_EXPIRED","MFA_REQUIRED"].includes(error?.code))throw error;
      const factors=await auth.mfa.listFactors();
      if(factors.error)throw factors.error;
      const existing=factors.data.totp.find(f=>f.status==="verified");
      return existing?{mode:"mfa",factor:existing}:{mode:"enroll"};
    }
    const user = data.session.user;
    if (!staff || !["SUPER_ADMIN","ADMIN","MODERATOR"].includes(staff.role) || staff.id !== user?.id) {
      throw Object.assign(Error("Admin membership could not be verified."), {status:403});
    }
    return { mode: "console", staff: { ...staff, name: String(staff.displayName ||
      user?.user_metadata?.full_name || user?.email?.split("@")[0] || "Admin").slice(0,45) } };
  }
  const factors = await auth.mfa.listFactors();
  if (factors.error) throw factors.error;
  const existing = factors.data.totp.find(f => f.status === "verified");
  return existing ? { mode: "mfa", factor: existing } : { mode: "enroll" };
}
