import QRCode from "qrcode";
import { useMemo } from "react";

interface QrCodeProps {
  value: string;
  size?: number;
  fgColor?: string;
  bgColor?: string;
}

export default function QrCode({
  value,
  size = 220,
  fgColor = "#0f172a",
  bgColor = "#ffffff",
}: QrCodeProps) {
  const { modules, moduleCount } = useMemo(() => {
    const qr = QRCode.create(value || "CARE-000000", {
      errorCorrectionLevel: "M",
    });
    const count = qr.modules.size;
    const grid: boolean[][] = [];
    for (let r = 0; r < count; r++) {
      const row: boolean[] = [];
      for (let c = 0; c < count; c++) {
        row.push(Boolean(qr.modules.get(r, c)));
      }
      grid.push(row);
    }
    return { modules: grid, moduleCount: count };
  }, [value]);

  const quietZone = 2;
  const totalModules = moduleCount + quietZone * 2;
  const cellSize = size / totalModules;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={`QR code for ${value}`}
      style={{
        borderRadius: 12,
        background: bgColor,
        boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
        display: "block",
      }}
    >
      <rect width={size} height={size} fill={bgColor} />
      {modules.map((row, r) =>
        row.map((dark, c) => {
          if (!dark) return null;
          return (
            <rect
              key={`${r}-${c}`}
              x={(c + quietZone) * cellSize}
              y={(r + quietZone) * cellSize}
              width={cellSize + 0.35}
              height={cellSize + 0.35}
              fill={fgColor}
            />
          );
        }),
      )}
    </svg>
  );
}
