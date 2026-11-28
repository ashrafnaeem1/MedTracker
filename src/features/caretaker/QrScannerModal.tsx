import {
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonModal,
  IonTitle,
  IonToolbar,
} from "@ionic/react";
import { cameraOutline, closeOutline, imageOutline } from "ionicons/icons";
import jsQR from "jsqr";
import { useCallback, useEffect, useRef, useState } from "react";
import { parsePairingPayload } from "../../domain/caretaker";
import { PALETTE } from "../today/palette";

interface QrScannerModalProps {
  isOpen: boolean;
  onScan: (pairingCode: string) => void;
  onDismiss: () => void;
}

export default function QrScannerModal({ isOpen, onScan, onDismiss }: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanHint, setScanHint] = useState<string>("Point camera at patient's MedTracker QR code");

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleDecodedText = useCallback(
    (rawText: string): boolean => {
      const code = parsePairingPayload(rawText);
      if (code) {
        stopCamera();
        onScan(code);
        return true;
      }
      setScanHint("QR detected, but it is not a valid MedTracker pairing code.");
      return false;
    },
    [onScan, stopCamera],
  );

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }

    let cancelled = false;

    async function startCamera() {
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
        setCameraError("Camera access is unavailable in this browser. You can upload a QR image below.");
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        setCameraError(null);
        setScanHint("Point camera at patient's MedTracker QR code");
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }

        const tick = () => {
          if (cancelled) return;
          const v = videoRef.current;
          const canvas = canvasRef.current;
          if (v && canvas && v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth > 0) {
            canvas.width = v.videoWidth;
            canvas.height = v.videoHeight;
            const ctx = canvas.getContext("2d", { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
              const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const qrResult = jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: "attemptBoth",
              });
              if (qrResult?.data) {
                if (handleDecodedText(qrResult.data)) {
                  return;
                }
              }
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };

        rafRef.current = requestAnimationFrame(tick);
      } catch (err) {
        if (!cancelled) {
          const message =
            err instanceof Error && err.name === "NotAllowedError"
              ? "Camera permission was denied. Allow camera access or upload a QR image below."
              : "Could not start camera. You can upload a QR screenshot/image below.";
          setCameraError(message);
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [isOpen, handleDecodedText, stopCamera]);

  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const qrResult = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: "attemptBoth",
      });
      if (qrResult?.data) {
        if (!handleDecodedText(qrResult.data)) {
          setCameraError("The selected image does not contain a MedTracker pairing QR code.");
        }
      } else {
        setCameraError("No QR code found in the selected image.");
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setCameraError("Could not read the selected image.");
    };
    img.src = url;
    e.target.value = "";
  }

  return (
    <IonModal
      isOpen={isOpen}
      onDidDismiss={() => {
        setCameraError(null);
        setScanHint("Point camera at patient's MedTracker QR code");
        onDismiss();
      }}
    >
      <IonHeader>
        <IonToolbar>
          <IonTitle>Scan Patient QR</IonTitle>
          <IonButton slot="end" fill="clear" onClick={onDismiss}>
            <IonIcon icon={closeOutline} slot="icon-only" />
          </IonButton>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <div
          style={{
            padding: 20,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 16,
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 360,
              aspectRatio: "1 / 1",
              borderRadius: 20,
              overflow: "hidden",
              background: "#0f172a",
              position: "relative",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              border: "2px solid var(--app-border)",
            }}
          >
            {cameraError ? (
              <div style={{ padding: 24, textAlign: "center", color: "#e2e8f0" }}>
                <IonIcon icon={cameraOutline} style={{ fontSize: 48, marginBottom: 12, opacity: 0.7 }} />
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.4 }}>{cameraError}</p>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
                <div
                  style={{
                    position: "absolute",
                    inset: "18%",
                    border: "3px solid rgba(56, 189, 248, 0.9)",
                    borderRadius: 16,
                    boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.35)",
                    pointerEvents: "none",
                  }}
                />
              </>
            )}
          </div>

          <canvas ref={canvasRef} style={{ display: "none" }} />

          <p style={{ margin: 0, fontSize: 14, color: PALETTE.mutedText, textAlign: "center" }}>
            {scanHint}
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={handleImageUpload}
          />

          <IonButton
            fill="outline"
            expand="block"
            style={{ width: "100%", maxWidth: 360 }}
            onClick={() => fileInputRef.current?.click()}
          >
            <IonIcon slot="start" icon={imageOutline} />
            Scan from QR Image
          </IonButton>
        </div>
      </IonContent>
    </IonModal>
  );
}
