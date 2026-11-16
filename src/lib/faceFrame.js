// Single-shot camera frame capture for face setup and clock-in.
// The frame is drawn once, at a size that is quick to upload on mobile data and
// quick for face-api to analyse, and that same canvas is then reused for the
// preview, the upload and the local descriptor — nothing is decoded twice.

// Longest edge of the stored/captured frame, in pixels.
const MAX_EDGE = 720;
const JPEG_QUALITY = 0.85;

// Draws the current video frame into `canvas`, scaled down to MAX_EDGE.
// Returns true when a frame was captured.
export function drawVideoFrame(video, canvas) {
  if (!video || !canvas || !video.videoWidth) return false;
  const scale = Math.min(1, MAX_EDGE / Math.max(video.videoWidth, video.videoHeight));
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
  return true;
}

// Preview image for the captured frame.
export function canvasPreviewUrl(canvas) {
  return canvas.toDataURL("image/jpeg", JPEG_QUALITY);
}

// JPEG blob for uploading the captured frame.
export function canvasToBlob(canvas) {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY));
}