import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BookAssembly } from "./BookAssembly";
import { ArtworkDetailController } from "./ui/ArtworkDetailController";
import { SpeakerControl } from "./ui/SpeakerControl";
import "./styles.css";
import "./assembly.css";
import "./assemblyCorrections.css";
import "./uiCompletion.css";
import "./fiveFixes.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BookAssembly />
    <ArtworkDetailController />
    <SpeakerControl src={null} />
  </StrictMode>,
);
