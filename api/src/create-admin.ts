import "dotenv/config";
import bcrypt from "bcryptjs";
import { db } from "./utils/db.js";

const fullName = process.env.ADMIN_NAME?.trim();
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const mobile = process.env.ADMIN_MOBILE?.trim();
const password = process.env.ADMIN_PASSWORD;

if (!fullName || !email || !mobile || !password || password.length < 14) {
  throw new Error("Set ADMIN_NAME, ADMIN_EMAIL, ADMIN_MOBILE, and a unique ADMIN_PASSWORD of at least 14 characters.");
}

const passwordHash = await bcrypt.hash(password, 12);
for (const name of ["USER", "ADMIN", "SUPER_ADMIN"]) {
  await db.role.upsert({ where: { name }, create: { name }, update: {} });
}
await db.user.create({
  data: {
    fullName,
    email,
    mobile,
    passwordHash,
    role: { connect: { name: "SUPER_ADMIN" } },
    emailVerifiedAt: new Date(),
  },
});
console.log(`Super Admin created for ${email}.`);
await db.$disconnect();
