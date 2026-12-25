import { ArrowLeft, Mail } from "lucide-react";
import BrandLogo from "../components/BrandLogo";

export const supportEmail = "amanthecoder001@gmail.com";
export const updated = "December 25, 2026";
export const externalClass = "font-semibold text-foreground underline decoration-primary/70 underline-offset-4 break-words hover:text-primary";
export function Contact({ subject = "CodeSync privacy request" }) {
  return <a className={externalClass} href={`mailto:${supportEmail}?subject=${encodeURIComponent(subject)}`}>{supportEmail}</a>;
}
export function PublicHeader({ active }) {
  return <header className="border-b border-border bg-card">
    <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
      <a href="/welcome" className="flex items-center gap-2 text-xl font-bold"><BrandLogo className="h-9 w-9" alt="" /><span>Code<span className="text-primary">Sync</span></span></a>
      <nav aria-label="Public navigation" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-semibold sm:gap-6">
        <a aria-current={active === "privacy" ? "page" : undefined} className={active === "privacy" ? "text-primary underline underline-offset-4" : "text-foreground hover:underline"} href="/privacy-policy">Privacy Policy</a>
        <a aria-current={active === "terms" ? "page" : undefined} className={active === "terms" ? "text-primary underline underline-offset-4" : "text-foreground hover:underline"} href="/terms">Terms of Service</a>
        <a href="/login" className="rounded-xl bg-primary px-4 py-2 font-bold text-primary-foreground">Sign in</a>
      </nav>
    </div>
  </header>;
}
export function PublicFooter() {
  return <footer className="border-t border-border bg-card">
    <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-6 text-sm text-foreground sm:px-8">
      <span className="font-bold">CodeSync</span>
      <div className="flex flex-wrap gap-x-5 gap-y-2"><a className="hover:underline" href="/welcome">Home</a><a className="hover:underline" href="/privacy-policy">Privacy Policy</a><a className="hover:underline" href="/terms">Terms of Service</a></div>
      <a href={`mailto:${supportEmail}`} className="inline-flex items-center gap-2 hover:underline"><Mail size={15}/> Contact support</a>
    </div>
  </footer>;
}
export function Section({ id, title, children }) {
  return <section id={id} className="scroll-mt-6 border-b border-border pb-7 last:border-none last:pb-0">
    <h2 className="mb-3 text-xl font-bold text-foreground">{title}</h2>
    <div className="space-y-4 text-[15px] leading-7 text-foreground">{children}</div>
  </section>;
}
export default function LegalLayout({ active, title, icon: Icon, intro, sections, children }) {
  return <div className="min-h-screen bg-background text-foreground">
    <PublicHeader active={active}/>
    <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
      <a href="/welcome" className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-foreground hover:underline"><ArrowLeft size={16}/> Back to CodeSync</a>
      <header className="mb-7 rounded-3xl border border-border bg-card p-6 sm:p-9">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Icon size={24}/></div>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-2 text-sm font-semibold text-muted-foreground">Last updated: {updated}</p>
        <p className="mt-4 max-w-3xl text-[15px] leading-7">{intro}</p>
      </header>
      <div className="grid items-start gap-5 lg:grid-cols-[235px_minmax(0,1fr)]">
        <nav aria-label="On this page" className="rounded-2xl border border-border bg-card p-5 lg:sticky lg:top-5">
          <p className="mb-3 font-bold">On this page</p>
          <ul className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-1">{sections.map(([id, label]) => <li key={id}><a href={`#${id}`} className="block rounded-lg px-2 py-1.5 text-foreground hover:bg-primary/10 hover:underline">{label}</a></li>)}</ul>
        </nav>
        <article className="min-w-0 space-y-7 rounded-3xl border border-border bg-card p-5 sm:p-8">{children}</article>
      </div>
    </main>
    <PublicFooter/>
  </div>;
}
