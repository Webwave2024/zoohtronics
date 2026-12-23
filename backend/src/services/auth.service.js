import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import prisma from "../config/prisma.js";
import AppError from "../utils/app-error.js";
import { getJwtSecret } from "../middleware/authenticate.js";
import { assertSmtpConfigured, sendPasswordResetCode } from "./email.service.js";

const RESET_CODE_LIFETIME_MS = 10 * 60 * 1000;
const RESET_CODE_MAX_ATTEMPTS = 5;
const RESET_CODE_RESPONSE = "If an account exists for that email, a verification code has been sent.";

function hashResetCode(code) {
  return createHmac("sha256", getJwtSecret()).update(`password-reset:${code}`).digest("hex");
}

function safeHashEqual(left, right) {
  const leftBuffer = Buffer.from(left || "", "hex");
  const rightBuffer = Buffer.from(right || "", "hex");
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

async function requestPasswordReset(email) {
  assertSmtpConfigured();
  const user = await prisma.user.findUnique({
    where: { email: email.trim().toLowerCase() },
    select: { id: true, status: true },
  });
  if (!user || user.status !== "ACTIVE") return { message: RESET_CODE_RESPONSE };

  const recentCode = await prisma.passwordResetOtp.findFirst({
    where: { userId: user.id, createdAt: { gt: new Date(Date.now() - 60_000) } },
    select: { id: true },
  });
  if (recentCode) return { message: RESET_CODE_RESPONSE };

  const code = String(randomInt(100000, 1000000));
  const reset = await prisma.$transaction(async (tx) => {
    await tx.passwordResetOtp.deleteMany({ where: { userId: user.id } });
    return tx.passwordResetOtp.create({
      data: {
        userId: user.id,
        codeHash: hashResetCode(code),
        expiresAt: new Date(Date.now() + RESET_CODE_LIFETIME_MS),
      },
      select: { id: true },
    });
  });

  try {
    await sendPasswordResetCode(email.trim().toLowerCase(), code);
  } catch (error) {
    await prisma.passwordResetOtp.deleteMany({ where: { id: reset.id, consumedAt: null } });
    if (error.code === "SMTP_NOT_CONFIGURED") throw new AppError(503, "Password reset email is not configured yet.");
    console.error("Password reset email delivery failed.", { code: error.code || "SMTP_SEND_FAILED" });
    throw new AppError(503, "We couldn't send the reset email right now. Please try again later.");
  }
  return { message: RESET_CODE_RESPONSE };
}

async function resetPasswordWithCode({ email, code, newPassword }) {
  const user = await prisma.user.findUnique({
    where: { email: email.trim().toLowerCase() },
    select: { id: true },
  });
  const reset = user && await prisma.passwordResetOtp.findFirst({
    where: { userId: user.id, consumedAt: null, expiresAt: { gt: new Date() }, attempts: { lt: RESET_CODE_MAX_ATTEMPTS } },
    orderBy: { createdAt: "desc" },
  });
  if (!reset || !safeHashEqual(reset.codeHash, hashResetCode(code))) {
    if (reset) {
      await prisma.passwordResetOtp.updateMany({
        where: { id: reset.id, consumedAt: null, attempts: { lt: RESET_CODE_MAX_ATTEMPTS } },
        data: { attempts: { increment: 1 } },
      });
    }
    throw new AppError(400, "The code is invalid or expired. Request a new code and try again.");
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  const now = new Date();
  const changed = await prisma.$transaction(async (tx) => {
    const consumed = await tx.passwordResetOtp.updateMany({
      where: { id: reset.id, consumedAt: null, expiresAt: { gt: now }, attempts: { lt: RESET_CODE_MAX_ATTEMPTS } },
      data: { consumedAt: now },
    });
    if (consumed.count !== 1) return false;
    await tx.user.update({ where: { id: user.id }, data: { passwordHash, tokenVersion: { increment: 1 } } });
    return true;
  });
  if (!changed) throw new AppError(400, "The code is invalid or expired. Request a new code and try again.");
  return { message: "Password reset successfully. You can now sign in with your new password." };
}

function createToken(user) {
  return jwt.sign(
    { sub: user.id, ver: user.tokenVersion },
    getJwtSecret(),
    { expiresIn: "7d", algorithm: "HS256" },
  );
}

async function register(data) {
  const passwordHash = await bcrypt.hash(data.password, 12);
  const user = await prisma.user.create({
    data: {
      email: data.email.trim().toLowerCase(),
      passwordHash,
      firstName: data.firstName,
      lastName: data.lastName,
      phone: data.phone,
    },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      phone: true,
      role: true,
      tokenVersion: true,
      createdAt: true,
    },
  });

  const { tokenVersion, ...publicUser } = user;
  return { user: publicUser, token: createToken(user) };
}

async function login({ email, password }) {
  const userWithPassword = await prisma.user.findUnique({
    where: { email: email.trim().toLowerCase() },
  });

  if (
    !userWithPassword ||
    userWithPassword.status !== "ACTIVE" ||
    !(await bcrypt.compare(password, userWithPassword.passwordHash))
  ) {
    throw new AppError(401, "Email or password is incorrect.");
  }

  const { passwordHash, tokenVersion, ...user } = userWithPassword;
  return {
    user,
    token: createToken({ ...user, tokenVersion }),
  };
}

async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, passwordHash: true },
  });
  if (!user) throw new AppError(404, "User not found.");
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw new AppError(400, "Current password is incorrect.");
  }
  if (currentPassword === newPassword) {
    throw new AppError(400, "New password must differ from the current password.");
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash, tokenVersion: { increment: 1 } },
  });
  return { message: "Password updated. Sign in again on your other devices." };
}

export { register, login, changePassword, requestPasswordReset, resetPasswordWithCode };
