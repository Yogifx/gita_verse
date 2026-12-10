import { renderGitaVerseFrame, type CosmicRenderInput } from "@/features/studio/lib/cosmic-reel-renderer";

export type ReelVideoExportOptions = Omit<CosmicRenderInput, "elapsedSec" | "durationSec"> & {
  durationSec?: number;
  voiceoverUrl?: string;
  filename: string;
  onProgress?: (percent: number) => void;
};

/**
 * Records a high-resolution animated Reel/Post (.webm) directly in the browser
 * from GitaVerse's layered canvas renderer and optional Gemini TTS voiceover track.
 */
export async function exportCosmicReelVideo(options: ReelVideoExportOptions): Promise<void> {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("Video recording requires a modern desktop browser (Chrome or Edge).");
  }

  const canvas = document.createElement("canvas");
  canvas.width = options.width;
  canvas.height = options.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize 2D canvas context.");
  }

  let audioCtx: AudioContext | null = null;
  let audioEl: HTMLAudioElement | null = null;
  let audioTrack: MediaStreamTrack | null = null;
  let durationSec = options.durationSec ?? 10;

  if (options.voiceoverUrl) {
    try {
      const prepared = await prepareVoiceoverTrack(options.voiceoverUrl);
      audioCtx = prepared.audioCtx;
      audioEl = prepared.audioEl;
      audioTrack = prepared.audioTrack;
      if (Number.isFinite(prepared.durationSec) && prepared.durationSec > 3) {
        durationSec = Math.min(30, Math.max(8, Math.ceil(prepared.durationSec + 0.6)));
      }
    } catch {
      // Proceed cleanly with silent motion reel if browser blocks audio capture
    }
  }

  const videoStream = canvas.captureStream(30);
  const combinedTracks = [...videoStream.getVideoTracks()];
  if (audioTrack) {
    combinedTracks.push(audioTrack);
  }
  const combinedStream = new MediaStream(combinedTracks);

  const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
    ? "video/webm;codecs=vp9,opus"
    : MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";

  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: 6_000_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) {
      chunks.push(event.data);
    }
  };

  const completed = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType }));
    };
    recorder.onerror = () => {
      reject(new Error("Video encoding stopped unexpectedly."));
    };
  });

  // Paint frame 0 before starting recorder so thumbnails never flicker
  renderGitaVerseFrame(ctx, { ...options, elapsedSec: 0, durationSec });
  recorder.start(250);

  if (audioEl) {
    void audioEl.play().catch(() => {});
  }

  const fps = 30;
  const frameMs = 1000 / fps;
  const totalFrames = Math.round(durationSec * fps);

  try {
    for (let frame = 0; frame <= totalFrames; frame += 1) {
      const elapsedSec = (frame / fps);
      renderGitaVerseFrame(ctx, { ...options, elapsedSec, durationSec });
      if (options.onProgress && frame % 3 === 0) {
        options.onProgress(Math.min(99, Math.round((frame / totalFrames) * 100)));
      }
      await sleep(frameMs);
    }
    recorder.stop();
    const blob = await completed;
    options.onProgress?.(100);

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = options.filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5_000);
  } finally {
    if (audioEl) {
      audioEl.pause();
      audioEl.src = "";
    }
    if (audioCtx) {
      void audioCtx.close().catch(() => {});
    }
    combinedStream.getTracks().forEach((track) => track.stop());
  }
}

async function prepareVoiceoverTrack(url: string): Promise<{
  audioCtx: AudioContext;
  audioEl: HTMLAudioElement;
  audioTrack: MediaStreamTrack | null;
  durationSec: number;
}> {
  const audioEl = new Audio(url);
  audioEl.crossOrigin = "anonymous";

  await new Promise<void>((resolve, reject) => {
    audioEl.onloadedmetadata = () => resolve();
    audioEl.onerror = () => reject(new Error("Could not load voiceover audio."));
  });

  const audioCtx = new AudioContext();
  const source = audioCtx.createMediaElementSource(audioEl);
  const destination = audioCtx.createMediaStreamDestination();
  source.connect(destination);

  return {
    audioCtx,
    audioEl,
    audioTrack: destination.stream.getAudioTracks()[0] ?? null,
    durationSec: audioEl.duration,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
