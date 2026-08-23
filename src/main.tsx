import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BookAssembly } from "./BookAssembly";
import { SpeakerControl } from "./ui/SpeakerControl";
import "./styles.css";
import "./assembly.css";
import "./assemblyCorrections.css";
import "./uiCompletion.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BookAssembly />
    <SpeakerControl src={null} />
  </StrictMode>,
);
