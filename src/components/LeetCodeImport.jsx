import { useState, useEffect, useCallback } from "react";
import { ArrowLeft, Copy, RefreshCw, ExternalLink } from "lucide-react";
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
    setBusy(true);
    setMessage("");
    setPair(null);
    try {
      const result = await request("code", method);
      if (method === "POST") setPair(result);
      else setMessage("Extension access revoked.");
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  const btn =
    "inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold disabled:opacity-50 cursor-pointer";
  return (
    <main className="mx-auto max-w-5xl p-4 md:p-10">
      <a href="/" className="inline-flex items-center gap-2 text-sm">
        <ArrowLeft size={16} />
        CodeSync
      </a>
      <p className="mt-8 text-xs uppercase font-bold tracking-widest text-primary">
        DSA Workspace
      </p>
      <h1 className="mt-1 text-3xl font-bold">LeetCode library</h1>
      <section className="my-6 rounded-2xl border border-border bg-card p-5">
        <h2 className="font-semibold">Connect Chrome</h2>
        <p className="my-3 text-sm text-muted-foreground">
          Verify LeetCode in Student Profile. Generate a code and paste it into
          the CodeSync extension within 5 minutes. A new code disconnects the
          previous browser. Import access lasts 30 days.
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
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(pair.code);
                  setMessage("Code copied.");
                } catch {
                  setMessage("Select and copy the code manually.");
                }
              }}
            >
              <Copy size={14} />
              Copy code
            </button>
          </div>
        )}
      </section>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">
          Solved {data && "· " + data.total}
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
        <p className="mt-6">
          No imports yet. Open LeetCode and choose Sync now in the extension.
        </p>
      )}
      {data?.total > 0 && (
        <>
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
                {data.rows.map((q) => (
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
                    <td className="p-4">{q.difficulty || "—"}</td>
                    <td className="p-4">{q.tags.join(", ") || "—"}</td>
                    <td className="p-4">
                      {q.first_solved_at?.slice(0, 10) || "—"}
                    </td>
                  </tr>
                ))}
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
    </main>
  );
}
