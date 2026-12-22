import React, { useState } from "react";
import { MessageSquare } from "lucide-react";
import { supabase } from "../lib/supabase";
export default function FeedbackForm() {
  const [busy, lock] = useState(false),
    [result, set] = useState("");
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget,
      f = new FormData(form);
    lock(true);
    set("");
    try {
      const { error } = await supabase.rpc("cs_feedback", {
        category: f.get("category"),
        message: f.get("message").trim(),
      });
      if (error) throw error;
      form.reset();
      set("Sent to the CodeSync team.");
    } catch (x) {
      set(
        x.code === "P0001"
          ? "Three reports per hour. Try again later."
          : x.code === "42501"
            ? "Feedback is unavailable for this account right now."
            : "Unable to send. Check your message and retry.",
      );
    } finally {
      lock(false);
    }
  }
  return (
    <details className="mx-5 mb-8 rounded-xl border border-primary/20 p-4 text-sm">
      <summary className="cursor-pointer">
        <MessageSquare size={16} className="inline mr-2" />
        Send feedback or report a bug
      </summary>
      <form onSubmit={submit} className="grid gap-3 pt-4">
        <select
          name="category"
          aria-label="Report type"
          className="bg-background rounded-lg border p-2"
        >
          <option>Feedback</option>
          <option>Bug</option>
          <option>Support</option>
        </select>
        <textarea
          aria-label="Message"
          className="bg-background rounded-lg border p-3"
          name="message"
          placeholder="Describe the issue in 10–800 characters. Leave out passwords and keys."
          required
          minLength={10}
          maxLength={800}
        />
        <button
          className="justify-self-start rounded-lg bg-primary px-4 py-2 text-white"
          disabled={busy}
        >
          {busy ? "Sending…" : "Submit"}
        </button>
        <span role="status">{result}</span>
      </form>
    </details>
  );
}
