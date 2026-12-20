import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { db } from "../utils/db.js";
import { HttpError } from "../utils/errors.js";

export interface AuthRequest extends Request {
  auth?: { userId: string; role: "USER" | "ADMIN" | "SUPER_ADMIN" };
}

export function requireAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token) return next(new HttpError(401, "Please sign in to continue."));
  try {
    void authenticate(token).then((user) => {
      req.auth = user;
      next();
    }).catch(next);
  } catch {
    next(new HttpError(401, "Your session has expired. Please sign in again."));
  }
}

export function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token) { next(); return; }
  if (!process.env.JWT_SECRET) { next(new Error("JWT_SECRET is not configured.")); return; }
  void authenticate(token).then((user) => {
    req.auth = user;
    next();
  }).catch(next);
}

async function authenticate(token: string): Promise<NonNullable<AuthRequest["auth"]>> {
  if (!process.env.JWT_SECRET) throw new HttpError(500, "Authentication is not configured.");
  let claims: string | jwt.JwtPayload;
  try {
    claims = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    throw new HttpError(401, "Your session has expired. Please sign in again.");
  }
  if (!claims || typeof claims === "string" || typeof claims.userId !== "string") {
    throw new HttpError(401, "Your session is invalid. Please sign in again.");
  }
  const user = await db.user.findUnique({
    where: { id: claims.userId },
    select: { id: true, emailVerifiedAt: true, role: { select: { name: true } } },
  });
  if (!user || !user.emailVerifiedAt) throw new HttpError(401, "Your session is no longer active. Please sign in again.");
  if (!["USER", "ADMIN", "SUPER_ADMIN"].includes(user.role.name)) throw new HttpError(403, "The account has no assigned role.");
  return { userId: user.id, role: user.role.name as NonNullable<AuthRequest["auth"]>["role"] };
}

export function requireAdmin(req: AuthRequest, _res: Response, next: NextFunction) {
  if (!req.auth || !["ADMIN", "SUPER_ADMIN"].includes(req.auth.role)) {
    return next(new HttpError(403, "Administrator access is required."));
  }
  next();
}
