import { useMemo } from "react";
import { qrSvg } from "@/lib/qr";

export default function QrCode({ text, size = 220 }) {
  const svg = useMemo(() => (text ? qrSvg(text, 6) : ""), [text]);
  if (!svg) return null;
  return <div className="mx-auto rounded-2xl bg-white p-2" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: svg.replace(/width="\d+" height="\d+"/, `width="${size - 16}" height="${size - 16}"`) }} />;
}
