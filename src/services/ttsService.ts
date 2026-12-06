export type TtsPlaybackState = "idle" | "loading" | "playing" | "paused" | "error";
export type TtsEngineMode = "neural" | "synth";

interface TtsCallbacks {
  onStateChange: (state: TtsPlaybackState) => void;
  onError?: (message: string) => void;
}

class RoboticTtsController {
  private audioEl: HTMLAudioElement | null = null;
  private audioUrl: string | null = null;
  private currentText = "";
  private currentMode: TtsEngineMode = "synth";
  private isMuted = false;
  private sessionSeq = 0;
  private callbacks: TtsCallbacks | null = null;

  setCallbacks(callbacks: TtsCallbacks | null) {
    this.callbacks = callbacks;
  }

  setMuted(muted: boolean) {
    this.isMuted = muted;
    if (this.audioEl) {
      this.audioEl.muted = muted;
    }
    if (muted && typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      this.callbacks?.onStateChange("idle");
    }
  }

  getMuted(): boolean {
    return this.isMuted;
  }

  stop() {
    this.sessionSeq += 1;
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
      this.audioEl = null;
    }
    if (this.audioUrl) {
      URL.revokeObjectURL(this.audioUrl);
      this.audioUrl = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    this.callbacks?.onStateChange("idle");
  }

  async speak(text: string, mode: TtsEngineMode = this.currentMode) {
    const cleaned = text.trim();
    if (!cleaned) return;
    this.currentText = cleaned;
    this.currentMode = mode;

    this.stop();
    const seq = this.sessionSeq;

    if (this.isMuted) {
      this.callbacks?.onStateChange("idle");
      return;
    }

    if (mode === "neural") {
      try {
        this.callbacks?.onStateChange("loading");
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: cleaned }),
        });
        if (seq !== this.sessionSeq) return;
        if (!res.ok) {
          throw new Error("Neural TTS unavailable");
        }
        const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
        if (!data.audioBase64) {
          throw new Error("No audio payload");
        }
        if (seq !== this.sessionSeq) return;

        const binary = atob(data.audioBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: data.mimeType || "audio/wav" });
        const url = URL.createObjectURL(blob);
        this.audioUrl = url;

        const audio = new Audio(url);
        audio.muted = this.isMuted;
        audio.playbackRate = 0.96;
        this.audioEl = audio;

        audio.onended = () => {
          if (seq === this.sessionSeq) {
            this.callbacks?.onStateChange("idle");
          }
        };
        audio.onerror = () => {
          if (seq === this.sessionSeq) {
            this.speakWithWebSpeech(cleaned, seq);
          }
        };

        await audio.play();
        if (seq === this.sessionSeq) {
          this.callbacks?.onStateChange("playing");
        }
        return;
      } catch {
        if (seq !== this.sessionSeq) return;
        // Seamless automatic fallback to Web Speech API
        this.speakWithWebSpeech(cleaned, seq);
        return;
      }
    }

    this.speakWithWebSpeech(cleaned, seq);
  }

  replay(mode?: TtsEngineMode) {
    if (!this.currentText) return;
    void this.speak(this.currentText, mode ?? this.currentMode);
  }

  private pickFormalRoboticVoice(): SpeechSynthesisVoice | null {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return null;
    }
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return null;

    const preferredNames = [
      "google uk english male",
      "microsoft david",
      "microsoft mark",
      "daniel",
      "alex",
      "fred",
      "google us english",
      "samantha",
    ];
    for (const target of preferredNames) {
      const match = voices.find((v) => v.name.toLowerCase().includes(target));
      if (match) return match;
    }
    return voices.find((v) => v.lang.toLowerCase().startsWith("en")) || voices[0];
  }

  private splitIntoChunks(text: string): string[] {
    const sentences = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [text];
    const chunks: string[] = [];
    let buffer = "";
    for (const s of sentences) {
      const trimmed = s.trim();
      if (!trimmed) continue;
      if ((buffer + " " + trimmed).length > 220 && buffer) {
        chunks.push(buffer.trim());
        buffer = trimmed;
      } else {
        buffer = buffer ? `${buffer} ${trimmed}` : trimmed;
      }
    }
    if (buffer.trim()) chunks.push(buffer.trim());
    return chunks;
  }

  private speakWithWebSpeech(text: string, seq: number) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      this.callbacks?.onStateChange("error");
      this.callbacks?.onError?.("Browser speech synthesis is unavailable.");
      return;
    }

    const synth = window.speechSynthesis;
    synth.cancel();

    const chunks = this.splitIntoChunks(text);
    if (chunks.length === 0) {
      this.callbacks?.onStateChange("idle");
      return;
    }

    const voice = this.pickFormalRoboticVoice();
    this.callbacks?.onStateChange("playing");

    let index = 0;
    const speakNext = () => {
      if (seq !== this.sessionSeq || this.isMuted) return;
      if (index >= chunks.length) {
        this.callbacks?.onStateChange("idle");
        return;
      }
      const utterance = new SpeechSynthesisUtterance(chunks[index]);
      if (voice) utterance.voice = voice;
      // Formal, calm, slightly robotic cadence: low pitch + steady controlled rate
      utterance.pitch = 0.74;
      utterance.rate = 0.91;
      utterance.volume = 1.0;

      utterance.onend = () => {
        index += 1;
        speakNext();
      };
      utterance.onerror = () => {
        if (seq === this.sessionSeq) {
          this.callbacks?.onStateChange("idle");
        }
      };

      synth.speak(utterance);
    };

    speakNext();
  }
}

export const ttsController = new RoboticTtsController();
