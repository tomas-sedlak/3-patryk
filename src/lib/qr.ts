import QRCode from "qrcode";

export async function qrDataUrl(value: string, size = 280) {
  return QRCode.toDataURL(value, {
    width: size,
    margin: 1,
    color: { dark: "#0B1F1A", light: "#FFFFFF" },
    errorCorrectionLevel: "M",
  });
}
