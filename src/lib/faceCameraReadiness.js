// Local-only camera readiness checks for teacher face capture.
// Everything here runs in the browser: brightness is measured from canvas
// pixels, face boxes come from the tiny face detector already used for
// recognition. No frames are uploaded and no models are loaded twice.

import { loadFaceModels } from "@/lib/faceRecognition";

// Average frame luma (0–255) required before capture is allowed.
// Raise it for dim schools, lower it for very bright outdoor light.
export const MIN_BRIGHTNESS = 60;

// The oval guide, in fractions of the frame. Must match the overlay's shape.
export const OVAL = { rx: 0.24, ry: 0.34 };
const FACE_MIN_HEIGHT = 0.3;
const FACE_MAX_HEIGHT = 0.66;
const CENTER_TOLERANCE = 0.08;
const EDGE_MARGIN = 0.02;

const BRIGHTNESS_W = 64;
const BRIGHTNESS_H = 48;

let brightnessCanvas = null;

function getBrightnessContext() {
  if (!brightnessCanvas) {
    brightnessCanvas = document.createElement("canvas");
    brightnessCanvas.width = BRIGHTNESS_W;
    brightnessCanvas.height = BRIGHTNESS_H;
  }
  return brightnessCanvas.getContext("2d", { willReadFrequently: true });
}

// Average perceived brightness of the current camera frame.
export function measureBrightness(video) {
  const ctx = getBrightnessContext();
  ctx.drawImage(video, 0, 0, BRIGHTNESS_W, BRIGHTNESS_H);
  const { data } = ctx.getImageData(0, 0, BRIGHTNESS_W, BRIGHTNESS_H);
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    total += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }
  return total / (data.length / 4);
}

function mapFaces(detections, videoWidth, videoHeight) {
  return detections.map((det) => {
    const box = det.box || det;
    const x = box.x / videoWidth;
    const y = box.y / videoHeight;
    const w = box.width / videoWidth;
    const h = box.height / videoHeight;
    // The preview is mirrored, so horizontal positions are flipped to line up
    // with what the teacher actually sees on screen.
    return { cx: 1 - (x + w / 2), cy: y + h / 2, x: 1 - x - w, y, w, h };
  });
}

export function evaluateFaceReadiness({ faces, brightness }) {
  const lightingOk = brightness >= MIN_BRIGHTNESS;
  if (!lightingOk) {
    return { status: "dark", message: "It's too dark. Move to a brighter area.", lightingOk };
  }
  if (!faces || faces.length === 0) {
    return { status: "searching", message: "Position your face inside the oval.", lightingOk };
  }
  if (faces.length > 1) {
    return { status: "multiple", message: "Only one face in the frame, please.", lightingOk };
  }

  const face = faces[0];
  if (face.h < FACE_MIN_HEIGHT) {
    return { status: "far", message: "Move a little closer.", lightingOk };
  }
  // Mirroring does not change the horizontal distance from centre, so the
  // centring check is unaffected by the flipped preview.
  if (Math.abs(face.cx - 0.5) > CENTER_TOLERANCE || Math.abs(face.cy - 0.5) > CENTER_TOLERANCE) {
    return { status: "off_center", message: "Center your face in the oval.", lightingOk };
  }
  if (face.h > FACE_MAX_HEIGHT) {
    return { status: "close", message: "Move back a little.", lightingOk };
  }
  if (
    face.x < EDGE_MARGIN ||
    face.y < EDGE_MARGIN ||
    face.x + face.w > 1 - EDGE_MARGIN ||
    face.y + face.h > 1 - EDGE_MARGIN
  ) {
    return { status: "cropped", message: "Fit your whole face inside the oval.", lightingOk };
  }

  const withinOval =
    face.x >= 0.5 - OVAL.rx &&
    face.x + face.w <= 0.5 + OVAL.rx &&
    face.y >= 0.5 - OVAL.ry &&
    face.y + face.h <= 0.5 + OVAL.ry;
  if (!withinOval) {
    return { status: "cropped", message: "Fit your whole face inside the oval.", lightingOk };
  }

  return { status: "ready", message: "Hold still…", lightingOk };
}

// One lightweight pass: brightness, then a single-face-count detection.
export async function analyzeCameraFrame(video) {
  const brightness = measureBrightness(video);
  const lighting = brightness >= MIN_BRIGHTNESS
    ? "Lighting looks good."
    : "It's too dark. Move to a brighter area.";

  // Skip detection entirely when it is too dark to capture — saves battery and
  // keeps lower-end phones responsive.
  if (brightness < MIN_BRIGHTNESS) {
    return { ...evaluateFaceReadiness({ faces: [], brightness }), face: null, lighting };
  }

  const faceapi = await import("@vladmandic/face-api");
  await loadFaceModels();
  const detections = await faceapi.detectAllFaces(
    video,
    new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 })
  );
  const faces = mapFaces(detections, video.videoWidth || 1, video.videoHeight || 1);
  const verdict = evaluateFaceReadiness({ faces, brightness });
  return { ...verdict, face: faces[0] || null, lighting };
}