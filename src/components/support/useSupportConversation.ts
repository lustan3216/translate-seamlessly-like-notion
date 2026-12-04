import { useEffect, useRef, useState } from "react";
import {
  getSupportChatSessionVersion, getSupportMessages, sendSupportMessage, SupportChatHttpError,
} from "@/lib/supportChat";
import { demoMessages, type ChatDemo, type ChatMessage, type DraftImage } from "./supportChatDemo";

type Conversation = { sessionVersion: number; rows: ChatMessage[] };
type SendPayload = Parameters<typeof sendSupportMessage>[0];
export type SendAttempt = { payload: SendPayload; images: DraftImage[]; createdAt: number };

const pollInterval = 5_000;

function mergeMessages(current: Conversation, sessionVersion: number, rows: ChatMessage[]): Conversation {
  if (sessionVersion < current.sessionVersion) return current;
  const previous = sessionVersion === current.sessionVersion ? current.rows : [];
  if (rows.length === 0 && sessionVersion === current.sessionVersion) return current;
  const byId = new Map(previous.map((message) => [message.id, message]));
  for (const message of rows) byId.set(message.id, message);
  return { sessionVersion, rows: [...byId.values()].sort((a, b) => a.id - b.id) };
}

export function useSupportConversation(open: boolean, demo: ChatDemo, locale: string) {
  const [conversation, setConversation] = useState<Conversation>(() => ({
    sessionVersion: 0,
    rows: import.meta.env.DEV && demo === "1" ? demoMessages(locale) : [],
  }));
  const [loading, setLoading] = useState(false);
  const [readError, setReadError] = useState<"networkError" | "rateLimited" | null>(null);
  const [sendError, setSendError] = useState<"sendError" | "uploadFailed" | "rateLimited" | "invalidMessage" | null>(null);
  const [sending, setSending] = useState(false);
  const [retryAt, setRetryAt] = useState(0);
  const activeSend = useRef<AbortController | null>(null);
  const readRetryAt = useRef(0);

  useEffect(() => {
    if (!open || (import.meta.env.DEV && demo)) return;
    let activeRead: AbortController | undefined;
    let timer: number | undefined;
    let afterId: number | undefined;
    let cursorSession: number | undefined;
    let loaded = false;
    let nextPoll = 0;

    function stop() {
      activeRead?.abort();
      activeRead = undefined;
      window.clearTimeout(timer);
    }

    function schedule(delay: number) {
      timer = window.setTimeout(sync, delay);
    }

    async function sync() {
      if (document.visibilityState !== "visible" || activeRead) return;
      const request = new AbortController();
      activeRead = request;
      const started = Date.now();
      if (!loaded) setLoading(true);
      nextPoll = started + pollInterval;

      try {
        let more = true;
        while (more) {
          const currentSession = getSupportChatSessionVersion();
          if (cursorSession !== currentSession) {
            afterId = undefined;
            setConversation((current) => mergeMessages(current, currentSession, []));
          }
          const result = await getSupportMessages(afterId, request.signal);
          if (request.signal.aborted) return;
          setConversation((current) => mergeMessages(current, result.sessionVersion, result.rows));
          if (cursorSession !== result.sessionVersion) afterId = undefined;
          cursorSession = result.sessionVersion;
          afterId = result.rows[result.rows.length - 1]?.id ?? afterId;
          more = result.has_more && result.rows.length > 0;
        }
        loaded = true;
        setReadError(null);
      } catch (error) {
        if (request.signal.aborted) return;
        const limited = error instanceof SupportChatHttpError && error.status === 429;
        if (limited) {
          readRetryAt.current = Date.now() + (error.retryAfterMs ?? pollInterval);
          nextPoll = Math.max(nextPoll, readRetryAt.current);
        }
        setReadError(limited ? "rateLimited" : "networkError");
      } finally {
        if (!request.signal.aborted) {
          activeRead = undefined;
          setLoading(false);
          const delay = nextPoll - Date.now();
          schedule(delay > 0 ? delay : pollInterval);
        }
      }
    }

    function onVisibilityChange() {
      if (document.visibilityState !== "visible") {
        stop();
        return;
      }
      const delay = readRetryAt.current - Date.now();
      if (delay > 0) schedule(delay);
      else void sync();
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    onVisibilityChange();
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      stop();
    };
  }, [demo, open]);

  useEffect(() => () => activeSend.current?.abort(), []);

  useEffect(() => {
    if (!retryAt) return;
    const timer = window.setTimeout(() => setRetryAt(0), Math.max(0, retryAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [retryAt]);

  async function send({ payload, images }: SendAttempt) {
    if (activeSend.current || Date.now() < retryAt) return false;
    const request = new AbortController();
    activeSend.current = request;
    setSending(true);
    setSendError(null);

    try {
      if (import.meta.env.DEV && demo) {
        const created_at = Date.now();
        setConversation((current) => {
          const id = (current.rows[current.rows.length - 1]?.id ?? 0) + 1;
          return mergeMessages(current, current.sessionVersion, [{
            id, dir: "in", text: payload.text, created_at, previewSources: images.map(({ source }) => source),
          }]);
        });
      } else {
        const { sessionVersion, id, created_at } = await sendSupportMessage(payload, request.signal);
        if (request.signal.aborted) return false;
        const attachments = images.flatMap((image, index) => "data" in image
          ? [{ index, mime_type: "image/jpeg" as const, byte_length: image.source.size }] : []);
        setConversation((current) => mergeMessages(current, sessionVersion, [{
          id, dir: "in", text: payload.text, created_at, attachments,
        }]));
      }
      return true;
    } catch (error) {
      if (request.signal.aborted) return false;
      if (error instanceof SupportChatHttpError && error.status === 429) {
        setRetryAt(Date.now() + (error.retryAfterMs ?? pollInterval));
        setSendError("rateLimited");
      } else {
        setSendError(error instanceof SupportChatHttpError && error.status === 400
          ? "invalidMessage" : images.length ? "uploadFailed" : "sendError");
      }
      return false;
    } finally {
      activeSend.current = null;
      if (!request.signal.aborted) setSending(false);
    }
  }

  return { conversation, loading, readError, sendError, sending, retryAt, send };
}
