import type { ReactNode } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { track } from "@/lib/analytics";

export const APP_STORE_URL = "https://apps.apple.com/app/id6738693321";

const AppStoreLink = ({ children, source, className = "" }: {
  children: ReactNode;
  source: string;
  className?: string;
}) => {
  const { currentLanguage } = useLanguage();

  return (
    <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer"
      data-download-source={source} className={className}
      onClick={(event) => {
        track("app_store_click", { source, language: currentLanguage.code });
        if (/(?:iPhone|iPad|iPod).*MicroMessenger/.test(navigator.userAgent)) {
          event.preventDefault();
          window.location.assign(`/invite?lang=${currentLanguage.code}`);
        }
      }}>
      {children}
    </a>
  );
};

export default AppStoreLink;
