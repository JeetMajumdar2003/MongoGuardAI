"use client";

import { useAuth } from "@/lib/auth";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Bell, LogOut, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";

interface HeaderProps {
  activeAlerts: number;
  onToggleChat: () => void;
  chatOpen: boolean;
}

export function Header({ activeAlerts, onToggleChat, chatOpen }: HeaderProps) {
  const { user, logout } = useAuth();

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border/50 bg-background/80 px-4 backdrop-blur-xl">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
            <Shield className="h-4 w-4 text-primary" />
          </div>
          <div>
            <h1 className="text-sm font-semibold leading-none">MongoGuard AI</h1>
            <p className="text-[10px] text-muted-foreground">MongoDB Observability</p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="sm"
          className="relative h-9 w-9 p-0"
          onClick={onToggleChat}
        >
          <Bell className="h-4 w-4" />
          {activeAlerts > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-destructive-foreground">
              {activeAlerts}
            </span>
          )}
        </Button>

        <ThemeToggle />

        <Badge
          variant={chatOpen ? "default" : "secondary"}
          className="cursor-pointer select-none"
          onClick={onToggleChat}
        >
          AI Chat
        </Badge>

        <div className="flex items-center gap-2 border-l border-border pl-2">
          <Avatar>
            <AvatarFallback>
              {user?.username?.charAt(0).toUpperCase() ?? "U"}
            </AvatarFallback>
          </Avatar>
          <span className="hidden text-sm font-medium md:block">{user?.username ?? "User"}</span>
          <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={logout}>
            <LogOut className="h-4 w-4 text-muted-foreground" />
          </Button>
        </div>
      </div>
    </header>
  );
}
