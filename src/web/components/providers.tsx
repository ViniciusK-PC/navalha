"use client";

import { ThemeProvider } from "next-themes";
import { Toaster } from "@/web/components/ui/sonner";
import { TooltipProvider } from "@/web/components/ui/tooltip";
import { ApiRefresher } from "@/web/api/api-refresher";
import { OfflineNotice } from "@/web/components/common/offline-notice";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <TooltipProvider delayDuration={300}>
        {children}
        <Toaster position="top-center" richColors closeButton />
        <OfflineNotice />
        <ApiRefresher />
      </TooltipProvider>
    </ThemeProvider>
  );
}
