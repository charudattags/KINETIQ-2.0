import type { EngineError } from '../sdk/types';

export function mapCameraError(err: unknown): EngineError {
  if (err instanceof Error) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return {
        code: 'CAMERA_DENIED',
        title: 'Camera permission denied',
        message: 'Camera access was blocked. Allow camera permission in browser settings, or test with a recorded clip.',
        recoverable: true,
        action: 'Retry permission',
      };
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError' || err.name === 'OverconstrainedError') {
      return {
        code: 'NO_CAMERA',
        title: 'No camera detected',
        message: 'No usable camera was found on this device. Connect a webcam or load a recorded landmark clip in TestLab.',
        recoverable: true,
        action: 'Retry detection',
      };
    }
    if (err.name === 'NotReadableError' || err.name === 'TrackStartError' || err.name === 'AbortError') {
      return {
        code: 'CAMERA_BUSY',
        title: 'Camera is busy',
        message: 'Another application or browser tab is using the camera. Close the other stream and try again.',
        recoverable: true,
        action: 'Retry camera',
      };
    }
    return {
      code: 'CAMERA_BUSY',
      title: 'Camera could not start',
      message: err.message || 'Unable to start the video stream.',
      recoverable: true,
      action: 'Retry camera',
    };
  }
  return {
    code: 'CAMERA_BUSY',
    title: 'Camera could not start',
    message: 'Unable to start the video stream.',
    recoverable: true,
    action: 'Retry camera',
  };
}

export async function openCamera(
  video: HTMLVideoElement,
): Promise<{ stream?: MediaStream; error?: EngineError }> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return {
      error: {
        code: 'CAMERA_UNSUPPORTED',
        title: 'Camera API unavailable',
        message: 'This browser context does not expose camera access (HTTPS or localhost required).',
        recoverable: false,
        action: 'Open TestLab',
      },
    };
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
      audio: false,
    });
    video.srcObject = stream;
    video.muted = true;
    await video.play().catch(() => undefined);
    return { stream };
  } catch (err) {
    return { error: mapCameraError(err) };
  }
}

export function stopCamera(stream: MediaStream | null, video?: HTMLVideoElement | null): void {
  stream?.getTracks().forEach((t) => t.stop());
  if (video) video.srcObject = null;
}
