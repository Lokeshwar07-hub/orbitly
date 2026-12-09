import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  const apiBaseUrl = env.VITE_API_BASE_URL?.trim() || "/api/v1";

  if (mode === "production") {
    if (
      apiBaseUrl.startsWith("//") ||
      (apiBaseUrl.startsWith("/") && /[\s?#]/.test(apiBaseUrl))
    ) {
      throw new Error("VITE_API_BASE_URL must be a root-relative path or an HTTPS URL in production.");
    }
    if (!apiBaseUrl.startsWith("/")) {
      const parsedApiUrl = /^https:\/\/(?<authority>[^/?#]+)(?<path>\/[^?#]*)?$/.exec(apiBaseUrl);
      const authority = parsedApiUrl?.groups?.authority;
      const hostPort = authority
        ? /^(?<host>\[[0-9a-fA-F:.]+\]|[A-Za-z0-9.-]+)(?::(?<port>\d{1,5}))?$/.exec(authority)
        : null;
      const host = hostPort?.groups?.host?.toLowerCase();
      const port = hostPort?.groups?.port;
      if (!hostPort || !host || (port !== undefined && (Number(port) < 1 || Number(port) > 65_535))) {
        throw new Error("VITE_API_BASE_URL must be a root-relative path or an HTTPS URL in production.");
      }
      const isLoopbackHost =
        host === "localhost" ||
        host.endsWith(".localhost") ||
        host === "[::1]" ||
        host === "0.0.0.0" ||
        /^127(?:\.\d{1,3}){3}$/.test(host);
      if (
        isLoopbackHost ||
        authority?.includes("@")
      ) {
        throw new Error("VITE_API_BASE_URL must be a public HTTPS API URL without credentials, query, or fragment in production.");
      }
    }
  }

  return {
    plugins: [tailwindcss()],
    esbuild: { jsx: "automatic" },
    server: {
      proxy: {
        "/api": {
          target: env.ORBITLY_BACKEND_ORIGIN || "http://localhost:4000",
          changeOrigin: false,
        },
      },
    },
  };
});
