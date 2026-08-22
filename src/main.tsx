import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BookSpike } from "./BookSpike";
import "./styles.css";
import "./hardPageShadowPolicy.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BookSpike />
  </StrictMode>,
);
