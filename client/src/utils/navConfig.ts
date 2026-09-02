import {
  LayoutDashboard,
  ArrowLeftRight,
  Landmark,
  GitCompare,
  RotateCcw,
  ShieldAlert,
  Send,
  Building2,
  FileText,
  Wallet,
  AlertTriangle,
  Sparkles,
  CheckSquare,
  Bot,
  FlaskConical,
  BarChart3,
  ClipboardList,
  Settings as SettingsIcon,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
}

export const navItems: NavItem[] = [
  { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
  { label: "Transactions", path: "/transactions", icon: ArrowLeftRight },
  { label: "Settlements", path: "/settlements", icon: Landmark },
  { label: "Reconciliation", path: "/reconciliation", icon: GitCompare },
  { label: "Refunds", path: "/refunds", icon: RotateCcw },
  { label: "Disputes", path: "/disputes", icon: ShieldAlert },
  { label: "Payouts", path: "/payouts", icon: Send },
  { label: "Vendors", path: "/vendors", icon: Building2 },
  { label: "Invoices", path: "/invoices", icon: FileText },
  { label: "Cash Flow", path: "/cash-flow", icon: Wallet },
  { label: "Risk Center", path: "/risk", icon: AlertTriangle },
  { label: "AI Decisions", path: "/decisions", icon: Sparkles },
  { label: "Approvals", path: "/approvals", icon: CheckSquare },
  { label: "AI Controller", path: "/ai-controller", icon: Bot },
  { label: "Scenario Simulator", path: "/scenario", icon: FlaskConical },
  { label: "Reports", path: "/reports", icon: BarChart3 },
  { label: "Audit Log", path: "/audit", icon: ClipboardList },
  { label: "Settings", path: "/settings", icon: SettingsIcon },
];
