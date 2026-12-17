import {
  Activity, Bell, ChartNoAxesCombined, CloudCheck, FileChartColumn, History,
  KeyRound, LayoutDashboard, Plug, ScanLine, Server, Settings, ShieldAlert, Sparkles, UserRound,
  type LucideIcon,
} from "lucide-react";

interface Destination {
  href: string;
  label: string;
  icon: LucideIcon;
  keywords: string;
  endpoint?: string;
}

export const navigation: { label: string; items: Destination[] }[] = [
  {
    label: "Workspace",
    items: [
      { href: "/overview", icon: LayoutDashboard, label: "Overview", keywords: "home dashboard risk score", endpoint: "/api/overview" },
      { href: "/alerts", icon: Bell, label: "Alerts", keywords: "notifications incidents", endpoint: "/api/alerts" },
      { href: "/threats", icon: ShieldAlert, label: "Threats", keywords: "detection events activity", endpoint: "/api/threats" },
      { href: "/analytics", icon: ChartNoAxesCombined, label: "Analytics", keywords: "risk trends charts", endpoint: "/api/analytics" },
    ],
  },
  {
    label: "Security",
    items: [
      { href: "/devsecops", icon: ScanLine, label: "Security audits", keywords: "devsecops ai code scan pipeline ci cd ci/cd" },
      { href: "/cspm", icon: CloudCheck, label: "Cloud security", keywords: "posture cspm findings aws" },
      { href: "/resources", icon: Server, label: "Cloud resources", keywords: "assets inventory" },
      { href: "/monitoring", icon: Activity, label: "System health", keywords: "monitoring performance cpu memory" },
    ],
  },
  {
    label: "Insights",
    items: [
      { href: "/assistant", icon: Sparkles, label: "AI assistant", keywords: "ask chat copilot" },
      { href: "/reports", icon: FileChartColumn, label: "Reports", keywords: "downloads archive", endpoint: "/api/reports" },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/audit-logs", icon: History, label: "Audit log", keywords: "account history activity logs", endpoint: "/api/audit-logs" },
      { href: "/settings", icon: Settings, label: "Settings", keywords: "profile email change display name alert notifications preferences detection", endpoint: "/api/settings" },
    ],
  },
];

export const settingsSections = [
  { id: "general", href: "/settings", icon: UserRound, label: "General", keywords: "profile alerts notifications email detection" },
  { id: "ai", href: "/settings?section=ai", icon: Sparkles, label: "AI assistant", keywords: "provider keys model preferences" },
  { id: "integrations", href: "/settings?section=integrations", icon: Plug, label: "Integrations", keywords: "cloud connections connectors sync slack github aws azure google" },
  { id: "api", href: "/settings?section=api", icon: KeyRound, label: "API & webhooks", keywords: "developer tokens keys github automation" },
];

export const destinations = [
  ...navigation.flatMap(group => group.items.map(item => ({ ...item, group: group.label }))),
  ...settingsSections.slice(1).map(item => ({ ...item, group: "Settings" })),
];

export function searchDestinations(query: string) {
  const terms = query.trim().toLowerCase().split(/\s+/);
  return destinations.filter(({ label, group, keywords }) => {
    const searchText = [label, group, keywords].join(" ").toLowerCase();
    return terms.every(term => searchText.includes(term));
  });
}

export function initials(name: string) {
  const words = name.trim().split(/\s+/);
  return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : words[0].slice(0, 2)).toUpperCase();
}
