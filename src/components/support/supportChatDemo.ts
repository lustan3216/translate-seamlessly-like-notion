import type { SupportMessage } from "@/lib/supportChat";

export type DraftImage = { key: number } & ({ source: Blob; data: string } | { source: string });
export type ChatMessage = SupportMessage & { previewSources?: DraftImage["source"][] };
export type ChatDemo = "1" | "empty" | null;

const menu = "/app-preview/videos/20261124/zh-tw/menu-step-2.webp";
const order = "/app-preview/videos/20261124/zh-tw/menu-step-4.webp";

export function demoDraftImages(): DraftImage[] {
  return [{ key: -1, source: menu }, { key: -2, source: order }];
}

export function demoMessages(locale: string): ChatMessage[] {
  const [visitor, support] = locale === "zh-tw"
    ? ["菜單翻好了，要怎麼點餐？", "點菜色加入清單，再按「給店員看」就會出現這個畫面。"]
    : ["The menu is translated. How do I order?", "Tap dishes to add them, then tap Show Staff to get this screen."];
  return [
    { id: 1, dir: "in", text: visitor, created_at: Date.now() - 180_000, previewSources: [menu] },
    { id: 2, dir: "out", text: support, created_at: Date.now() - 120_000, previewSources: [order] },
  ];
}
