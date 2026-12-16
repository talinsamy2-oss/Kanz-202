import React, { useMemo } from 'react';
import { BarcodeFormat, EncodeHintType, QRCodeWriter } from '@zxing/library';
import { encodePinQrPayload, type PinQrKind } from '../utils/fulfillmentEnhancements';

interface QrPinBadgeProps {
  kind: PinQrKind;
  trackingCode: string;
  pin: string;
  size?: number;
  label?: string;
}

export const QrPinBadge: React.FC<QrPinBadgeProps> = ({
  kind,
  trackingCode,
  pin,
  size = 84,
  label,
}) => {
  const payload = useMemo(
    () => encodePinQrPayload(kind, trackingCode, pin),
    [kind, trackingCode, pin]
  );

  const cells = useMemo(() => {
    if (!payload) return null;
    try {
      const writer = new QRCodeWriter();
      const hints = new Map([[EncodeHintType.MARGIN, 1]]);
      const matrix = writer.encode(payload, BarcodeFormat.QR_CODE, 0, 0, hints);
      const width = matrix.getWidth();
      const height = matrix.getHeight();
      const rects: { x: number; y: number }[] = [];
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (matrix.get(x, y)) {
            rects.push({ x, y });
          }
        }
      }
      return { width, height, rects };
    } catch {
      return null;
    }
  }, [payload]);

  if (!cells) return null;

  return (
    <div
      data-testid={`qr-pin-badge-${kind}`}
      className="inline-flex flex-col items-center gap-1 p-1.5 bg-white rounded-lg border border-[#E2DFD7] shrink-0"
      title={label || `رمز QR للتحقق (${trackingCode})`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${cells.width} ${cells.height}`}
        shapeRendering="crispEdges"
        role="img"
        aria-label={label || `رمز QR للطلب ${trackingCode}`}
      >
        <rect width={cells.width} height={cells.height} fill="#FFFFFF" />
        {cells.rects.map((r) => (
          <rect
            key={`${r.x}-${r.y}`}
            x={r.x}
            y={r.y}
            width={1}
            height={1}
            fill="#121619"
          />
        ))}
      </svg>
      <span className="text-[9px] font-bold text-[#4B5563]">
        امسح QR للتأكيد
      </span>
    </div>
  );
};
