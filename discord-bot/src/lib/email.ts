import { ImapFlow } from "imapflow";
import { parseAmount } from "./pix.js";

export async function checkPixPayment(
  email: string,
  password: string,
  queueValue: string,
  playerName: string,
): Promise<{ found: boolean }> {
  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user: email, pass: password },
    logger: false,
    tls: { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");

    try {
      // Busca apenas e-mails de hoje no horário de Brasília (UTC-3)
      const now = new Date();
      const brazilTime = new Date(now.getTime() - 3 * 60 * 60 * 1000);
      const since = new Date(Date.UTC(
        brazilTime.getUTCFullYear(),
        brazilTime.getUTCMonth(),
        brazilTime.getUTCDate(),
        3, 0, 0, 0, // 03:00 UTC = 00:00 BRT (meia-noite no Brasil)
      ));
      const amountNum = parseAmount(queueValue);
      const amountDot = amountNum.toFixed(2);
      const amountComma = amountDot.replace(".", ",");
      const nameParts = playerName
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .split(/\s+/)
        .filter((w) => w.length > 2);

      for await (const msg of client.fetch({ since }, { source: true })) {
        const body = msg.source?.toString("utf8") ?? "";
        const bodyLower = body
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");

        const hasAmount =
          bodyLower.includes(amountDot) || bodyLower.includes(amountComma);
        const hasName = nameParts.length > 0 && nameParts.some((part) => bodyLower.includes(part));

        if (hasAmount && hasName) {
          return { found: true };
        }
      }
    } finally {
      lock.release();
    }

    await client.logout();
    return { found: false };
  } catch (err) {
    try {
      await client.logout();
    } catch {}
    throw err;
  }
}
