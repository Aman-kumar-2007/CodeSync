import React, { useEffect, useState, useRef } from "react";
import { Megaphone, X } from "lucide-react";
import { supabase } from "../lib/supabase";
export default function AdminBanners({ userId }) {
  const [list, set] = useState([]);
  const dismissed = useRef(new Set());
  const key = (id) => "cs-banner-" + userId + "-" + id;
  const isDismissed = (id) => {
    if (dismissed.current.has(id)) return true;
    try { return Boolean(localStorage.getItem(key(id)) || sessionStorage.getItem(key(id))); } catch { return false; }
  };
  useEffect(() => {
    let current = true,
      loading = false;
    async function refresh() {
      if (document.hidden || loading) return;
      loading = true;
      try {
        const { data, error } = await supabase.rpc("cs_active_banners");
        if (current && !error && Array.isArray(data))
          set(
            data.filter(
              (b) =>
                Date.parse(b.ends) > Date.now() &&
                !isDismissed(b.id),
            ),
          );
      } catch {
      } finally {
        loading = false;
      }
    }
    refresh();
    const timer = setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      current = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [userId]);
  if (!list.length) return null;
  return (
    <section
      aria-label="Announcements"
      className="grid gap-2 px-4 pt-4 md:px-8"
    >
      {list.map((b) => (
        <div
          className="flex gap-3 items-start rounded-xl border border-primary/20 bg-primary/5 p-4"
          key={b.id}
        >
          <Megaphone size={20} className="text-primary shrink-0" />
          <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <strong>{b.title}</strong>
            <p className="text-sm whitespace-pre-wrap">{b.body}</p>
          </div>
          <button
            type="button"
            className="relative z-10 shrink-0 cursor-pointer rounded-lg p-2 hover:bg-primary/10"
            aria-label="Dismiss announcement"
            onClick={() => {
              dismissed.current.add(b.id);
              set(old => old.filter((r) => r.id !== b.id));
              try {
                localStorage.setItem(key(b.id), "1");
              } catch {}
            }}
          >
            <X size={16} />
          </button>
        </div>
      ))}
    </section>
  );
}
