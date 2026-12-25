import CreatorCredit from "../components/CreatorCredit"
import { ArrowLeft } from "lucide-react";
import { legalBack } from "./legalNavigation";

export const supportEmail = "amanthecoder001@gmail.com";
export const updated = "December 25, 2026";
export const externalClass = "font-semibold text-foreground underline decoration-primary/70 underline-offset-4 break-words hover:text-primary";
export function Contact({ subject = "CodeSync privacy request" }) {
  return <a className={externalClass} href={`mailto:${supportEmail}?subject=${encodeURIComponent(subject)}`}>{supportEmail}</a>;
}

export function Section({ id, title, children }) {
  return <section id={id} className="scroll-mt-6 border-b border-border pb-7 last:border-none last:pb-0">
    <h2 className="mb-3 text-xl font-bold text-foreground">{title}</h2>
    <div className="space-y-4 text-[15px] leading-7 text-foreground">{children}</div>
  </section>;
}

export default function LegalLayout({ title, intro, children }) {
  const back = legalBack();
  return <main className="min-h-screen bg-background text-foreground">
    <div className="mx-auto max-w-4xl px-5 py-7 sm:px-8 sm:py-12">
      <a href={back.href} className="mb-5 inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-sm font-semibold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary">
        <ArrowLeft size={16} aria-hidden="true"/>{back.label}
      </a>
      <article className="min-w-0 rounded-2xl border border-border bg-card p-5 sm:p-9">
        <div className="mb-8 border-b border-border pb-6">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
          <p className="mt-2 text-sm font-semibold text-muted-foreground">Last updated: {updated}</p>
          <p className="mt-4 text-[15px] leading-7">{intro}</p>
        </div>
        <div className="space-y-7">{children}</div>
      </article>
      <footer className="mt-5 text-center">
        <CreatorCredit/>
      </footer>
    </div>
  </main>;
}
