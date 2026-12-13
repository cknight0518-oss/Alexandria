import nodemailer from "nodemailer";

export class MailDeliveryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MailDeliveryError";
  }
}

export interface EpubAttachment {
  filename: string;
  buffer: Buffer;
  title: string;
}

export async function sendEpubsToKindle(params: {
  to: string;
  attachments: EpubAttachment[];
}): Promise<void> {
  const host = process.env.SMTP_HOST;
  const portRaw = process.env.SMTP_PORT;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || user;

  if (!host || !portRaw || !user || !pass || !from) {
    throw new MailDeliveryError(
      "SMTP relay is not configured on the server."
    );
  }

  const port = Number.parseInt(portRaw, 10);
  if (!Number.isFinite(port) || port <= 0) {
    throw new MailDeliveryError("Invalid SMTP_PORT configuration.");
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: {
      user: user.trim(),
      pass: pass.replace(/\s+/g, ""),
    },
  });

  const subject =
    params.attachments.length === 1
      ? `Alexandria: ${params.attachments[0].title}`
      : `Alexandria: ${params.attachments.length} Standard Ebooks`;

  try {
    await transporter.sendMail({
      from,
      to: params.to,
      subject,
      text: "Delivered via Alexandria from Standard Ebooks.",
      attachments: params.attachments.map((item) => ({
        filename: item.filename,
        content: item.buffer,
        contentType: item.filename.toLowerCase().endsWith(".pdf")
          ? "application/pdf"
          : "application/epub+zip",
      })),
    });
  } catch (err) {
    console.error("[mailer] SMTP sendMail failed:", err);
    throw new MailDeliveryError(
      "Kindle email delivery failed. Please verify your Kindle address and try again."
    );
  }
}
