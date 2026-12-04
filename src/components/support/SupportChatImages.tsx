import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import HugeIcon from "@/components/HugeIcon";
import { useLanguage } from "@/contexts/LanguageContext";
import { getSupportAttachment } from "@/lib/supportChat";

export type ImageSelection = { source: string | Blob; opener: HTMLButtonElement };
type ThumbnailProps = ({
  source: string | Blob;
  messageId?: never;
} | {
  source?: never;
  messageId: number;
}) & {
  index: number;
  onOpen?: (image: ImageSelection) => void;
  delivery?: "uploading" | "failed";
};

export function SupportThumbnail({ source, messageId, index, onOpen, delivery }: ThumbnailProps) {
  const { t } = useLanguage();
  const frame = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<{ blob: Blob; url: string }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const request = new AbortController();
    let objectUrl: string | undefined;
    let observer: IntersectionObserver | undefined;

    async function load() {
      try {
        const blob = source instanceof Blob ? source : await getSupportAttachment(messageId, index, request.signal);
        if (request.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setPreview({ blob, url: objectUrl });
      } catch {
        if (!request.signal.aborted) setFailed(true);
      }
    }

    if (typeof source !== "string") {
      if (source instanceof Blob || !frame.current || !("IntersectionObserver" in window)) {
        void load();
      } else {
        observer = new IntersectionObserver(([entry]) => {
          if (!entry.isIntersecting) return;
          observer.disconnect();
          void load();
        });
        observer.observe(frame.current);
      }
    }
    return () => {
      observer?.disconnect();
      request.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [source, messageId, index]);

  const src = typeof source === "string" ? source : preview?.url;
  return (
    <div className="at-support-thumbnail" ref={frame} data-delivery={delivery}>
      {failed || !src ? (
        <div className="at-support-image-placeholder" role={failed ? "status" : undefined}>
          <HugeIcon name="image-01" className="at-support-icon" />
          {t(failed ? "supportChat.imageLoadError" : "supportChat.imageLoading")}
        </div>
      ) : onOpen ? (
        <button
          type="button"
          className="at-support-image-button"
          aria-label={`${t("supportChat.openImage")} ${index + 1}`}
          aria-haspopup="dialog"
          onClick={(event) => onOpen({
            source: typeof source === "string" ? source : preview.blob,
            opener: event.currentTarget,
          })}
        >
          <img src={src} alt="" decoding="async" onError={() => setFailed(true)} />
        </button>
      ) : (
        <img src={src} alt="" decoding="async" onError={() => setFailed(true)} />
      )}
      {delivery === "uploading" && (
        <span className="at-support-image-progress" aria-hidden="true">
          <span className="at-support-spinner" />
          <HugeIcon name="clock-01" className="at-support-progress-static" />
        </span>
      )}
      {delivery === "failed" && (
        <span className="at-support-image-warning mk-error" aria-hidden="true">
          <HugeIcon name="alert-circle" className="at-support-warning-icon" />
        </span>
      )}
    </div>
  );
}

export function SupportImageViewer({ image, close, restoreFocus }: {
  image: ImageSelection | null;
  close: () => void;
  restoreFocus: () => void;
}) {
  const { t } = useLanguage();
  const opener = useRef<HTMLButtonElement>(null);
  const [preview, setPreview] = useState<{ source: Blob; url: string }>();
  useEffect(() => {
    if (!image) return;
    opener.current = image.opener;
    if (typeof image.source === "string") return;
    const objectUrl = URL.createObjectURL(image.source);
    setPreview({ source: image.source, url: objectUrl });
    return () => URL.revokeObjectURL(objectUrl);
  }, [image]);
  const url = typeof image?.source === "string" ? image.source : preview?.source === image?.source ? preview?.url : undefined;
  return (
    <Dialog.Root open={Boolean(image)} onOpenChange={close}>
      <Dialog.Portal>
        <Dialog.Overlay className="at-support-image-overlay" />
        <Dialog.Content
          className="marketing-site at-support-image-viewer"
          aria-describedby={undefined}
          aria-label={t("supportChat.image")}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (opener.current?.isConnected) opener.current.focus({ preventScroll: true });
            else restoreFocus();
          }}
          onClick={(event) => { if (event.target === event.currentTarget) close(); }}
        >
          <Dialog.Title className="mk-sr-only">{t("supportChat.image")}</Dialog.Title>
          <Dialog.Close className="mk-theme-toggle at-support-image-close" aria-label={t("supportChat.closeImage")}>
            <HugeIcon name="cancel-01" className="at-support-icon" />
          </Dialog.Close>
          {image && url && <img src={url} alt={t("supportChat.image")} />}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
