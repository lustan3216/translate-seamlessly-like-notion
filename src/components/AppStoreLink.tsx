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
      data-download-source={source} onClick={() => track("app_store_click", { source, language: currentLanguage.code })} className={className}>
      {children}
    </a>
  );
};

export default AppStoreLink;
