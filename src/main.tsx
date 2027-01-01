import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode><App /></React.StrictMode>
);

if ("serviceWorker" in navigator) {
  const registerAndUpdate = async () => {
    try {
      const serviceWorkerUrl = new URL("./sw.js", document.baseURI);
      const registration = await navigator.serviceWorker.register(serviceWorkerUrl, {
        updateViaCache: "none"
      });

      // Download new versions when the app starts or returns to the foreground.
      // The new worker waits until existing app windows are closed before taking
      // control, so an update cannot reload an open form and discard unsaved input.
      await registration.update();
    } catch {
      // The app remains usable if update checks are temporarily unavailable.
    }
  };

  window.addEventListener("load", () => {
    void registerAndUpdate();
  });

  window.addEventListener("focus", () => {
    void registerAndUpdate();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      void registerAndUpdate();
    }
  });

  // A fallback check for long-running sessions. A downloaded worker activates
  // only after the current app client is closed.
  window.setInterval(() => {
    if (document.visibilityState === "visible") {
      void registerAndUpdate();
    }
  }, 60 * 60 * 1000);
}
