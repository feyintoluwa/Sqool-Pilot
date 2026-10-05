// Browser-side face recognition adapter using @vladmandic/face-api (TensorFlow.js).
// Modular: the model can be swapped and liveness/anti-spoofing added later
// without changing the calling code.

// Model weights are loaded from CDN (one-time download, browser-cached).
// tinyFaceDetector is used for detection (small + fast), faceRecognitionNet
// produces a 128-dimensional FaceNet embedding.
const MODEL_URL = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.14/weights";

let modelsLoaded = null; // Promise — singleton so models load once per page

export function loadFaceModels() {
  if (modelsLoaded) return modelsLoaded;
  modelsLoaded = (async () => {
    const faceapi = await import("@vladmandic/face-api");
    // Use TensorFlow.js WebGL backend for GPU acceleration when available
    const tf = await import("@vladmandic/face-api/node_modules/@tensorflow/tfjs");
    await tf.setBackend("webgl").catch(() => {});
    await tf.ready();

    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
    ]);
  })();
  return modelsLoaded;
}

// Loads an image from a URL into an HTMLImageElement (crossOrigin needed for canvas).
function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image"));
    img.src = url;
  });
}

// Detects the largest face in an image and returns its 128-dim embedding.
// Returns null if no face is detected.
export async function getFaceEmbedding(input) {
  const faceapi = await import("@vladmandic/face-api");
  await loadFaceModels();

  // input can be an HTMLImageElement, HTMLVideoElement, or HTMLCanvasElement
  const detection = await faceapi
    .detectSingleFace(input, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 }))
    .withFaceLandmarks()
    .withFaceDescriptor();

  if (!detection) return null;
  return Array.from(detection.descriptor); // 128 floats
}

// Generates an embedding from an image URL (used for reference photos).
export async function getEmbeddingFromUrl(url) {
  const img = await loadImage(url);
  return getFaceEmbedding(img);
}

// Generates an embedding from a video frame or canvas (used for live selfies).
export async function getEmbeddingFromVideo(video) {
  return getFaceEmbedding(video);
}

export async function getEmbeddingFromCanvas(canvas) {
  return getFaceEmbedding(canvas);
}