import { Router } from "express";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { db } from "../utils/db.js";
import { HttpError } from "../utils/errors.js";
import { sendAccountEmail } from "../utils/email.js";

export const authRouter = Router();
const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  mobile: z.string().trim().regex(/^\+?[0-9\s()-]{8,20}$/),
  password: z.string().min(10).max(100),
  stateId: z.string().min(1),
  districtId: z.string().min(1),
});

authRouter.post("/register", async (req, res, next) => {
  let createdUserId: string | undefined;
  try {
    const data = registerSchema.parse(req.body);
    if (!process.env.SMTP_HOST || !process.env.SMTP_FROM) {
      throw new HttpError(503, "Email delivery is not configured. The site administrator must configure email before registration.");
    }
    const district = await db.district.findFirst({ where: { id: data.districtId, stateId: data.stateId } });
    if (!district) throw new HttpError(400, "Choose a district that belongs to the selected state.");
    const passwordHash = await bcrypt.hash(data.password, 12);
    const { stateId, districtId, ...userData } = data;
    const user = await db.user.create({
      data: {
        ...userData,
        passwordHash,
        role: { connect: { name: "USER" } },
        profile: { create: { stateId, districtId } },
      },
      select: { id: true, email: true },
    });
    createdUserId = user.id;
    const rawToken = crypto.randomBytes(32).toString("hex");
    await db.verificationToken.create({
      data: {
        userId: user.id,
        tokenHash: crypto.createHash("sha256").update(rawToken).digest("hex"),
        purpose: "EMAIL_VERIFICATION",
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });
    const url = `${process.env.APP_BASE_URL ?? "http://localhost:5173"}/verify-email?token=${rawToken}`;
    await sendAccountEmail(user.email, "Verify your Bharat Scheme Finder email", `Verify your email: ${url}`);
    res.status(201).json({ message: "Account created. Check your email to verify it." });
  } catch (error) {
    if (error instanceof z.ZodError) return next(new HttpError(400, error.issues[0]?.message ?? "Invalid registration details."));
    if (createdUserId) {
      await db.user.delete({ where: { id: createdUserId } }).catch((cleanupError: unknown) => {
        console.error("Could not clean up an account after email delivery failed.", cleanupError);
      });
      if (!(error instanceof HttpError)) return next(new HttpError(503, "Could not send verification email. Please try again later."));
    }
    next(error);
  }
});

authRouter.post("/verify-email", async (req, res, next) => {
  try {
    const token = z.string().min(32).parse(req.body.token);
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const record = await db.verificationToken.findUnique({ where: { tokenHash } });
    if (!record || record.purpose !== "EMAIL_VERIFICATION" || record.expiresAt < new Date()) {
      throw new HttpError(400, "This verification link is invalid or expired.");
    }
    await db.$transaction([
      db.user.update({ where: { id: record.userId }, data: { emailVerifiedAt: new Date() } }),
      db.verificationToken.delete({ where: { id: record.id } }),
    ]);
    res.json({ message: "Email verified. You can now sign in." });
  } catch (error) {
    if (error instanceof z.ZodError) return next(new HttpError(400, "A verification token is required."));
    next(error);
  }
});

authRouter.post("/login", async (req, res, next) => {
  try {
    const { identifier, password } = z.object({
      identifier: z.string().trim().min(3),
      password: z.string().min(1),
    }).parse(req.body);
    const user = await db.user.findFirst({
      where: { OR: [{ email: identifier.toLowerCase() }, { mobile: identifier }] },
      include: { role: true },
    });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new HttpError(401, "The email/mobile number or password is incorrect.");
    }
    if (!user.emailVerifiedAt) throw new HttpError(403, "Please verify your email before signing in.");
    if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is not configured.");
    const token = jwt.sign({ userId: user.id, role: user.role.name }, process.env.JWT_SECRET, { expiresIn: "12h" });
    res.json({ token, user: { id: user.id, fullName: user.fullName, role: user.role.name } });
  } catch (error) {
    if (error instanceof z.ZodError) return next(new HttpError(400, "Enter your email/mobile and password."));
    next(error);
  }
});

authRouter.post("/forgot-password", async (req, res, next) => {
  try {
    const email = z.string().email().parse(req.body.email).toLowerCase();
    const user = await db.user.findUnique({ where: { email } });
    if (user) {
      const rawToken = crypto.randomBytes(32).toString("hex");
      await db.verificationToken.create({
        data: {
          userId: user.id,
          tokenHash: crypto.createHash("sha256").update(rawToken).digest("hex"),
          purpose: "PASSWORD_RESET",
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });
      const url = `${process.env.APP_BASE_URL ?? "http://localhost:5173"}/reset-password?token=${rawToken}`;
      await sendAccountEmail(user.email, "Reset your Bharat Scheme Finder password", `Reset your password: ${url}`);
    }
    res.json({ message: "If the email is registered, password-reset instructions have been sent." });
  } catch (error) {
    if (error instanceof z.ZodError) return next(new HttpError(400, "Enter a valid email address."));
    next(error);
  }
});

authRouter.post("/reset-password", async (req, res, next) => {
  try {
    const { token, password } = z.object({ token: z.string().min(32), password: z.string().min(10).max(100) }).parse(req.body);
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const record = await db.verificationToken.findUnique({ where: { tokenHash } });
    if (!record || record.purpose !== "PASSWORD_RESET" || record.expiresAt < new Date()) {
      throw new HttpError(400, "This password-reset link is invalid or expired.");
    }
    const passwordHash = await bcrypt.hash(password, 12);
    await db.$transaction([
      db.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      db.verificationToken.delete({ where: { id: record.id } }),
    ]);
    res.json({ message: "Password updated. You can now sign in." });
  } catch (error) {
    if (error instanceof z.ZodError) return next(new HttpError(400, "Provide a valid reset link and a password of at least 10 characters."));
    next(error);
  }
});
