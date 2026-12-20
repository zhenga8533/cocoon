import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createAppRouter } from "./router";
import { applyTheme, useTheme } from "./theme";
import "@fontsource-variable/inter";
import "@fontsource/lilita-one/latin-400.css";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("missing #root element");

// Before the first render, so a chosen theme doesn't flash the other one.
applyTheme(useTheme.getState().theme);

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60_000, retry: false, refetchOnWindowFocus: false } },
});
const router = createAppRouter();

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);

// Offline support and installing as an app; left out in development, where files change.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((err) => {
      console.warn("Service worker not registered", err);
    });
  });
}
