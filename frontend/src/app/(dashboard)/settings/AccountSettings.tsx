import Link from "next/link";
import { ArrowUpRight, Bell, History, Mail, Monitor, RotateCcw, ShieldCheck } from "lucide-react";
import { initials } from "@/components/layout/navigation";

export interface UserProfile {
  id: number;
  name: string;
  email: string;
  role: string;
  active_sessions: number;
}

export interface AlertPolicies {
  emailCritical: boolean;
  slackWebhook: boolean;
  autoAlertIds: boolean;
  weeklyDigest: boolean;
  strictCspmDrift: boolean;
}

const preferences = [
  { key: "emailCritical", name: "Urgent emails", description: "Email me about critical and high priority findings." },
  { key: "slackWebhook", name: "Slack alerts", description: "Send threat and audit updates to the team channel." },
  { key: "weeklyDigest", name: "Weekly summary", description: "Send a report on changes in risk every Monday." },
  { key: "autoAlertIds", name: "Automatic alerts", description: "Create an alert when detection confidence exceeds 85%." },
  { key: "strictCspmDrift", name: "Cloud configuration changes", description: "Flag AWS settings that fall outside your policies." },
] as const;

const defaults: AlertPolicies = {
  emailCritical: true,
  slackWebhook: true,
  autoAlertIds: true,
  weeklyDigest: false,
  strictCspmDrift: true,
};

function ProfileCover() {
  return (
    <svg className="h-24 w-full bg-primary/10 text-primary" viewBox="0 0 480 96" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <pattern id="account-grid" width="72" height="42" patternUnits="userSpaceOnUse">
          <path d="M0 0 72 42M0 42 72 0" fill="none" stroke="currentColor" strokeOpacity=".14" />
          <circle cx="36" cy="21" r="1.6" fill="currentColor" opacity=".3" />
        </pattern>
      </defs>
      <path fill="url(#account-grid)" d="M0 0h480v96H0z" />
      <path d="M144 0 288 84l72-42 108 63M36 105l144-84 72 42L360 0M324 105l144-84" fill="none" stroke="currentColor" strokeWidth="1.5" opacity=".4" />
      {[ [180,21], [252,63], [288,84], [468,21] ].map(([x,y]) => (
        <circle key={x} cx={x} cy={y} r="4" stroke="currentColor" strokeWidth="2" fill="var(--color-card)" />
      ))}
      {[20, 10, 0].map(offset => (
        <g key={offset} transform={`translate(360 ${34 + offset})`}>
          <path d="M-44 0v5l44 26 44-26V0" fill="currentColor" opacity=".45" />
          <path d="M-44 0 0-26 44 0 0 26Z" fill={offset ? "var(--color-card)" : "currentColor"} stroke="currentColor" strokeLinejoin="round" />
        </g>
      ))}
      <path d="m347 34 9 5 18-11" fill="none" stroke="var(--color-card)" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" />
    </svg>
  );
}

export function AccountSettings({
  user, name, setName, saveProfile, savingProfile, savedPolicies, policies, setPolicies, savingPolicies, savePolicies,
}: {
  user: UserProfile;
  name: string;
  setName: (name: string) => void;
  saveProfile: (event: React.FormEvent) => void;
  savingProfile: boolean;
  savedPolicies: AlertPolicies;
  policies: AlertPolicies;
  setPolicies: (policies: AlertPolicies) => void;
  savingPolicies: boolean;
  savePolicies: () => void;
}) {
  const changed = preferences.some(({ key }) => policies[key] !== savedPolicies[key]);
  const nameChanged = name.trim() !== user.name;
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <section className="ds-panel overflow-hidden">
        <ProfileCover />
        <div className="px-5 pb-6 sm:px-6">
          <div className="relative -mt-10 mb-4 grid size-20 place-items-center rounded-full border-4 border-card bg-primary text-2xl font-bold text-on-primary" aria-hidden="true">
            {initials(user.name)}
          </div>
          <h2 className="text-xl font-bold tracking-tight wrap-anywhere">{user.name}</h2>
          <p className="mt-1 flex items-start gap-2 text-sm wrap-anywhere text-muted-foreground">
            <Mail className="mt-1 size-4 shrink-0" aria-hidden="true" /> {user.email}
          </p>
          <form className="mt-6 border-y border-border py-5" onSubmit={saveProfile}>
            <label htmlFor="display-name" className="mb-2 block text-sm font-bold">Display name</label>
            <input
              id="display-name"
              required
              autoComplete="name"
              value={name}
              onChange={event => setName(event.target.value)}
              disabled={savingProfile}
              aria-invalid={!name.trim()}
              aria-describedby="name-hint"
              className="ds-input min-h-11 w-full"
            />
            <p id="name-hint" className={`mt-2 text-xs ${name.trim() ? "text-muted-foreground" : "text-critical-foreground"}`}>
              {name.trim() ? "This name appears throughout your workspace." : "Enter a display name."}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="submit" className="ds-button ds-button-primary" disabled={!nameChanged || !name.trim() || savingProfile}>
                {savingProfile ? "Saving…" : "Save name"}
              </button>
              {nameChanged && <button type="button" className="ds-button ds-button-quiet" disabled={savingProfile} onClick={() => setName(user.name)}>Cancel</button>}
            </div>
          </form>
          <dl className="space-y-4 py-5 text-sm">
            {[
              { icon: ShieldCheck, label: "Role", value: user.role },
              { icon: Monitor, label: "Active sessions", value: user.active_sessions },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex flex-wrap justify-between gap-2">
                <dt className="flex items-center gap-2 text-muted-foreground"><Icon className="size-4" aria-hidden="true" />{label}</dt>
                <dd className="font-semibold wrap-anywhere">{value}</dd>
              </div>
            ))}
          </dl>
          <Link className="inline-flex items-center gap-2 text-sm font-bold text-primary hover:underline" href="/audit-logs">
            <History className="size-4" aria-hidden="true" />View account activity<ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="ds-panel">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5 sm:px-6">
          <h2 className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
            <Bell className="size-5 text-primary" aria-hidden="true" />Alert preferences
          </h2>
          <button type="button" onClick={() => setPolicies(defaults)} disabled={savingPolicies}
            className="inline-flex items-center gap-1.5 rounded-md py-1.5 text-sm font-semibold text-muted-foreground hover:text-primary">
            <RotateCcw className="size-4" aria-hidden="true" />Use defaults
          </button>
        </header>
        <div className="px-5 sm:px-6">
          {["Notifications", "Detection"].map((group, index) => (
            <fieldset key={group} disabled={savingPolicies} className="mt-5 min-w-0">
              <legend className="text-xs font-bold uppercase tracking-[0.1em] text-muted-foreground">{group}</legend>
              <div className="divide-y divide-border">
                {(index ? preferences.slice(3) : preferences.slice(0, 3)).map(({ key, name, description }) => (
                  <button key={key} type="button" role="switch" aria-checked={policies[key]}
                    aria-labelledby={key} aria-describedby={key + "-hint"}
                    onClick={() => setPolicies({ ...policies, [key]: !policies[key] })}
                    className="group flex w-full items-center justify-between gap-4 py-4 text-left">
                    <span>
                      <span id={key} className="block text-sm font-bold transition-colors group-hover:text-primary">{name}</span>
                      <span id={key + "-hint"} className="mt-1 block text-[13px] leading-5 text-muted-foreground">{description}</span>
                    </span>
                    <span aria-hidden="true" className={`flex h-6 w-11 shrink-0 items-center rounded-full p-[3px] transition-colors ${policies[key] ? "bg-primary" : "bg-muted-foreground/70"}`}>
                      <span className={`size-[18px] rounded-full bg-card transition-transform ${policies[key] ? "translate-x-5" : ""}`} />
                    </span>
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        <footer className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-border p-5 sm:px-6">
          <span className="text-xs text-muted-foreground" role="status">{changed ? "Unsaved changes" : "Preferences reset on server restart."}</span>
          <div className="flex flex-wrap gap-2">
            {changed && <button type="button" className="ds-button ds-button-quiet" disabled={savingPolicies} onClick={() => setPolicies(savedPolicies)}>Cancel</button>}
            <button type="button" onClick={savePolicies} disabled={!changed || savingPolicies} className="ds-button ds-button-primary">
              {savingPolicies ? "Saving…" : "Save preferences"}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
