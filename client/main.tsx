import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { BluffApp } from "./bluff/BluffApp.tsx";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./style.css";

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <TooltipProvider>
      {location.pathname.startsWith("/bluff") ? <BluffApp /> : <App />}
    </TooltipProvider>
  </StrictMode>,
);
