"use client";

import type { StatusResponse } from "@mongoguard/shared";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Tooltip } from "@/components/ui/tooltip";
import {
  Activity,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Database,
  Gauge,
  HardDrive,
  LayoutDashboard,
  ScrollText,
  Server,
  Shield,
} from "lucide-react";

type NavItem = "overview" | "metrics" | "logs" | "alerts";

interface SidebarProps {
  status: StatusResponse | null;
  activeAlerts: number;
  loading: boolean;
  collapsed: boolean;
  onToggle: () => void;
  activeNav: NavItem;
  onNavChange: (nav: NavItem) => void;
}

const navItems: { id: NavItem; label: string; icon: React.ReactNode }[] = [
  { id: "overview", label: "Overview", icon: <LayoutDashboard className="h-4 w-4" /> },
  { id: "metrics", label: "Metrics", icon: <Activity className="h-4 w-4" /> },
  { id: "logs", label: "Logs", icon: <ScrollText className="h-4 w-4" /> },
  { id: "alerts", label: "Alerts", icon: <AlertTriangle className="h-4 w-4" /> },
];

const connectionColor = (state: string) => {
  if (state === "connected") return "bg-emerald-500";
  if (state === "degraded") return "bg-yellow-500";
  return "bg-red-500";
};

export function Sidebar({
  status,
  activeAlerts,
  collapsed,
  onToggle,
  activeNav,
  onNavChange,
}: SidebarProps) {
  return (
    <aside
      className={cn(
        "relative flex flex-col border-r border-border/50 bg-card/30 transition-all duration-300",
        collapsed ? "w-16" : "w-64",
      )}
    >
      {/* Collapse toggle */}
      <button
        onClick={onToggle}
        className="absolute -right-3 top-4 z-40 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-background text-muted-foreground shadow-sm hover:text-foreground"
      >
        {collapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronLeft className="h-3 w-3" />}
      </button>

      {/* Logo */}
      <div className={cn("flex items-center gap-2 p-4", collapsed && "justify-center px-2")}>
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary/20 to-primary/5">
          <Shield className="h-5 w-5 text-primary" />
        </div>
        {!collapsed && (
          <div className="overflow-hidden">
            <p className="truncate text-sm font-semibold">MongoGuard</p>
            <p className="truncate text-[10px] text-muted-foreground">AI Dashboard</p>
          </div>
        )}
      </div>

      <Separator />

      {/* Connection Status */}
      <div className={cn("p-3", collapsed && "px-2")}>
        <div className={cn("flex items-center gap-2", collapsed && "justify-center")}>
          <div className={cn("h-2 w-2 rounded-full", connectionColor(status?.connection.state ?? "disconnected"))} />
          {!collapsed && (
            <span className="text-xs text-muted-foreground">
              {status?.connection.state ?? "loading..."}
            </span>
          )}
        </div>
        {!collapsed && status?.mode && (
          <Badge variant="secondary" className="mt-2 text-[10px]">
            {status.mode} mode
          </Badge>
        )}
      </div>

      <Separator />

      {/* Navigation */}
      <nav className={cn("flex flex-col gap-1 p-2", collapsed && "items-center")}>
        {navItems.map((item) => {
          const isActive = activeNav === item.id;
          const button = (
            <button
              key={item.id}
              onClick={() => onNavChange(item.id)}
              className={cn(
                "flex items-center gap-3 rounded-lg text-sm font-medium transition-all",
                collapsed ? "h-10 w-10 justify-center p-0" : "px-3 py-2.5",
                isActive
                  ? "bg-primary/10 text-primary shadow-sm"
                  : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
              )}
            >
              {item.icon}
              {!collapsed && <span>{item.label}</span>}
              {!collapsed && item.id === "alerts" && activeAlerts > 0 && (
                <Badge variant="destructive" className="ml-auto h-5 min-w-5 px-1 text-[10px]">
                  {activeAlerts}
                </Badge>
              )}
            </button>
          );

          return collapsed ? (
            <Tooltip key={item.id} content={item.label} side="right">
              {button}
            </Tooltip>
          ) : (
            button
          );
        })}
      </nav>

      <Separator />

      {/* Databases */}
      {!collapsed && (
        <div className="flex-1 overflow-hidden p-3">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
            Databases
          </p>
          <ScrollArea className="max-h-[240px]">
            {status?.databases.length ? (
              <div className="space-y-1.5 pr-2 pb-2">
                {status.databases.map((db) => (
                  <div
                    key={db.name}
                    className="group flex items-center gap-2.5 rounded-lg p-2 transition-colors hover:bg-muted/50"
                  >
                    <Database className="h-3.5 w-3.5 shrink-0 text-muted-foreground group-hover:text-primary" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium">{db.name}</p>
                      <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                        <span className="flex items-center gap-0.5">
                          <HardDrive className="h-2.5 w-2.5" />
                          {db.storageSizeMb.toFixed(1)}MB
                        </span>
                        <span className="flex items-center gap-0.5">
                          <Server className="h-2.5 w-2.5" />
                          {db.collections}
                        </span>
                        <span className="flex items-center gap-0.5">
                          <Gauge className="h-2.5 w-2.5" />
                          {db.documents.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No databases detected</p>
            )}
          </ScrollArea>
        </div>
      )}

      {collapsed && (
        <div className="flex flex-col items-center gap-2 p-2">
          {status?.databases.slice(0, 3).map((db) => (
            <Tooltip key={db.name} content={`${db.name} (${db.storageSizeMb.toFixed(1)}MB)`} side="right">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted/50">
                <Database className="h-3.5 w-3.5 text-muted-foreground" />
              </div>
            </Tooltip>
          ))}
        </div>
      )}
    </aside>
  );
}

export type { NavItem };
