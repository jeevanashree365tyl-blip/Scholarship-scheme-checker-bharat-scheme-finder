import nodemailer from "nodemailer";

export async function sendAccountEmail(to: string, subject: string, text: string) {
  if (!process.env.SMTP_HOST || !process.env.SMTP_FROM) {
    throw new Error("Email delivery is not configured. Set SMTP_HOST and SMTP_FROM.");
  }
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER ? {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD,
    } : undefined,
  });
  await transporter.sendMail({ from: process.env.SMTP_FROM, to, subject, text });
}
