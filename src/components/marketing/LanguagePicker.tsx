import HugeIcon from "@/components/HugeIcon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLanguage } from "@/contexts/LanguageContext";
import { useLocation } from "react-router-dom";
import { track } from "@/lib/analytics";
import { localesForPath } from "@/lib/site-config.mjs";

export default function LanguagePicker({ full = false, inFooter = false }: { full?: boolean; inFooter?: boolean }) {
  const { t, languages, currentLanguage, setLanguage } = useLanguage();
  const { pathname } = useLocation();
  const available = localesForPath(pathname);

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={
            full ? "mk-language-full" : "mk-language mk-language-trigger"
          }
          aria-label={`${t("landing.language")}: ${currentLanguage.nativeName}`}
          data-testid={
            inFooter ? "language-picker-footer" : full ? "language-picker-mobile" : "language-picker-header"
          }
        >
          <HugeIcon name="language-square" />
          {full && <span>{currentLanguage.nativeName}</span>}
          {full && <HugeIcon name="arrow-down-01-round" />}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={inFooter ? "start" : "end"}
        side={inFooter ? "top" : "bottom"}
        sideOffset={8}
        collisionPadding={16}
        className="mk-language-menu"
        aria-label={t("landing.language")}
        data-marketing-language-menu
      >
        {languages.filter((language) => available.some(({ code }) => code === language.code)).map((language) => (
          <DropdownMenuItem
            key={language.code}
            role="menuitemradio"
            aria-checked={currentLanguage.code === language.code}
            textValue={language.nativeName}
            className="mk-language-option"
            onSelect={() => {
              if (language.code !== currentLanguage.code) {
                track("select_language", { from_language: currentLanguage.code, to_language: language.code });
              }
              setLanguage(language);
            }}
          >
            <span lang={language.code}>{language.nativeName}</span>
            {currentLanguage.code === language.code && (
              <HugeIcon name="tick-02" className="mk-language-check" />
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
