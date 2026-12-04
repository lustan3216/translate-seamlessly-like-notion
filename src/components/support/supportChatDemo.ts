import type { SupportMessage } from "@/lib/supportChat";

export type DraftImage = { key: number } & ({ source: Blob; data: string } | { source: string });
export type ChatMessage = SupportMessage & { previewSources?: DraftImage["source"][] };
export type ChatDemo = "1" | "empty" | null;

const safari = "/app-preview/examples/screen-translation-safari-768.webp";
const driving = "/app-preview/examples/screen-translation-driving-768.webp";

export function demoDraftImages(): DraftImage[] {
  return [{ key: -1, source: safari }, { key: -2, source: driving }];
}

export function demoMessages(locale: string): ChatMessage[] {
  const [visitor, support] = locale === "zh-tw"
    ? ["我在 Mac 上打開了這個畫面。", "在這裡框選要翻譯的區域。"]
    : ["Here’s what I see on my Mac.", "Select the area you want to translate here."];
  return [
    { id: 1, dir: "in", text: visitor, created_at: Date.now() - 180_000, previewSources: [safari] },
    { id: 2, dir: "out", text: support, created_at: Date.now() - 120_000, previewSources: [driving] },
  ];
}
