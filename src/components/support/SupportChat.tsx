import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useLocation } from "react-router-dom";
import HugeIcon from "@/components/HugeIcon";
import { useLanguage } from "@/contexts/LanguageContext";
import { track } from "@/lib/analytics";
import { prepareSupportImage, SupportImageError } from "./prepareSupportImage";
import { demoDraftImages, type ChatDemo, type DraftImage } from "./supportChatDemo";
import { SupportImageViewer, SupportThumbnail, type ImageSelection } from "./SupportChatImages";
import { useSupportConversation, type SendAttempt } from "./useSupportConversation";
import "./SupportChat.css";

type OpenChat = (opener: HTMLElement) => void;
const SupportChatContext = createContext<OpenChat | null>(null);
export const useOpenSupportChat = () => useContext(SupportChatContext);

const maxImages = 10;
const maxImageBytes = 8 * 1024 * 1024;
const mobileQuery = "(width < 640px)";
const touchFocusQuery = `${mobileQuery}, (pointer: coarse)`;
function subscribeToMobile(onChange: () => void) {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export default function SupportChat({ children, enabled }: { children: ReactNode; enabled: boolean }) {
  return enabled ? <SupportChatHost>{children}</SupportChatHost> : children;
}

function SupportChatHost({ children }: { children: ReactNode }) {
  const { currentLanguage, t } = useLanguage();
  const location = useLocation();
  const [demo] = useState<ChatDemo>(() => {
    if (import.meta.env.DEV) {
      const mode = new URLSearchParams(location.search).get("supportChatDemo");
      if (mode === "1" || mode === "empty") return mode;
    }
    return null;
  });
  const [open, setOpen] = useState(Boolean(demo));
  const [draft, setDraft] = useState("");
  const [draftImages, setDraftImages] = useState<DraftImage[]>(() => import.meta.env.DEV && demo === "1" ? demoDraftImages() : []);
  const [imageError, setImageError] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [attempt, setAttempt] = useState<SendAttempt | null>(null);
  const [image, setImage] = useState<ImageSelection | null>(null);
  const [readThrough, setReadThrough] = useState(0);
  const launcher = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const imageKey = useRef(0);
  const preparingBatch = useRef(false);
  const editedAttempt = useRef<SendAttempt | null>(null);
  const atLatest = useRef(true);
  const mobile = useSyncExternalStore(subscribeToMobile, () => window.matchMedia(mobileQuery).matches, () => false);
  const { conversation, loading, readError, sendError, sending, retryAt, send } =
    useSupportConversation(open, demo, currentLanguage.code);
  const latestReply = conversation.rows.reduce((id, row) => row.dir === "out" ? row.id : id, 0);
  const timeFormatter = new Intl.DateTimeFormat(currentLanguage.code, { timeStyle: "short" });
  const canSend = !attempt && !preparing && !retryAt && (draft.trim().length > 0 || draftImages.length > 0);

  useEffect(() => setImage(null), [conversation.sessionVersion]);

  useEffect(() => {
    const field = input.current;
    if (!open || !field) return;
    function resizeInput() {
      field.style.height = "auto";
      field.style.height = `${field.scrollHeight}px`;
    }
    resizeInput();
    window.addEventListener("resize", resizeInput);
    return () => window.removeEventListener("resize", resizeInput);
  }, [open, draft]);

  // Same event the Crisp widget reported, so the analytics series continues.
  useEffect(() => { if (open) track("support_chat_open"); }, [open]);

  const openChat = useCallback((element: HTMLElement) => {
    opener.current = element;
    atLatest.current = true;
    setOpen(true);
  }, []);

  function jumpToLatest() {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
    atLatest.current = true;
    setReadThrough(latestReply);
  }

  useEffect(() => {
    if (!open || !atLatest.current) return;
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
    setReadThrough(latestReply);
  }, [open, conversation, latestReply, attempt, sendError]);

  useEffect(() => {
    const element = panel.current;
    const viewport = window.visualViewport;
    if (!open || !mobile || !element || !viewport) return;
    function resize() {
      element.style.setProperty("--at-support-height", `${viewport.height}px`);
      element.style.setProperty("--at-support-top", `${viewport.offsetTop}px`);
    }
    resize();
    viewport.addEventListener("resize", resize);
    viewport.addEventListener("scroll", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      viewport.removeEventListener("scroll", resize);
      element.style.removeProperty("--at-support-height");
      element.style.removeProperty("--at-support-top");
    };
  }, [open, mobile]);

  async function addImages(files: File[]) {
    if (!files.length || attempt || preparingBatch.current) return;
    preparingBatch.current = true;
    setPreparing(true);
    setImageError(null);
    const available = maxImages - draftImages.length;
    const added: DraftImage[] = [];
    let error = files.length > available ? "imageLimit" : null;
    let bytes = draftImages.reduce((total, item) => total + ("data" in item ? item.source.size : 0), 0);
    try {
      for (const file of files.slice(0, available)) {
        try {
          const { blob, data } = await prepareSupportImage(file);
          if (bytes + blob.size > maxImageBytes) {
            error = "imageTotalLimit";
            continue;
          }
          bytes += blob.size;
          added.push({ key: ++imageKey.current, source: blob, data });
        } catch (failure) {
          error = failure instanceof SupportImageError ? failure.code : "imageProcessingError";
        }
      }
      setDraftImages((current) => [...current, ...added]);
      setImageError(error);
    } finally {
      preparingBatch.current = false;
      setPreparing(false);
    }
  }

  async function transmit(message: SendAttempt) {
    setAttempt(message);
    jumpToLatest();
    if (await send(message)) setAttempt(null);
  }

  function submit() {
    if (!canSend || preparingBatch.current) return;
    const text = draft.trim();
    const previous = editedAttempt.current;
    const reuse = previous?.payload.text === text
      && previous.images.length === draftImages.length
      && previous.images.every((item, index) => item.key === draftImages[index].key);
    const attachments = draftImages.flatMap((item) => "data" in item ? [{ mime_type: "image/jpeg" as const, data: item.data }] : []);
    const message = reuse ? previous : {
      payload: {
        text, request_id: crypto.randomUUID(), locale: currentLanguage.code, page: location.pathname,
        ...(attachments.length ? { attachments } : {}),
      },
      images: draftImages,
      createdAt: Date.now(),
    };
    editedAttempt.current = null;
    setDraft("");
    setDraftImages([]);
    setImageError(null);
    void transmit(message);
  }

  function editMessage() {
    if (!attempt) return;
    editedAttempt.current = attempt;
    setDraft(attempt.payload.text);
    setDraftImages(attempt.images);
    setAttempt(null);
    input.current?.focus();
  }

  const time = (ms: number) => (
    <time className="mk-small" dateTime={new Date(ms).toISOString()}>{timeFormatter.format(ms)}</time>
  );

  return (
    <SupportChatContext.Provider value={openChat}>
      {children}
      <Dialog.Root modal={mobile} open={open} onOpenChange={(next) => {
        setOpen(next);
        if (!next) setImage(null);
      }}>
        <button
          ref={launcher}
          type="button"
          className="mk-button at-support-launcher"
          aria-label={t("supportChat.open")}
          aria-haspopup="dialog"
          hidden={open}
          onClick={(event) => openChat(event.currentTarget)}
        >
          <HugeIcon name="bubble-chat" className="at-support-icon" />
        </button>
        <Dialog.Portal>
          <Dialog.Overlay />
          <Dialog.Content
            ref={panel}
            tabIndex={-1}
            className="marketing-site at-support-panel"
            aria-label={t("supportChat.title")}
            aria-modal={mobile || undefined}
            onInteractOutside={(event) => event.preventDefault()}
            onOpenAutoFocus={(event) => {
              const target = window.matchMedia(touchFocusQuery).matches ? panel.current : input.current;
              if (!target) return;
              event.preventDefault();
              target.focus({ preventScroll: true });
            }}
            onPaste={(event) => {
              const files = Array.from(event.clipboardData.files);
              const images = (files.length ? files : Array.from(event.clipboardData.items).flatMap((item) => item.getAsFile() ?? []))
                .filter((file) => !file.type || file.type.startsWith("image/"));
              if (!images.length) return;
              if (!event.clipboardData.getData("text/plain")) event.preventDefault();
              void addImages(images);
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              const target = opener.current?.isConnected ? opener.current : launcher.current;
              target?.focus({ preventScroll: true });
            }}
          >
            <header className="at-support-header">
              <div>
                <Dialog.Title className="at-support-title">{t("supportChat.title")}</Dialog.Title>
                <Dialog.Description className="at-support-subtitle mk-small">{t("supportChat.subtitle")}</Dialog.Description>
              </div>
              <Dialog.Close type="button" className="at-support-icon-button at-support-close" aria-label={t("supportChat.close")}>
                <HugeIcon name="cancel-01" className="at-support-icon" />
              </Dialog.Close>
            </header>
            <div
              className="at-support-history"
              ref={list}
              role="log"
              tabIndex={0}
              aria-label={t("supportChat.messages")}
              onScroll={(event) => {
                const element = event.currentTarget;
                atLatest.current = element.scrollHeight - element.scrollTop - element.clientHeight <= 16;
                if (atLatest.current) setReadThrough(latestReply);
              }}
            >
              {!conversation.rows.length && !attempt && (
                <p className="at-support-empty mk-small">
                  {loading ? t("supportChat.loading") : t("supportChat.empty")}
                </p>
              )}
              {conversation.rows.map((row) => (
                <div
                  key={`${conversation.sessionVersion}:${row.id}`}
                  className={row.dir === "in" ? "at-support-message at-support-message--visitor" : "at-support-message"}
                >
                  <span className="mk-sr-only">{t(row.dir === "in" ? "supportChat.visitor" : "supportChat.team")}</span>
                  {row.text && <p className="at-support-bubble" dir="auto">{row.text}</p>}
                  {Boolean(row.previewSources?.length || row.attachments?.length) && (
                    <div className="at-support-attachments">
                      {row.previewSources
                        ? row.previewSources.map((source, index) => (
                          <SupportThumbnail key={index} index={index} source={source} onOpen={setImage} />
                        ))
                        : row.attachments?.map(({ index }) => (
                          <SupportThumbnail key={index} messageId={row.id} index={index} onOpen={setImage} />
                        ))}
                    </div>
                  )}
                  {time(row.created_at)}
                </div>
              ))}
              {import.meta.env.DEV && demo === "1" && <DemoUploadBubbles onOpen={setImage} />}
              {attempt && (
                <div className="at-support-message at-support-message--visitor">
                  <span className="mk-sr-only">{t("supportChat.visitor")}</span>
                  {attempt.payload.text && <p className="at-support-bubble" dir="auto">{attempt.payload.text}</p>}
                  {attempt.images.length > 0 && (
                    <div className="at-support-attachments">
                      {attempt.images.map(({ key, source }, index) => (
                        <SupportThumbnail
                          key={key}
                          index={index}
                          source={source}
                          onOpen={setImage}
                          delivery={sending ? "uploading" : sendError ? "failed" : undefined}
                        />
                      ))}
                    </div>
                  )}
                  {sending && (
                    <p className="at-support-message-note mk-small" role="status">
                      {t(attempt.images.length ? "supportChat.uploading" : "supportChat.sending")}
                    </p>
                  )}
                  {sendError && !sending && (
                    <SendFeedback
                      message={t(`supportChat.${sendError}`)}
                      retry={sendError === "invalidMessage" ? undefined : () => {
                        input.current?.focus();
                        void transmit(attempt);
                      }}
                      retryDisabled={Boolean(retryAt)}
                    />
                  )}
                  <div className="at-support-message-meta">
                    {sendError && !sending && (
                      <button type="button" className="at-support-link" onClick={editMessage}>
                        <span>{t("supportChat.editMessage")}</span>
                      </button>
                    )}
                    {time(attempt.createdAt)}
                  </div>
                </div>
              )}
            </div>
            {latestReply > readThrough && !atLatest.current && (
              <button
                type="button"
                className="mk-button mk-button-secondary at-support-unread"
                onClick={() => { jumpToLatest(); list.current?.focus({ preventScroll: true }); }}
              >
                {t("supportChat.newReply")}
              </button>
            )}
            <form className="at-support-composer" onSubmit={(event) => { event.preventDefault(); submit(); }}>
              {readError && <p className="mk-small mk-error" role="status">{t(`supportChat.${readError}`)}</p>}
              {imageError && <p className="mk-small mk-error" role="alert">{t(`supportChat.${imageError}`)}</p>}
              {preparing && <p className="mk-small" role="status">{t("supportChat.preparingImages")}</p>}
              <div className="at-support-input-shell">
                {draftImages.length > 0 && (
                  <div className="at-support-draft-images" role="group" aria-label={t("supportChat.draftImages")}>
                    {draftImages.map(({ key, source }, index) => (
                      <div className="at-support-draft-image" key={key}>
                        <SupportThumbnail source={source} index={index} />
                        <button
                          type="button"
                          className="at-support-remove"
                          aria-label={`${t("supportChat.removeImage")} ${index + 1}`}
                          disabled={preparing}
                          onClick={() => {
                            setDraftImages((current) => current.filter((item) => item.key !== key));
                            setImageError(null);
                            input.current?.focus();
                          }}
                        >
                          <span className="at-support-remove-mark">
                            <HugeIcon name="cancel-01" className="at-support-icon" />
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <label className="mk-sr-only" htmlFor="support-chat-message">{t("supportChat.inputLabel")}</label>
                <div className="at-support-compose-row">
                  <input
                    ref={picker}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
                    multiple
                    hidden
                    onChange={(event) => {
                      void addImages(Array.from(event.currentTarget.files ?? []));
                      event.currentTarget.value = "";
                    }}
                  />
                  <button
                    type="button"
                    className="at-support-icon-button at-support-add"
                    aria-label={t("supportChat.addImages")}
                    disabled={Boolean(attempt) || preparing || draftImages.length >= maxImages}
                    onClick={() => picker.current?.click()}
                  >
                    <HugeIcon name="image-add-01" className="at-support-icon" />
                  </button>
                  <textarea
                    id="support-chat-message"
                    ref={input}
                    rows={1}
                    dir="auto"
                    placeholder={t("supportChat.placeholder")}
                    value={draft}
                    readOnly={Boolean(attempt)}
                    onChange={(event) => setDraft(event.currentTarget.value)}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return;
                      event.preventDefault();
                      submit();
                    }}
                  />
                  <button type="submit" className="at-support-icon-button at-support-send" disabled={!canSend} aria-label={t("supportChat.send")}>
                    <span className="at-support-send-mark">
                      <HugeIcon name="sent" className="at-support-icon" />
                    </span>
                  </button>
                </div>
              </div>
            </form>
            <SupportImageViewer
              image={image}
              close={() => setImage(null)}
              restoreFocus={() => input.current?.focus({ preventScroll: true })}
            />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </SupportChatContext.Provider>
  );
}

function SendFeedback({ message, retry, retryDisabled = false }: {
  message: string;
  retry?: () => void;
  retryDisabled?: boolean;
}) {
  const { t } = useLanguage();
  return (
    <div className="at-support-feedback">
      <p className="at-support-feedback-note mk-small mk-error" role="alert">
        <HugeIcon name="alert-circle" className="at-support-warning-icon" />
        <span>{message}</span>
      </p>
      {retry && (
        <button type="button" className="at-support-link" disabled={retryDisabled} onClick={retry}>
          <span>{t("supportChat.retry")}</span>
        </button>
      )}
    </div>
  );
}

function DemoUploadBubbles({ onOpen }: { onOpen: (image: ImageSelection) => void }) {
  const { t } = useLanguage();
  const [retry, setRetry] = useState(false);
  const [first, second] = demoDraftImages();
  return (
    <>
      <div className="at-support-message at-support-message--visitor at-support-demo-attempt">
        <SupportThumbnail source={first.source} index={0} onOpen={onOpen} delivery="uploading" />
        <p className="at-support-message-note mk-small" role="status">{t("supportChat.uploading")}</p>
      </div>
      <div className="at-support-message at-support-message--visitor at-support-demo-attempt">
        <SupportThumbnail source={second.source} index={0} onOpen={onOpen} delivery={retry ? undefined : "failed"} />
        {!retry && <SendFeedback message={t("supportChat.uploadFailed")} retry={() => setRetry(true)} />}
      </div>
    </>
  );
}
