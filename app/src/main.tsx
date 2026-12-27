import React from "react";
import ReactDOM from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { installPreloadRecovery } from "./utils/preloadRecovery";
import { registerServiceWorker } from "./utils/serviceWorker";
import "./index.css";
import "./styles/fonts/lora.css";

installPreloadRecovery();
registerServiceWorker(registerSW);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
