import { createServer } from "vite";

export function createPrerenderServer(root) {
  // SSR scripts never serve client modules, so SWC's JSX runtime prebundle is unnecessary.
  process.env.NODE_ENV = "development";
  return createServer({
    root,
    mode: "production",
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
    plugins: [{
      name: "disable-prerender-prebundling",
      configResolved({ optimizeDeps }) {
        optimizeDeps.include = [];
      },
    }],
    ssr: { noExternal: ["react-helmet-async"] },
  });
}
