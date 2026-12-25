import { ArrowRight, BarChart3, BookOpen, CalendarDays, Code2, Layers, Route, Bot, Trophy, ShieldCheck } from "lucide-react";
import { PublicHeader, PublicFooter } from "./LegalLayout";

const features = [
  [BarChart3, "Coding analytics", "Track problems solved, streaks, contest ratings and GitHub contributions across your connected platforms."],
  [Trophy, "Profile & leaderboard", "Build a coding profile, compare verified performance and celebrate progress through achievements."],
  [BookOpen, "Smart Revision", "Organize your question library, identify weak topics and schedule spaced revision."],
  [Layers, "Smart Sheets", "Practice curated problem collections and track progress across overlapping sheets."],
  [Route, "Learning roadmaps", "Generate structured DSA, competitive programming, development and custom learning paths."],
  [Bot, "SyncMate", "Get AI-powered explanations, coding hints and learning guidance with optional personalized context."],
];

export default function Welcome() {
  return <div className="min-h-screen bg-background text-foreground">
    <PublicHeader/>
    <main className="mx-auto max-w-6xl space-y-9 px-5 py-8 sm:px-8 sm:py-12">
      <section className="grid gap-7 rounded-3xl border border-border bg-card p-6 sm:p-10 lg:grid-cols-[1.3fr_1fr] lg:items-center">
        <div>
          <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">Your coding journey.<br/><span className="text-primary">One place.</span></h1>
          <p className="mt-4 max-w-xl text-base leading-7 sm:text-lg">CodeSync is a student coding performance and learning platform. Connect your coding accounts, practice consistently, revise smarter and see your progress over time.</p>
          <div className="mt-6 flex flex-wrap items-center gap-3"><a href="/login" className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground">Open CodeSync <ArrowRight size={18}/></a><a href="/privacy-policy" className="rounded-xl border border-border px-5 py-3 font-semibold hover:bg-primary/10">Privacy Policy</a></div>
        </div>
        <div className="rounded-2xl border border-border bg-background p-5">
          <div className="flex items-center gap-3"><div className="rounded-xl bg-primary/10 p-3 text-primary"><Code2 size={24}/></div><h2 className="text-lg font-bold">Connected platforms</h2></div>
          <ul className="mt-4 grid grid-cols-2 gap-2 text-sm font-semibold">{["LeetCode","Codeforces","GeeksforGeeks","GitHub"].map(name=><li key={name} className="rounded-xl border border-border bg-card px-3 py-3 break-words">{name}</li>)}</ul>
          <p className="mt-4 text-sm leading-6">Connect only the accounts you choose. CodeSync synchronizes supported data to build your analytics.</p>
        </div>
      </section>
      <section aria-labelledby="features"><h2 id="features" className="mb-4 text-2xl font-bold">Learn, practice and track progress</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{features.map(([Icon,title,description])=><article key={title} className="rounded-2xl border border-border bg-card p-5"><Icon size={23} className="mb-3 text-primary"/><h3 className="font-bold">{title}</h3><p className="mt-2 text-sm leading-6">{description}</p></article>)}</div></section>
      <section aria-labelledby="google" className="rounded-3xl border border-border bg-card p-6 sm:p-8">
        <h2 id="google" className="text-2xl font-bold">How Google access works</h2>
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div className="flex gap-3"><ShieldCheck size={23} className="mt-1 shrink-0 text-primary"/><div><h3 className="font-bold">Google sign-in</h3><p className="mt-1 text-sm leading-6">We use basic Google identity details to sign you in and identify your CodeSync account. We do not request Gmail or Drive access for sign-in.</p></div></div>
          <div className="flex gap-3"><CalendarDays size={23} className="mt-1 shrink-0 text-primary"/><div><h3 className="font-bold">Optional Google Calendar</h3><p className="mt-1 text-sm leading-6">If you connect Calendar separately, CodeSync manages revision events in a dedicated app-created calendar. You can disconnect at any time.</p></div></div>
        </div>
        <p className="mt-5 text-sm leading-6">AI learning tools use Gemini. For information about data sharing, storage, AI processing and deletion requests, read our <a href="/privacy-policy" className="font-bold underline decoration-primary underline-offset-4">Privacy Policy</a>.</p>
      </section>
    </main>
    <PublicFooter/>
  </div>;
}
