import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BookAssembly } from "./BookAssembly";
import "./styles.css";
import "./assembly.css";
import "./assemblyCorrections.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BookAssembly />
  </StrictMode>,
);
