import { toast, confirmAction, copyText } from "../feedback/store"
import { useState, useEffect, useCallback } from "react";
import { Copy, RefreshCw, ExternalLink, Search, Globe as Chrome, BookOpen } from "lucide-react";
import { supabase } from "../lib/supabase";
const api =
  (
    import.meta.env.VITE_API_URL || "https://codesync-su2x.onrender.com"
  ).replace(/\/$/, "") + "/api/lc-import/";
async function request(path, method = "GET") {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw Error("Sign in to CodeSync first.");
  const response = await fetch(api + path, {
    method,
    headers: { Authorization: "Bearer " + session.access_token },
    cache: "no-store",
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw Error(data?.message || "Check your backend deployment.");
  return data;
}
export default function LeetCodeImport() {
  const [page, setPage] = useState(1),
    [data, setData] = useState(null),
    [message, setMessage] = useState(""),
    [pair, setPair] = useState(null),
    [busy, setBusy] = useState(false),
    [refresh, setRefresh] = useState(0);
  const [search, setSearch] = useState("");
  const [difficulty, setDifficulty] = useState("All");
  const rows = data?.rows || [];
  const filtered = rows.filter(q => (difficulty === "All" || q.difficulty === difficulty) && [q.title, q.number, ...(q.tags || [])].join(" ").toLowerCase().includes(search.toLowerCase().trim()));
  const reload = useCallback(() => setRefresh((n) => n + 1), []);
  useEffect(() => {
    let active = true;
    setData(null);
    setMessage("");
    request("library?page=" + page)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((e) => {
        if (active) setMessage(e.message);
      });
    return () => {
      active = false;
    };
  }, [page, refresh]);
  useEffect(() => {
    if (!pair) return;
    const timeout = setTimeout(() => setPair(null), 300000);
    return () => clearTimeout(timeout);
  }, [pair]);
  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") window.location.replace("/");
    });
    return () => subscription.unsubscribe();
  }, []);
  async function connect(method) {
    if (method === "DELETE" && !await confirmAction("Revoke this extension’s access?", {title:"Revoke access",confirmLabel:"Revoke",danger:true})) return;
    setBusy(true);
    setMessage("");
    setPair(null);
    try {
      const result = await request("code", method);
      if (method === "POST") { setPair(result); toast.info("Pairing code generated. Use it within five minutes."); }
      else toast.success("Extension access revoked.");
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }
  const btn =
    "inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold disabled:opacity-50 cursor-pointer";
  return (
    <div className="w-full min-w-0 space-y-5 p-4 md:p-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">DSA Workspace</p>
        <h1 className="mt-1 text-2xl font-bold text-foreground">LeetCode Library</h1>
        <p className="mt-1 text-sm text-muted-foreground">Import and organize your solved problems in one place.</p>
      </header>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[ ["Total imported", data?.total ?? "—", "text-primary"], ...["Easy", "Medium", "Hard"].map((d,i) => [d + " · this page", data ? rows.filter(q => q.difficulty === d).length : "—", ["text-emerald-500", "text-amber-500", "text-red-500"][i]]) ].map(([label,value,color]) => (
          <div key={label} className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs font-medium text-muted-foreground">{label}</p>
            <p className={`mt-2 text-2xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>
      <section className="rounded-xl border border-border bg-card p-4 md:p-5">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-primary/10 p-2 text-primary"><Chrome size={20}/></div>
          <div><h2 className="font-semibold">Connect Chrome extension</h2><p className="text-xs text-muted-foreground">Secure account pairing</p></div>
        </div>
        <p className="my-3 text-sm text-muted-foreground">
          Verify LeetCode in Student Profile, then paste the generated code into the extension within 5 minutes. A new code disconnects the previous browser. Access lasts 30 days.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            disabled={busy || !data}
            className={btn + " bg-primary text-primary-foreground"}
            onClick={() => connect("POST")}
          >
            Generate code
          </button>
          <button
            disabled={busy || !data}
            className={btn}
            onClick={() => connect("DELETE")}
          >
            Revoke access
          </button>
        </div>
        {pair && (
          <div className="mt-4 space-y-2">
            <p>Pairing @{pair.handle} · Keep this code private</p>
            <input
              aria-label="One-time code"
              className="w-full rounded-lg bg-muted p-3 font-mono"
              readOnly
              value={pair.code}
              onFocus={(e) => e.target.select()}
            />
            <button
              className={btn}
              onClick={() => copyText(pair.code, "Pairing code copied.")}
            >
              <Copy size={14} />
              Copy code
            </button>
          </div>
        )}
      </section>
      <section className="rounded-xl border border-border bg-card p-4 md:p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">
          Solved questions {data && "· " + data.total}
        </h2>
        <button className={btn} onClick={reload}>
          <RefreshCw size={15} />
          Refresh
        </button>
      </div>
      {message && (
        <p role="status" className="my-4">
          {message}
        </p>
      )}
      {!data && !message && <p className="mt-6">Loading your library…</p>}
      {data && !data.total && (
        <div className="py-12 text-center"><BookOpen size={30} className="mx-auto mb-3 text-muted-foreground"/><p className="font-semibold">Your library is empty</p><p className="mt-1 text-sm text-muted-foreground">Open LeetCode and choose Sync now in the extension.</p></div>
      )}
      {data?.total > 0 && (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-border bg-background px-3"><Search size={16} className="text-muted-foreground"/><input aria-label="Search current page" placeholder="Search this page" value={search} onChange={e=>setSearch(e.target.value)} className="w-full min-w-0 bg-transparent py-2 text-sm outline-none"/></label>
            <select aria-label="Filter current page by difficulty" value={difficulty} onChange={e=>setDifficulty(e.target.value)} className="rounded-lg border border-border bg-background px-3 py-2 text-sm">{["All","Easy","Medium","Hard"].map(d=><option key={d}>{d}</option>)}</select>
          </div>
          <div className="my-4 overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="bg-muted">
                <tr>
                  {["Problem", "Difficulty", "Topics", "First solved"].map(
                    (t) => (
                      <th key={t} className="p-4">
                        {t}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {filtered.map((q) => (
                  <tr key={q.slug} className="border-t border-border">
                    <td className="p-4">
                      <a
                        className="font-semibold hover:underline"
                        target="_blank"
                        rel="noreferrer"
                        href={"https://leetcode.com/problems/" + q.slug + "/"}
                      >
                        {q.number && q.number + ". "}
                        {q.title} <ExternalLink className="inline" size={13} />
                      </a>
                    </td>
                    <td className="p-4"><span className={`font-medium ${q.difficulty === "Easy" ? "text-emerald-500" : q.difficulty === "Medium" ? "text-amber-500" : q.difficulty === "Hard" ? "text-red-500" : "text-muted-foreground"}`}>{q.difficulty || "—"}</span></td>
                    <td className="p-4"><div className="flex flex-wrap gap-1">{(q.tags || []).map(tag => <span key={tag} className="rounded-md bg-muted px-2 py-1 text-xs">{tag}</span>)}{!q.tags?.length && "—"}</div></td>
                    <td className="p-4">
                      {q.first_solved_at?.slice(0, 10) || "—"}
                    </td>
                  </tr>
                ))}
                {!filtered.length && <tr><td colSpan={4} className="p-6 text-center text-muted-foreground">No matching questions on this page.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between">
            <button
              className={btn}
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </button>
            {page} / {Math.ceil(data.total / 25)}
            <button
              className={btn}
              disabled={page * 25 >= data.total}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        </>
      )}
      </section>
    </div>
  );
}
