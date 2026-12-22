import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BOOK_SOUND_SET, BookAssembly } from "./BookAssembly";
import { SpeakerControl } from "./ui/SpeakerControl";
import { installClosedShellTabProxy } from "./shellTabProxy";
import { bookSounds, installBookSoundUnlock, prepareBookSounds } from "./sound/bookSoundPlayer";
import "./styles.css";
import "./assembly.css";
import "./assemblyCorrections.css";
import "./uiCompletion.css";
import "./fiveFixes.css";
import "./coverPersonalization.css";
import "./coverMicroTuning.css";
import "./innerPageHandwriting.css";
import "./indexTabPersonalization.css";

const rootElement = document.getElementById("root")!;

createRoot(rootElement).render(
  <StrictMode>
    <BookAssembly />
    <SpeakerControl src={null} onEnabledChange={bookSounds.setEnabled} />
  </StrictMode>,
);

installClosedShellTabProxy(rootElement);
installBookSoundUnlock(window);
prepareBookSounds(BOOK_SOUND_SET);
