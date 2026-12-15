import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import copy from "@/translations/marketing/android-soon.json";
import { useMarketing } from "./MarketingShell";

function browserLocale(tag: string) {
  const language = tag.toLowerCase();
  const base = language.split("-")[0];
  if (base === "zh") return /^zh-(?:hant|tw|hk|mo)(?:-|$)/.test(language) ? "zh-tw" : "zh-cn";
  if (base === "pt") return "pt-br";
  return base === "nb" || base === "nn" ? "no" : base;
}

/** `openFromInvite`: /invite sends Android phones to /download#android, which opens the notice. */
export default function AndroidSoonButton({ openFromInvite = false }: { openFromInvite?: boolean }) {
  const { currentLanguage, languages, setLanguage, m } = useMarketing();
  const { hash, search } = useLocation();
  const [open, setOpen] = useState(false);
  const { title, body } = copy[currentLanguage.code as keyof typeof copy];
  useEffect(() => {
    if (!openFromInvite || hash !== "#android") return;
    setOpen(true);
    if (new URLSearchParams(search).has("lang")) return;
    // The invite link has no language, so use the phone's.
    const code = navigator.languages.map(browserLocale).find((locale) => locale in copy);
    const language = languages.find((item) => item.code === code);
    if (language && language.code !== "en") setLanguage(language);
    // Only the arrival decides; later language choices belong to the visitor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className="mk-button mk-button-secondary mk-button-android">
        <span>{m("download.android")}</span>
        <small>2027/1</small>
      </DialogTrigger>
      <DialogContent className="marketing-site mk-android-dialog">
        <img src="/app-preview/logo.png" alt="" width="64" height="64" />
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{body}</DialogDescription>
      </DialogContent>
    </Dialog>
  );
}
