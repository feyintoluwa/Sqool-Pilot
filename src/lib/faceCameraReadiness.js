// Local-only camera readiness checks for teacher face capture.
// Everything here runs in the browser: brightness is measured from canvas
// pixels, face boxes come from the tiny face detector already used for
// recognition. No frames are uploaded and no models are loaded twice.

import { loadFaceModels } from "@/lib/faceRecognition";

// Average frame luma (0–255) required before capture is allowed.
// Raise it for dim schools, lower it for very bright outdoor light.
export const MIN_BRIGHTNESS = 60;

// The oval guide as the teacher sees it: 58% width by 78% height of the
// preview, centred. Every measurement below is in those same preview
// fractions, so "inside the oval" on screen is exactly what is checked.
export const OVAL = { rx: 0.29, ry: 0.39 };
const FACE_MIN_HEIGHT = 0.24;
const FACE_MAX_HEIGHT = 0.82;
// How far the face box may spill past the oval before it is called cropped.
const OVAL_SLACK = 0.06;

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

// Converts detection boxes (in video pixels) into fractions of the preview the
// teacher is looking at. The preview uses object-cover, so the video is scaled
// up and cropped to fill it — without undoing that crop a centred face can read
// as off-centre and a face that fits the oval can read as too large.
function mapFaces(detections, video) {
  const vw = video.videoWidth || 1;
  const vh = video.videoHeight || 1;
  const dw = video.clientWidth || vw;
  const dh = video.clientHeight || vh;
  const scale = Math.max(dw / vw, dh / vh); // object-cover
  const visW = dw / scale; // visible part of the video, in video pixels
  const visH = dh / scale;
  const offX = (vw - visW) / 2;
  const offY = (vh - visH) / 2;

  return detections.map((det) => {
    const box = det.box || det;
    const x = (box.x - offX) / visW;
    const y = (box.y - offY) / visH;
    const w = box.width / visW;
    const h = box.height / visH;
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

  // The face has to sit inside the ellipse that is drawn on screen. Mirroring
  // does not change the distance from centre, so this is unaffected by the
  // flipped preview.
  const ox = (face.cx - 0.5) / OVAL.rx;
  const oy = (face.cy - 0.5) / OVAL.ry;
  if (ox * ox + oy * oy > 0.85) {
    return { status: "off_center", message: "Center your face in the oval.", lightingOk };
  }
  if (face.h < FACE_MIN_HEIGHT) {
    return { status: "far", message: "Move a little closer.", lightingOk };
  }
  if (face.h > FACE_MAX_HEIGHT) {
    return { status: "close", message: "Move back a little.", lightingOk };
  }
  if (
    face.x < 0.5 - OVAL.rx - OVAL_SLACK ||
    face.y < 0.5 - OVAL.ry - OVAL_SLACK ||
    face.x + face.w > 0.5 + OVAL.rx + OVAL_SLACK ||
    face.y + face.h > 0.5 + OVAL.ry + OVAL_SLACK
  ) {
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
  // A larger input and a lower score threshold: phone front cameras hand back
  // small, soft faces that the cheapest pass misses entirely, which left the
  // guide stuck on "position your face inside the oval" while a face was
  // clearly there.
  const detections = await faceapi.detectAllFaces(
    video,
    new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.35 })
  );
  const faces = mapFaces(detections, video);
  const verdict = evaluateFaceReadiness({ faces, brightness });
  return { ...verdict, face: faces[0] || null, lighting };
}