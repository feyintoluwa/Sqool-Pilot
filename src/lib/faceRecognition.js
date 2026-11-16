// Browser-side face recognition adapter using @vladmandic/face-api (TensorFlow.js).
// Modular: the model can be swapped and liveness/anti-spoofing added later
// without changing the calling code.

// Model weights are loaded from CDN (one-time download, browser-cached).
// tinyFaceDetector is used for detection (small + fast), faceRecognitionNet
// produces a 128-dimensional FaceNet embedding.
// Model weights are served locally from /public/face-models (copied from the
// @vladmandic/face-api npm package). This avoids CDN availability/CORS issues.
const MODEL_URL = "/face-models";

let modelsLoaded = null; // Promise — singleton so models load once per page

export function loadFaceModels() {
  if (modelsLoaded) return modelsLoaded;
  modelsLoaded = (async () => {
    const faceapi = await import("@vladmandic/face-api");
    // face-api.js bundles TensorFlow.js and auto-selects the best backend (WebGL/WASM)
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
    ]);
  })().catch((err) => {
    // Reset the singleton so a transient failure (network, memory) can be retried
    modelsLoaded = null;
    throw err;
  });
  return modelsLoaded;
}

// Loads an image from a URL into an HTMLImageElement. Cross-origin mode is only
// requested for remote links — a data URL needs no CORS and would fail otherwise.
function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (/^https?:/i.test(url)) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image"));
    img.src = url;
  });
}

// Detects the largest face in an image/video/canvas and returns a 128-dim embedding.
// A second, more sensitive pass covers photos where the face is small or dim.
// Returns null if no face is detected.
export async function getFaceEmbedding(input) {
  const faceapi = await import("@vladmandic/face-api");
  await loadFaceModels();

  const passes = [
    new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.5 }),
    new faceapi.TinyFaceDetectorOptions({ inputSize: 512, scoreThreshold: 0.25 }),
  ];

  for (const options of passes) {
    const detection = await faceapi
      .detectSingleFace(input, options)
      .withFaceLandmarks()
      .withFaceDescriptor();
    if (detection) return Array.from(detection.descriptor); // 128 floats
  }

  return null;
}

// Generates an embedding from an image URL (used for reference photos).
export async function getEmbeddingFromUrl(url) {
  const img = await loadImage(url);
  return getFaceEmbedding(img);
}