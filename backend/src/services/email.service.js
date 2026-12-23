import nodemailer from "nodemailer";
import env from "../config/env.js";

function assertSmtpConfigured() {
  if (!env.SMTP_HOST || !env.SMTP_FROM) {
    const error = new Error("Email delivery is not configured.");
    error.code = "SMTP_NOT_CONFIGURED";
    throw error;
  }
}

async function sendPasswordResetCode(to, code) {
  assertSmtpConfigured();
  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE || env.SMTP_PORT === 465,
    ...(env.SMTP_USER && env.SMTP_PASSWORD
      ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } }
      : {}),
  });
  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject: "Your Zohntronics password reset code",
    text: `Your password reset code is ${code}. It expires in 10 minutes. If you did not request this, you can ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;color:#202124;line-height:1.6"><h2>Password reset</h2><p>Use this one-time code to reset your Zohntronics password:</p><p style="font-size:28px;font-weight:700;letter-spacing:8px;color:#b5121b">${code}</p><p>This code expires in 10 minutes. If you did not request this, you can ignore this email.</p></div>`,
  });
}

export { assertSmtpConfigured, sendPasswordResetCode };
