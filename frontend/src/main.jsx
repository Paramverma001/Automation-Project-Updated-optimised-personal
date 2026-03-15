import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";

// Prevent unhandled promise rejections from crashing the app in production
window.addEventListener("unhandledrejection", (event) => {
  if (import.meta.env.PROD) {
    console.error("Unhandled promise rejection:", event.reason);
    event.preventDefault();
  }
});

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
