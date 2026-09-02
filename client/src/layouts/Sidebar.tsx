import { NavLink } from "react-router-dom";
import { navItems } from "@/utils/navConfig";
import { ShieldCheck } from "lucide-react";

export function Sidebar() {
  return (
    <aside className="hidden md:flex md:flex-col w-64 shrink-0 border-r border-border bg-card h-screen sticky top-0">
      <div className="flex items-center gap-2 px-5 h-16 border-b border-border">
        <div className="h-8 w-8 rounded-md bg-primary flex items-center justify-center">
          <ShieldCheck className="h-4.5 w-4.5 text-primary-foreground" size={18} />
        </div>
        <div className="leading-tight">
          <p className="text-sm font-semibold">AI Finance</p>
          <p className="text-[11px] text-muted-foreground -mt-0.5">Controller</p>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-0.5">
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${
                isActive
                  ? "bg-primary text-primary-foreground font-medium"
                  : "text-foreground/80 hover:bg-muted"
              }`
            }
          >
            <item.icon size={16} />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="p-3 border-t border-border text-[11px] text-muted-foreground">
        v0.1.0 · Prototype
      </div>
    </aside>
  );
}
