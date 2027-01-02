import { useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

export default function PhotoZoom({ src, alt }) {
  const [open, setOpen] = useState(false);
  if (!src) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="overflow-hidden rounded-2xl border" aria-label={`放大${alt}`}>
        <img src={src} alt={alt} className="h-32 w-full object-cover" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl p-2">
          <DialogTitle className="sr-only">{alt}</DialogTitle>
          <img src={src} alt={alt} className="max-h-[80vh] w-full touch-pinch-zoom object-contain" />
        </DialogContent>
      </Dialog>
    </>
  );
}
