import { useState } from "react";
import { Search, Bell, Calendar, UserCircle, LogOut } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Admin",
  FINANCE_MANAGER: "Finance Manager",
  FINANCE_ANALYST: "Finance Analyst",
  OPERATIONS: "Operations",
  AUDITOR: "Auditor",
  VIEWER: "Viewer",
};

export function Topbar() {
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="h-16 border-b border-border bg-card flex items-center justify-between px-5 gap-4 sticky top-0 z-10">
      <div className="flex items-center gap-2 flex-1 max-w-md">
        <div className="relative w-full">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" size={15} />
          <input
            type="text"
            placeholder="Search transactions, settlements, decisions..."
            className="w-full pl-8 pr-3 py-1.5 text-sm rounded-md border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button className="hidden sm:flex items-center gap-1.5 text-sm text-muted-foreground border border-border rounded-md px-2.5 py-1.5 hover:bg-muted">
          <Calendar size={14} />
          Last 7 days
        </button>

        <span className="hidden sm:inline-flex items-center rounded-full bg-amber-100 text-amber-800 text-[11px] font-medium px-2.5 py-1 border border-amber-200">
          TEST MODE
        </span>

        <button className="relative p-2 rounded-md hover:bg-muted text-muted-foreground">
          <Bell size={17} />
          <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-red-500" />
        </button>

        <div className="relative">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center gap-2 p-1.5 rounded-md hover:bg-muted"
          >
            <UserCircle size={22} className="text-muted-foreground" />
            {user && (
              <span className="hidden lg:flex flex-col items-start leading-tight">
                <span className="text-xs font-medium">{user.name}</span>
                <span className="text-[10px] text-muted-foreground">
                  {ROLE_LABELS[user.role] ?? user.role}
                </span>
              </span>
            )}
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-1 w-48 bg-card border border-border rounded-md shadow-md py-1 z-20">
              {user && (
                <div className="px-3 py-2 border-b border-border">
                  <p className="text-xs font-medium">{user.name}</p>
                  <p className="text-[11px] text-muted-foreground truncate">{user.email}</p>
                </div>
              )}
              <button
                onClick={() => {
                  setMenuOpen(false);
                  logout();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-left hover:bg-muted"
              >
                <LogOut size={13} />
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
