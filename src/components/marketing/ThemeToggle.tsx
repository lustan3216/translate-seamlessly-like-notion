import { useEffect, useState, type ReactNode } from "react";
import { ThemeProvider, useTheme } from "next-themes";
import HugeIcon from "@/components/HugeIcon";
import { useLanguage } from "@/contexts/LanguageContext";
import { getCurrentMainCopy } from "@/data/current-copy";
import { track } from "@/lib/analytics";

let crispTrackingRegistered = false;

export function MarketingThemeProvider({ children, forcedTheme }: { children: ReactNode; forcedTheme?: "light" | "dark" }) {
  useEffect(() => {
    if (crispTrackingRegistered || !window.$crisp) return;
    window.$crisp.push(["on", "chat:opened", () => track("support_chat_open")]);
    crispTrackingRegistered = true;
  }, []);

  return (
    <ThemeProvider
      attribute="data-theme"
      storageKey="anytranslator-website-theme"
      defaultTheme="system"
      forcedTheme={forcedTheme}
      enableSystem
      disableTransitionOnChange
      themes={["light", "dark"]}
    >
      {children}
    </ThemeProvider>
  );
}

export default function ThemeToggle({ labelled = false }: { labelled?: boolean }) {
  const { currentLanguage } = useLanguage();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const copy = getCurrentMainCopy(currentLanguage.code).extras.theme;
  const dark = mounted && resolvedTheme === "dark";
  const action = dark ? copy.lightAction : copy.darkAction;
  return (
    <button
      type="button"
      className="mk-theme-toggle"
      data-testid={labelled ? "theme-toggle-footer" : "theme-toggle"}
      aria-label={labelled ? undefined : copy.darkMode}
      aria-pressed={!labelled && mounted ? dark : undefined}
      title={action}
      onClick={() => {
        const theme = resolvedTheme === "dark" ? "light" : "dark";
        setTheme(theme);
        track("theme_change", { theme });
      }}
    >
      <HugeIcon name="moon" className={labelled ? undefined : "mk-theme-icon"} />
      {labelled && <span>{action}</span>}
    </button>
  );
}
