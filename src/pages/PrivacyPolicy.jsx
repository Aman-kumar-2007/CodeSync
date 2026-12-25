import { ShieldCheck } from "lucide-react";
import LegalLayout, { Contact, Section, externalClass } from "./LegalLayout";

const sections = [
  ["about", "About CodeSync"], ["google-signin", "Google sign-in"], ["calendar", "Google Calendar"],
  ["google-use", "Google data use"], ["information", "Other information"], ["platforms", "Coding platforms"],
  ["ai", "AI and SyncMate"], ["visibility", "Profile visibility"], ["storage", "Storage and security"],
  ["retention", "Retention and deletion"], ["choices", "Your choices"], ["contact", "Eligibility and contact"],
];

export default function PrivacyPolicy() {
  return <LegalLayout active="privacy" title="Privacy Policy" icon={ShieldCheck} sections={sections}
    intro="This policy explains what CodeSync collects, why we use it, how Google account information and Calendar permissions are handled, and how you can control or request deletion of your information.">
    <Section id="about" title="1. About CodeSync">
      <p>CodeSync is an independent coding performance and learning platform operated by the CodeSync team. It helps students track coding activity, compare progress, maintain a revision library, practice problems and create learning roadmaps. This policy covers the website, backend and CodeSync integrations.</p>
      <p>We use information to operate your account and requested features, keep the service secure, calculate progress and rankings, and respond to support requests.</p>
    </Section>
    <Section id="google-signin" title="2. Google sign-in">
      <p>Google sign-in uses Supabase Auth and standard OpenID Connect identity permissions: <code>openid</code>, <code>userinfo.email</code> and <code>userinfo.profile</code>. CodeSync receives identity information such as the Google account identifier, email address and verification status, name and profile picture URL when available. The identity provider can also supply standard profile metadata.</p>
      <p>We use this information to authenticate you, create or identify your CodeSync account, prefill your name, support account recovery and check whether the account is authorized for student or staff access. Supabase stores authentication identity and session information; CodeSync stores the associated account and profile in its database.</p>
      <p>Signing in with Google does not give CodeSync your Google password, access to Gmail or Drive files, or access to your personal calendar. Calendar authorization is separate and optional. Google identity details such as your email are not used as inputs to our AI features.</p>
    </Section>
    <Section id="calendar" title="3. Optional Google Calendar integration">
      <p>When you connect Calendar in Smart Revision settings, CodeSync requests <code className="break-all">https://www.googleapis.com/auth/calendar.app.created</code>. It uses offline authorization to create or reconnect to a dedicated CodeSync Smart Revision calendar and manage the revision events it creates there, not to read or modify your unrelated personal calendars.</p>
      <p>We send Google the event date, time zone, duration, reminder, revision-question titles and problem URLs to create, update or delete upcoming study events. The backend stores the dedicated calendar ID, event IDs, dates, change hashes and an encrypted refresh token; access tokens are obtained when needed for synchronization. The OAuth state is temporary. This supports automatic synchronization without repeated sign-in.</p>
      <p>Disconnect in Smart Revision settings to remove the stored refresh token and stop automatic sync; CodeSync also attempts to revoke the grant with Google. Existing events, the dedicated calendar ID and event mappings may remain so the connection can be restored. To remove the calendar and its events, use Google Calendar itself. You can additionally revoke access at <a className={externalClass} href="https://myaccount.google.com/connections">Google Account connections</a>. The manual daily reminder opens Google's event editor and does not need Calendar OAuth.</p>
    </Section>
    <Section id="google-use" title="4. Google user data: use and disclosure">
      <p>CodeSync uses Google API information for the authentication and Calendar features described above. Supabase and CodeSync's hosting infrastructure process it to operate those features. We do not sell Google user data, use it for targeted advertising or use Google API data to train AI models. Our AI request code does not select Google OAuth credentials, sign-in information or Calendar event data for Gemini.</p>
      <p>CodeSync's policy is to use and transfer Google API information in accordance with the <a className={externalClass} href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>, including its Limited Use requirements, and the <a className={externalClass} href="https://developers.google.com/workspace/workspace-api-user-data-developer-policy">Google Workspace user data policy</a>. Calendar data is used only for the user-facing Calendar integration. Access or disclosure for necessary security investigation or legal obligations is limited to what is required. We do not authorize routine human review of Calendar data.</p>
      <p>Google sign-in information used in your CodeSync profile may be visible as described in the profile section below. Google controls its own processing under its <a className={externalClass} href="https://policies.google.com/privacy">Privacy Policy</a>.</p>
    </Section>
    <Section id="information" title="5. Other information we process">
      <ul className="list-disc space-y-2 pl-5">
        <li><strong>Account and profile:</strong> CodeSync username, email, name, profile photo, institution, program, branch, current academic year, graduation year, optional bio, social links and preferences you provide.</li>
        <li><strong>Learning activity:</strong> saved questions, attempts, notes, revision schedules, bookmarks, custom sheets, roadmaps, completion activity, achievements, contest activity and notification preferences.</li>
        <li><strong>Support and security:</strong> feedback, reports, access and synchronization records, quota counters, technical logs, and administrative security or audit records necessary to maintain the service.</li>
        <li><strong>Browser storage:</strong> session information, cached content, theme preferences and certain local notes. Roadmap personal notes are stored in the browser and are not synchronized to your account.</li>
      </ul>
    </Section>
    <Section id="platforms" title="6. Connected coding platforms">
      <p>Connections to LeetCode, Codeforces, GeeksforGeeks and GitHub are optional. CodeSync uses verified handles and supported platform data to fetch coding statistics, submission or activity history, contest ratings, contributions and public repository information, and to calculate streaks, rankings and progress.</p>
      <p>GitHub OAuth requests no additional scope in the CodeSync authorization URL and uses the provider response to verify account ownership. CodeSync's contribution synchronization uses public activity information. LeetCode, Codeforces and GeeksforGeeks verification may use a code that you add to your public profile. The optional LeetCode browser extension can import supported problem and submission information when you enable it.</p>
      <p>We store synchronized platform records to provide historical analytics. You can disconnect a platform from your account and revoke provider authorization where applicable. Disconnecting stops future synchronization of that connection; it does not necessarily erase existing historical records. Each platform has its own privacy policy and terms.</p>
    </Section>
    <Section id="ai" title="7. AI roadmaps and SyncMate">
      <p>CodeSync uses the Google Gemini API to generate learning roadmaps, lessons and SyncMate answers. When you generate a roadmap, we send learning inputs such as its title, topics, track, level, targets and relevant summaries of coding or revision evidence. Detailed lesson requests include the selected learning topic and related curriculum context. SyncMate sends your message and a bounded portion of relevant chat history; if you select personalization, it also includes learning summaries and your current page label.</p>
      <p>The application does not deliberately include account identifiers, email addresses, OAuth tokens, full raw submissions or private revision notes in AI context. However, free-text prompts, roadmap titles and topic labels can contain anything you enter. Do not include personal information, passwords, API keys, proprietary code or other confidential material.</p>
      <p>Generated roadmaps, lessons and progress and SyncMate conversations are saved in CodeSync. A chat can be deleted from the conversation list; deleting it does not reset usage quotas or remove provider-side copies already processed.</p>
      <p><strong>Gemini data use:</strong> CodeSync may use Gemini's unpaid tier. Under <a className={externalClass} href="https://ai.google.dev/gemini-api/terms">Gemini API Additional Terms</a>, Google may use unpaid-tier inputs and outputs to improve its products and machine learning systems, and human reviewers may process them. Provider-side processing and retention are subject to Google's terms; CodeSync cannot promise that deleting your account removes information previously submitted to Gemini. AI features may only be used by eligible adults where the service is permitted.</p>
    </Section>
    <Section id="visibility" title="8. Public profiles, leaderboards and admin access">
      <p>CodeSync's public-facing profile and ranking features can display your name, username, profile photo, academic details, bio, social links, featured achievements, platform handles, scores, statistics and activity. Other people may be able to see or copy this information. Your email, passwords, OAuth tokens, private notes and chat messages are not intended for public display.</p>
      <p>Authorized staff can access student profile and learning analytics, reports and aggregated AI usage for administration and support. Staff access is controlled by roles and MFA. Public and admin views are subject to existing access controls. If you want to limit profile exposure or remove data, edit available details and contact support about information you cannot remove yourself.</p>
    </Section>
    <Section id="storage" title="9. Storage, providers and security">
      <p>Supabase supplies authentication, database and related storage; Vercel hosts the website; Render hosts the backend; Google supplies sign-in, Calendar and AI services. These services may process information in their operating regions. Connected platforms receive requests needed to verify accounts and obtain supported information.</p>
      <p>CodeSync uses HTTPS, database row-level access policies, server-side authorization, restricted credentials, and mandatory staff MFA. Calendar refresh tokens are encrypted by the backend. We aim to restrict access to necessary information, but no service can guarantee absolute security. We do not sell personal information; we may disclose necessary information to operate the service, prevent abuse or comply with law.</p>
    </Section>
    <Section id="retention" title="10. Retention and deletion">
      <p>Account, profile, synchronized activity, learning progress and chats are generally kept while needed to provide the features and maintain your account. There is no automatic inactivity-based deletion schedule for all account data. Some operational records, including older AI usage counters, are periodically pruned by service logic; other records and backups may have different retention periods.</p>
      <p>To request account deletion or removal of Google-related data, email <Contact subject="CodeSync account or data deletion request"/> from your registered address, with your CodeSync username and the information you want removed. Do not send your password, access token or verification code. We may verify your identity before processing a request. We will review the request, remove data that can be deleted from our systems, and tell you about any necessary exceptions, legal or security retention, or provider-specific steps. There is no one-click full-account deletion control or universal backup deletion deadline stated in this policy.</p>
      <p>You can delete individual roadmaps or SyncMate conversations in their respective pages and manage revision items and sheet notes through the relevant features. Some earned milestones and usage counters may remain. Clear browser storage to remove local notes or cached data from that device. To remove a Google Calendar event or revoke your Google grant, follow section 3. Third-party service records, copies made by others, and data already processed by external AI providers are outside CodeSync's direct deletion control.</p>
    </Section>
    <Section id="choices" title="11. Your choices and requests">
      <p>Sign in to edit your profile, disconnect supported integrations, manage preferences and remove individual learning content. AI use and Calendar connection are optional. You can stop using CodeSync and request access to, correction of, or deletion of your personal information by contacting us. You may have additional rights under applicable law.</p>
      <p>Revoking Google sign-in permission may prevent future Google sign-in; it does not by itself delete your CodeSync account. Contact us if you need help recovering your account or changing access.</p>
    </Section>
    <Section id="contact" title="12. Eligibility, updates and contact">
      <p>CodeSync is designed for students who can lawfully use the service. AI features are intended for users aged 18 or older and must be used only where permitted by the provider. If you believe information about a minor was collected inappropriately, contact us. We will update this policy as features and data practices change and show the revision date above.</p>
      <p>Privacy, Google data and account requests: <Contact/>. For service rules, see the <a className={externalClass} href="/terms">Terms of Service</a>.</p>
    </Section>
  </LegalLayout>;
}
