import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import "lenis/dist/lenis.css";
import "./index.css";
import { createAppQueryClient } from "./lib/queryClient";

const queryClient = createAppQueryClient();

// Prevent unhandled promise rejections from crashing the app in production
window.addEventListener("unhandledrejection", (event) => {
  if (import.meta.env.PROD) {
    console.error("Unhandled promise rejection:", event.reason);
    event.preventDefault();
  }
});

ReactDOM.createRoot(document.getElementById("root")).render(
  <QueryClientProvider client={queryClient}>
    <App />
  </QueryClientProvider>
);
