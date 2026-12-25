import { FileText } from "lucide-react";
import LegalLayout, { Contact, Section, externalClass } from "./LegalLayout";

const sections = [["agreement","Agreement and eligibility"],["service","What CodeSync provides"],["account","Account security"],["use","Acceptable use"],["integrations","Third-party integrations"],["ai","AI-assisted learning"],["content","User content and visibility"],["ranking","Rankings and analytics"],["availability","Availability and changes"],["termination","Account termination"],["liability","Disclaimers"],["contact","Contact and updates"]];

export default function TermsOfService() {
  return <LegalLayout active="terms" icon={FileText} title="Terms of Service" sections={sections}
    intro="These terms explain the rules for using CodeSync, connecting coding accounts, participating in rankings and using our learning tools.">
    <Section id="agreement" title="1. Agreement and eligibility">
      <p>By using CodeSync, you agree to these terms. Our <a className={externalClass} href="/privacy-policy">Privacy Policy</a> describes our data practices. Use the service only if you are legally permitted to do so and have any authorization required by applicable law. You must be at least 18 years old to use AI features, and may use them only in locations and circumstances permitted by the AI provider.</p>
    </Section>
    <Section id="service" title="2. What CodeSync provides">
      <p>CodeSync is an independent student coding performance and learning platform. It provides dashboards, connected coding activity, contest information, rankings, profiles, revision scheduling, Smart Sheets, learning roadmaps, achievements and AI coding assistance. Some features depend on availability, account setup, third-party access, quotas or administrator controls.</p>
      <p>CodeSync is not an official record of any college, employer or coding platform, and does not guarantee grades, placement, employment, awards or academic results.</p>
    </Section>
    <Section id="account" title="3. Account security and accuracy">
      <p>Provide accurate account and academic information, connect only accounts you own or have permission to use, and protect your credentials. Do not share session tokens, passwords, or verification codes. Notify support if you suspect unauthorized access. Staff access requires separate authorization, role controls and MFA.</p>
    </Section>
    <Section id="use" title="4. Acceptable use">
      <p>You must not misuse the service. In particular, do not:</p>
      <ul className="list-disc space-y-2 pl-5">
        <li>Impersonate others, claim another person's coding account, fabricate achievements or manipulate scores, rankings or verification.</li>
        <li>Bypass quotas, maintenance restrictions, authorization or MFA; access another person's data; overload or attack the platform.</li>
        <li>Submit illegal, harmful, abusive or infringing material, or information you do not have the right to share.</li>
        <li>Use automated access in ways that violate CodeSync or third-party restrictions, or misuse AI to cheat in assessments, interviews or contests.</li>
      </ul>
    </Section>
    <Section id="integrations" title="5. Third-party integrations">
      <p>Google sign-in, the optional Google Calendar connection, Gemini and connected coding platforms operate under their respective terms and privacy policies. Review the permissions before connecting. CodeSync is not affiliated with or endorsed by Google, GitHub, LeetCode, Codeforces or GeeksforGeeks.</p>
      <p>Problem links and learning resources may lead to third-party websites. Their marks, questions and content belong to their respective owners. We do not grant a license to copy or redistribute third-party material beyond rights you already have.</p>
      <p>Calendar sync is a convenience feature; verify deadlines and reminders independently. Disconnecting does not necessarily delete previously created events or records on those services.</p>
    </Section>
    <Section id="ai" title="6. AI-assisted learning">
      <p>SyncMate and AI roadmaps use Google Gemini. Inputs and relevant learning context are processed as described in the Privacy Policy; unpaid-tier inputs and outputs may be reviewed or used by Google for product improvement. Do not enter personal data, secrets, proprietary source code or confidential material. Follow the <a className={externalClass} href="https://policies.google.com/terms/generative-ai/use-policy">Google generative AI use policy</a>.</p>
      <p>AI can produce inaccurate, incomplete, insecure or similar-to-existing content. Verify explanations, test generated code and confirm source links before use. AI suggestions do not replace your judgment or academic integrity requirements. Generated content and AI access are subject to quotas and availability.</p>
    </Section>
    <Section id="content" title="7. User content and profile visibility">
      <p>You retain rights you have in the content you provide. You permit CodeSync to store, process and display it as needed to provide the features you use, subject to the Privacy Policy. You must have permission to submit or share it. Profile and leaderboard information can be visible to others; avoid publishing information you do not wish to share.</p>
    </Section>
    <Section id="ranking" title="8. Rankings, activity and data accuracy">
      <p>Scores, rankings, streaks, achievements and analytics are estimates or calculations based on available verified or self-reported data as appropriate. Third-party records can be delayed, missing, or inconsistent. Manual learning progress does not represent a verified platform submission. CodeSync may correct errors or restrict manipulated data to preserve integrity.</p>
    </Section>
    <Section id="availability" title="9. Availability and changes">
      <p>Features may be paused for maintenance, provider errors, quotas, security or operational reasons. CodeSync may modify or discontinue features as necessary. We aim to maintain reliable access but do not guarantee uninterrupted operation, permanent storage or continuous availability of third-party services.</p>
    </Section>
    <Section id="termination" title="10. Suspension and account termination">
      <p>CodeSync may restrict access where reasonably necessary to address misuse, protect users or comply with law. You may stop using the service at any time, disconnect integrations, or request account or data deletion by contacting support. Deletion and retention practices are described in the Privacy Policy; stopping use alone does not delete your account.</p>
    </Section>
    <Section id="liability" title="11. Disclaimers and rights">
      <p>To the extent permitted by applicable law, CodeSync is provided on an as-available basis, without guarantees that all information will be accurate or that the service will be suitable for every purpose. Check critical information with its authoritative source and keep your own copies of important materials.</p>
      <p>To the extent permitted by law, CodeSync and its operators are not responsible for indirect or consequential losses arising from use or unavailability of the service. Nothing in these terms restricts rights or remedies that cannot lawfully be limited.</p>
    </Section>
    <Section id="contact" title="12. Contact and updates">
      <p>We may revise these terms as CodeSync evolves. The updated date appears above; any rights required by applicable law remain unaffected. Questions, account requests, or reports of misuse can be sent to <Contact subject="CodeSync support"/>.</p>
    </Section>
  </LegalLayout>;
}
