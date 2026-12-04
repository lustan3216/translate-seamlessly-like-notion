export type SupportImageMime = "image/jpeg" | "image/png" | "image/webp";
export type SupportAttachment = { index: number; mime_type: SupportImageMime; byte_length: number };
export type SupportUpload = { mime_type: SupportImageMime; data: string };

export type SupportMessage = {
  id: number;
  dir: "in" | "out";
  text: string;
  created_at: number;
  attachments?: SupportAttachment[];
};

type MessagePage = { rows: SupportMessage[]; has_more: boolean };
type SendMessage = {
  text: string;
  request_id: string;
  locale: string;
  page: string;
  attachments?: SupportUpload[];
};
type SentMessage = { id: number; created_at: number };
type Session = { token: string; version: number };

function isMessageReceipt(value: unknown): value is SentMessage {
  const receipt = value as Partial<SentMessage> | null;
  return Number.isSafeInteger(receipt?.id)
    && Number.isSafeInteger(receipt?.created_at)
    && Math.abs(receipt.created_at) <= 8.64e15;
}

function isSupportImageMime(value: unknown): value is SupportImageMime {
  return value === "image/jpeg" || value === "image/png" || value === "image/webp";
}

function isSupportAttachment(value: unknown): value is SupportAttachment {
  const attachment = value as Partial<SupportAttachment> | null;
  return Number.isSafeInteger(attachment?.index) && attachment.index >= 0
    && isSupportImageMime(attachment.mime_type)
    && Number.isSafeInteger(attachment.byte_length) && attachment.byte_length > 0;
}

function isMessage(value: unknown): value is SupportMessage {
  const message = value as Partial<SupportMessage> | null;
  return isMessageReceipt(value) && (message.dir === "in" || message.dir === "out") && typeof message.text === "string"
    && (message.attachments === undefined || (Array.isArray(message.attachments) && message.attachments.every(isSupportAttachment)));
}

const aws = "https://aws.anytranslator.app";
const cloudflare = "https://cloudflare.anytranslator.app";
const override = import.meta.env.VITE_WEB_SUPPORT_API?.trim().replace(/\/+$/, "");
const tokenKey = override ? `at_support_token:${override}` : "at_support_token";
let preferredOrigin = override || aws;

export class SupportChatHttpError extends Error {
  readonly retryAfterMs?: number;

  constructor(readonly status: number, retryAfter: string | null) {
    super(`Support request failed (${status})`);
    if (retryAfter) {
      const delay = /^\d+$/.test(retryAfter) ? Number(retryAfter) * 1000 : Date.parse(retryAfter) - Date.now();
      if (Number.isFinite(delay)) this.retryAfterMs = Math.min(Math.max(0, delay), 2_147_483_647);
    }
  }
}

function abortError() {
  return new DOMException("Request aborted", "AbortError");
}

async function fetchSupport<T>(
  origin: string,
  path: string,
  init: RequestInit,
  readBody: (response: Response) => Promise<T>,
  signal?: AbortSignal,
) {
  if (signal?.aborted) throw abortError();
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.addEventListener("abort", cancel, { once: true });
  const timer = window.setTimeout(cancel, 8000);
  try {
    const response = await fetch(`${origin}/v1/web-support${path}`, {
      ...init,
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new SupportChatHttpError(response.status, response.headers.get("Retry-After"));
    }
    return await readBody(response);
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}

async function request<Body, Data>(
  path: string,
  init: RequestInit,
  readBody: (response: Response) => Promise<Body>,
  decode: (body: Body) => Data,
  signal?: AbortSignal,
): Promise<Data> {
  let origin = preferredOrigin;
  let body: Body;
  try {
    body = await fetchSupport(origin, path, init, readBody, signal);
  } catch (error) {
    if (error instanceof SupportChatHttpError || override || signal?.aborted) throw error;
    origin = origin === aws ? cloudflare : aws;
    body = await fetchSupport(origin, path, init, readBody, signal);
  }
  const data = decode(body);
  preferredOrigin = origin;
  return data;
}

function requestJson<T>(path: string, init: RequestInit, signal?: AbortSignal): Promise<T> {
  return request(path, init, (response) => response.text(), (body) => JSON.parse(body) as T, signal);
}

let token: string | null = null;
let sessionVersion = 0;
let storageAvailable = true;

function updateToken(nextToken: string | null) {
  if (token && token !== nextToken) sessionVersion += 1;
  token = nextToken;
}

function readSession(): Session | null {
  if (storageAvailable) {
    try { updateToken(window.localStorage.getItem(tokenKey)); }
    catch { storageAvailable = false; }
  }
  return token ? { token, version: sessionVersion } : null;
}

function saveToken(nextToken: string | null) {
  updateToken(nextToken);
  if (storageAvailable) {
    try {
      if (nextToken) window.localStorage.setItem(tokenKey, nextToken);
      else window.localStorage.removeItem(tokenKey);
    } catch { storageAvailable = false; }
  }
}

export function getSupportChatSessionVersion() {
  readSession();
  return sessionVersion;
}

async function createSession(signal: AbortSignal): Promise<Session> {
  const data = await requestJson<{ token: string }>("/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  }, signal);
  if (signal.aborted) throw abortError();
  const existing = readSession();
  if (existing) return existing;
  if (typeof data?.token !== "string" || !data.token) throw new Error("Invalid support session");
  saveToken(data.token);
  return { token: data.token, version: sessionVersion };
}

let pendingSession: { controller: AbortController; promise: Promise<Session>; waiters: number } | undefined;

async function getSession(signal?: AbortSignal): Promise<Session> {
  if (signal?.aborted) throw abortError();
  const current = readSession();
  if (current) return current;

  if (!pendingSession) {
    const controller = new AbortController();
    const pending = { controller, promise: createSession(controller.signal), waiters: 0 };
    pendingSession = pending;
    const clear = () => { if (pendingSession === pending) pendingSession = undefined; };
    void pending.promise.then(clear, clear);
  }
  const pending = pendingSession;
  pending.waiters += 1;
  let cancel: (() => void) | undefined;
  try {
    if (!signal) return await pending.promise;
    const aborted = new Promise<never>((_, reject) => {
      cancel = () => reject(abortError());
      signal.addEventListener("abort", cancel, { once: true });
    });
    return await Promise.race([pending.promise, aborted]);
  } finally {
    if (cancel) signal?.removeEventListener("abort", cancel);
    pending.waiters -= 1;
    if (pending.waiters === 0 && pendingSession === pending) {
      pendingSession = undefined;
      pending.controller.abort();
    }
  }
}

async function withSession<T>(
  run: (token: string, refreshed: boolean) => Promise<T>,
  signal?: AbortSignal,
  refreshed = false,
): Promise<T & { sessionVersion: number }> {
  const session = await getSession(signal);
  try {
    return { ...await run(session.token, refreshed), sessionVersion: session.version };
  } catch (error) {
    if (!(error instanceof SupportChatHttpError) || error.status !== 401) throw error;
    const current = readSession();
    if (current?.token === session.token && current.version === session.version) saveToken(null);
    if (refreshed) throw error;
    return withSession(run, signal, true);
  }
}

export function getSupportMessages(afterId?: number, signal?: AbortSignal) {
  return withSession(async (sessionToken, refreshed) => {
    const query = new URLSearchParams({ limit: "50" });
    if (!refreshed && afterId !== undefined) query.set("after_id", String(afterId));
    const data = await requestJson<MessagePage>(`/messages?${query}`, {
      headers: { Authorization: `Bearer ${sessionToken}` },
    }, signal);
    if (!Array.isArray(data?.rows) || !data.rows.every(isMessage) || typeof data.has_more !== "boolean") {
      throw new Error("Invalid support messages");
    }
    return data;
  }, signal);
}

export function sendSupportMessage(payload: SendMessage, signal?: AbortSignal) {
  return withSession(async (sessionToken) => {
    const data = await requestJson<SentMessage>("/messages", {
      method: "POST",
      headers: { Authorization: `Bearer ${sessionToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }, signal);
    if (!isMessageReceipt(data)) throw new Error("Invalid support message receipt");
    return data;
  }, signal);
}

export async function getSupportAttachment(messageId: number, index: number, signal?: AbortSignal): Promise<Blob> {
  if (!Number.isSafeInteger(messageId) || !Number.isSafeInteger(index) || index < 0) {
    throw new Error("Invalid support attachment path");
  }
  const { blob } = await withSession(async (sessionToken) => {
    const blob = await request(
      `/attachments/${messageId}/${index}`,
      { headers: { Authorization: `Bearer ${sessionToken}` } },
      (response) => response.blob(),
      (image) => {
        if (!isSupportImageMime(image.type) || image.size === 0) throw new Error("Invalid support attachment");
        return image;
      },
      signal,
    );
    return { blob };
  }, signal);
  return blob;
}
