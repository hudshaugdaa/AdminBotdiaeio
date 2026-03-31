function tlv(id: string, value: string): string {
  const len = value.length.toString().padStart(2, "0");
  return `${id}${len}${value}`;
}

function crc16ccitt(str: string): string {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if (crc & 0x8000) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function normalizeName(name: string): string {
  return name
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Z0-9 ]/g, "")
    .substring(0, 25)
    .trim();
}

export function generatePixCopiaECola(
  pixKey: string,
  amount: number,
  merchantName: string = "DIARIO DA FRANCA",
): string {
  const name = normalizeName(merchantName) || "DIARIO DA FRANCA";

  const merchantAccount = tlv("00", "br.gov.bcb.pix") + tlv("01", pixKey);
  const additionalData = tlv("05", "***");

  const payload = [
    tlv("00", "01"),
    tlv("26", merchantAccount),
    tlv("52", "0000"),
    tlv("53", "986"),
    tlv("54", amount.toFixed(2)),
    tlv("58", "BR"),
    tlv("59", name),
    tlv("60", "BRASIL"),
    tlv("62", additionalData),
    "6304",
  ].join("");

  return payload + crc16ccitt(payload);
}

export function parseAmount(value: string): number {
  const cleaned = value.replace(/[^0-9,]/g, "").replace(",", ".");
  return parseFloat(cleaned) || 0;
}
