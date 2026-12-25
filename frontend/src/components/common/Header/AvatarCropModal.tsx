import React, { useEffect, useRef, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { ZoomIn, ZoomOut, Move } from 'lucide-react';

interface AvatarCropModalProps {
  file: File | null;
  isOpen: boolean;
  isUploading: boolean;
  onClose: () => void;
  onConfirm: (croppedFile: File) => Promise<void>;
}

const CROP_VIEW_SIZE = 240;
const OUTPUT_SIZE = 256;

export const AvatarCropModal: React.FC<AvatarCropModalProps> = ({
  file,
  isOpen,
  isUploading,
  onClose,
  onConfirm,
}) => {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imgSize, setImgSize] = useState<{ width: number; height: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; origX: number; origY: number }>({
    x: 0,
    y: 0,
    origX: 0,
    origY: 0,
  });

  useEffect(() => {
    if (!file || !isOpen) {
      setImageUrl(null);
      setImgSize(null);
      return;
    }

    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setZoom(1);
    setOffset({ x: 0, y: 0 });

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file, isOpen]);

  const baseScale = imgSize
    ? Math.max(CROP_VIEW_SIZE / imgSize.width, CROP_VIEW_SIZE / imgSize.height)
    : 1;
  const effectiveScale = baseScale * zoom;

  const clampOffset = (x: number, y: number, scale: number) => {
    if (!imgSize) return { x: 0, y: 0 };
    const maxX = Math.max(0, (imgSize.width * scale - CROP_VIEW_SIZE) / 2);
    const maxY = Math.max(0, (imgSize.height * scale - CROP_VIEW_SIZE) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, x)),
      y: Math.min(maxY, Math.max(-maxY, y)),
    };
  };

  const handleZoomChange = (nextZoom: number) => {
    const clampedZoom = Math.min(3, Math.max(1, nextZoom));
    const nextScale = baseScale * clampedZoom;
    setZoom(clampedZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, nextScale));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset(clampOffset(dragStartRef.current.origX + dx, dragStartRef.current.origY + dy, effectiveScale));
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  const handleConfirm = async () => {
    const img = imgRef.current;
    if (!img || !imgSize) return;

    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const ratio = OUTPUT_SIZE / CROP_VIEW_SIZE;
    const drawWidth = imgSize.width * effectiveScale * ratio;
    const drawHeight = imgSize.height * effectiveScale * ratio;
    const drawX = OUTPUT_SIZE / 2 + offset.x * ratio - drawWidth / 2;
    const drawY = OUTPUT_SIZE / 2 + offset.y * ratio - drawHeight / 2;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, drawX, drawY, drawWidth, drawHeight);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (!blob) return;

    const croppedFile = new File([blob], 'avatar.png', { type: 'image/png' });
    await onConfirm(croppedFile);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Crop & Resize Profile Picture"
      maxWidth="sm"
    >
      <div className="space-y-4">
        <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <Move className="w-3.5 h-3.5 shrink-0" />
          <span>Drag to reposition and zoom. Image is resized to 256×256 px before upload.</span>
        </p>

        {/* Circular Crop Viewport */}
        <div className="flex justify-center">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ width: CROP_VIEW_SIZE, height: CROP_VIEW_SIZE }}
            className="relative overflow-hidden rounded-full border-2 border-brand-500 bg-slate-900 select-none touch-none cursor-grab active:cursor-grabbing shadow-inner"
          >
            {imageUrl && (
              <img
                ref={imgRef}
                src={imageUrl}
                alt="Avatar crop preview"
                draggable={false}
                onLoad={(e) => {
                  const target = e.currentTarget;
                  setImgSize({ width: target.naturalWidth, height: target.naturalHeight });
                }}
                style={{
                  width: imgSize ? imgSize.width * effectiveScale : 'auto',
                  height: imgSize ? imgSize.height * effectiveScale : 'auto',
                  maxWidth: 'none',
                  transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px)`,
                }}
                className="absolute left-1/2 top-1/2 pointer-events-none"
              />
            )}
          </div>
        </div>

        {/* Zoom Slider */}
        <div className="flex items-center gap-3 px-2">
          <ZoomOut className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={zoom}
            onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
            className="w-full accent-brand-600 cursor-pointer"
            aria-label="Zoom avatar"
          />
          <ZoomIn className="w-4 h-4 text-slate-400 shrink-0" />
          <span className="text-[11px] font-mono text-slate-500 w-10 text-right">
            {zoom.toFixed(1)}×
          </span>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={isUploading}>
            Cancel
          </Button>
          <Button size="sm" onClick={handleConfirm} isLoading={isUploading} disabled={!imgSize}>
            Save & Upload
          </Button>
        </div>
      </div>
    </Modal>
  );
};
