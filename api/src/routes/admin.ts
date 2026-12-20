import { Router } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import multer from "multer";
import * as XLSX from "xlsx";
import { db } from "../utils/db.js";
import { HttpError } from "../utils/errors.js";
import { requireAdmin, requireAuth, type AuthRequest } from "../middleware/auth.js";

export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);
const spreadsheetUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });

const ruleSchema = z.object({
  categoryId: z.string().nullable().optional(),
  states: z.array(z.string()).default([]),
  districts: z.array(z.string()).default([]),
  educationLevels: z.array(z.string()).default([]),
  courses: z.array(z.string()).default([]),
  gender: z.string().nullable().optional(),
  occupation: z.string().nullable().optional(),
  familyOccupation: z.string().nullable().optional(),
  ageMin: z.number().int().min(0).max(120).nullable().optional(),
  ageMax: z.number().int().min(0).max(120).nullable().optional(),
  incomeMax: z.number().min(0).nullable().optional(),
  minimumMarks: z.number().min(0).max(100).nullable().optional(),
  requiresDisability: z.boolean().nullable().optional(),
  conditions: z.string().trim().min(10).max(3000),
});
const opportunitySchema = z.object({
  name: z.string().trim().min(3).max(200),
  description: z.string().trim().min(10).max(5000),
  department: z.string().trim().min(2).max(200).optional(),
  provider: z.string().trim().min(2).max(200).optional(),
  sourceDepartment: z.string().trim().min(2).max(200),
  benefit: z.string().max(2000).nullable().optional(),
  benefits: z.string().max(2000).nullable().optional(),
  applicationProcess: z.string().max(2000).nullable().optional(),
  incomeLimit: z.number().min(0).nullable().optional(),
  ageMin: z.number().int().min(0).max(120).nullable().optional(),
  ageMax: z.number().int().min(0).max(120).nullable().optional(),
  minimumMarks: z.number().min(0).max(100).nullable().optional(),
  applicationStart: z.string().datetime().nullable().optional(),
  deadline: z.string().datetime().nullable().optional(),
  renewalDetails: z.string().max(2000).nullable().optional(),
  helpline: z.string().max(100).nullable().optional(),
  officialApplicationUrl: z.string().url(),
  notificationUrl: z.string().url().nullable().optional(),
  officialSourceUrl: z.string().url(),
  lastVerifiedAt: z.string().datetime().nullable().optional(),
  nextVerificationAt: z.string().datetime().nullable().optional(),
  verificationStatus: z.enum(["UNVERIFIED", "UNDER_REVIEW", "VERIFIED", "REJECTED"]).default("UNVERIFIED"),
  isPublished: z.boolean().default(false),
  rules: z.array(ruleSchema).default([]),
  documents: z.array(z.object({ name: z.string().trim().min(2).max(200), notes: z.string().max(500).nullable().optional() })).default([]),
}).superRefine((value, context) => {
  for (const [field, url] of [["officialApplicationUrl", value.officialApplicationUrl], ["officialSourceUrl", value.officialSourceUrl], ["notificationUrl", value.notificationUrl]] as const) {
    if (url && new URL(url).protocol !== "https:") {
      context.addIssue({ code: z.ZodIssueCode.custom, path: [field], message: "Official links must use HTTPS." });
    }
  }
  if (value.isPublished && (value.verificationStatus !== "VERIFIED" || !value.lastVerifiedAt)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["isPublished"], message: "Verify the record and set a last-verified date before publishing." });
  }
  if (value.isPublished && value.rules.length === 0) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["rules"], message: "Add at least one eligibility rule before publishing." });
  }
});

function dataForType(type: "scholarships" | "schemes", data: z.infer<typeof opportunitySchema>, updating = false) {
  const { rules, documents, applicationStart, deadline, lastVerifiedAt, nextVerificationAt, ...fields } = data;
  const categoryIds = [...new Set(rules.map((rule) => rule.categoryId).filter((id): id is string => Boolean(id)))];
  const categories = {
    ...(updating ? { deleteMany: {} } : {}),
    create: categoryIds.map((categoryId) => ({ categoryId })),
  };
  const eligibilityRules = {
    ...(updating ? { deleteMany: {} } : {}),
    create: rules.map((rule) => ({ ...rule, opportunityType: type === "scholarships" ? "SCHOLARSHIP" : "GOVERNMENT_SCHEME" })),
  };
  const requiredDocuments = {
    ...(updating ? { deleteMany: {} } : {}),
    create: documents,
  };
  const officialSources = {
    ...(updating ? { deleteMany: {} } : {}),
    create: [
      { url: fields.officialSourceUrl, label: "Official source", verifiedAt: lastVerifiedAt ? new Date(lastVerifiedAt) : null },
      ...(fields.notificationUrl ? [{ url: fields.notificationUrl, label: "Official notification", verifiedAt: lastVerifiedAt ? new Date(lastVerifiedAt) : null }] : []),
    ],
  };
  const common = {
    name: fields.name,
    description: fields.description,
    sourceDepartment: fields.sourceDepartment,
    incomeLimit: fields.incomeLimit,
    officialApplicationUrl: fields.officialApplicationUrl,
    notificationUrl: fields.notificationUrl,
    officialSourceUrl: fields.officialSourceUrl,
    applicationStart: applicationStart ? new Date(applicationStart) : null,
    deadline: deadline ? new Date(deadline) : null,
    officialSources,
    verificationStatus: fields.verificationStatus,
    lastVerifiedAt: lastVerifiedAt ? new Date(lastVerifiedAt) : null,
    nextVerificationAt: nextVerificationAt ? new Date(nextVerificationAt) : null,
    isPublished: fields.isPublished,
  };
  if (type === "scholarships") {
    return {
      ...common,
      provider: fields.provider ?? fields.sourceDepartment,
      benefit: fields.benefit,
      minimumMarks: fields.minimumMarks,
      renewalDetails: fields.renewalDetails,
      eligibilityRules,
      requiredDocuments,
      categories,
    };
  }
  return {
    ...common,
    department: fields.department ?? fields.sourceDepartment,
    benefits: fields.benefits,
    applicationProcess: fields.applicationProcess,
    ageMin: fields.ageMin,
    ageMax: fields.ageMax,
    helpline: fields.helpline,
    eligibilityRules,
    requiredDocuments,
    categories,
  };
}

adminRouter.get("/overview", async (_req, res, next) => {
  try {
    const [scholarships, schemes, pendingVerification, users] = await Promise.all([
      db.scholarship.count(),
      db.governmentScheme.count(),
      db.scholarship.count({ where: { verificationStatus: { not: "VERIFIED" } } }).then(async (n) => n + await db.governmentScheme.count({ where: { verificationStatus: { not: "VERIFIED" } } })),
      db.user.count(),
    ]);
    res.json({ scholarships, schemes, pendingVerification, users });
  } catch (error) {
    next(error);
  }
});

adminRouter.get("/records", async (_req, res, next) => {
  try {
    const [scholarships, schemes] = await Promise.all([
      db.scholarship.findMany({ include: { eligibilityRules: true, requiredDocuments: true }, orderBy: { updatedAt: "desc" } }),
      db.governmentScheme.findMany({ include: { eligibilityRules: true, requiredDocuments: true }, orderBy: { updatedAt: "desc" } }),
    ]);
    res.json({ scholarships, schemes });
  } catch (error) {
    next(error);
  }
});

adminRouter.get("/locations", async (_req, res, next) => {
  try {
    const [states, categories] = await Promise.all([
      db.state.findMany({ include: { districts: { orderBy: { name: "asc" } } }, orderBy: { name: "asc" } }),
      db.category.findMany({ orderBy: { name: "asc" } }),
    ]);
    res.json({ states, categories });
  } catch (error) {
    next(error);
  }
});

adminRouter.post("/records/:type", async (req: AuthRequest, res, next) => {
  try {
    const type = z.enum(["scholarships", "schemes"]).parse(req.params.type);
    const data = opportunitySchema.parse(req.body);
    const value = dataForType(type, data);
    const record = type === "scholarships"
      ? await db.scholarship.create({ data: value as Prisma.ScholarshipCreateInput })
      : await db.governmentScheme.create({ data: value as Prisma.GovernmentSchemeCreateInput });
    await logAdminAction(req, "CREATE", type, record.id);
    res.status(201).json(record);
  } catch (error) {
    if (error instanceof z.ZodError) return next(new HttpError(400, error.issues[0]?.message ?? "Invalid record."));
    next(error);
  }
});

adminRouter.put("/records/:type/:id", async (req: AuthRequest, res, next) => {
  try {
    const type = z.enum(["scholarships", "schemes"]).parse(req.params.type);
    const id = z.string().min(1).parse(req.params.id);
    const data = opportunitySchema.parse(req.body);
    const value = dataForType(type, data, true);
    const record = type === "scholarships"
      ? await db.scholarship.update({ where: { id }, data: value as Prisma.ScholarshipUpdateInput })
      : await db.governmentScheme.update({ where: { id }, data: value as Prisma.GovernmentSchemeUpdateInput });
    await logAdminAction(req, "UPDATE", type, id);
    res.json(record);
  } catch (error) {
    if (error instanceof z.ZodError) return next(new HttpError(400, error.issues[0]?.message ?? "Invalid record."));
    next(error);
  }
});

adminRouter.delete("/records/:type/:id", async (req: AuthRequest, res, next) => {
  try {
    const type = z.enum(["scholarships", "schemes"]).parse(req.params.type);
    const id = z.string().min(1).parse(req.params.id);
    if (type === "scholarships") await db.scholarship.delete({ where: { id } });
    else await db.governmentScheme.delete({ where: { id } });
    await logAdminAction(req, "DELETE", type, id);
    res.status(204).end();
  } catch (error) {
    if (error instanceof z.ZodError) return next(new HttpError(400, "Invalid record."));
    next(error);
  }
});

adminRouter.get("/export.csv", async (_req, res, next) => {
  try {
    const [scholarships, schemes] = await Promise.all([
      db.scholarship.findMany({ orderBy: { name: "asc" } }),
      db.governmentScheme.findMany({ orderBy: { name: "asc" } }),
    ]);
    const quote = (value: unknown) => {
      const text = String(value ?? "");
      const safeText = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
      return `"${safeText.replaceAll("\"", "\"\"")}"`;
    };
    const lines = ["type,name,department,description,officialApplicationUrl,officialSourceUrl,verificationStatus,isPublished"];
    for (const item of scholarships) lines.push(["SCHOLARSHIP", item.name, item.provider, item.description, item.officialApplicationUrl, item.officialSourceUrl, item.verificationStatus, item.isPublished].map(quote).join(","));
    for (const item of schemes) lines.push(["GOVERNMENT_SCHEME", item.name, item.department, item.description, item.officialApplicationUrl, item.officialSourceUrl, item.verificationStatus, item.isPublished].map(quote).join(","));
    res.type("text/csv").attachment("bharat-scheme-finder-export.csv").send(lines.join("\r\n"));
  } catch (error) {
    next(error);
  }
});

adminRouter.post("/import", spreadsheetUpload.single("records"), async (req: AuthRequest, res, next) => {
  try {
    const file = req.file;
    if (!file) throw new HttpError(400, "Choose a CSV or Excel spreadsheet.");
    const workbook = XLSX.read(file.buffer, { type: "buffer", cellDates: false });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) throw new HttpError(400, "The spreadsheet has no worksheet.");
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[firstSheetName]!, { defval: "" });
    if (!rows.length) throw new HttpError(400, "The spreadsheet contains no records.");
    if (rows.length > 500) throw new HttpError(400, "Import is limited to 500 records at a time.");
    const validRows = rows.map((row, index) => {
      const parsed = z.object({
        type: z.enum(["SCHOLARSHIP", "GOVERNMENT_SCHEME"]),
        name: z.string().trim().min(3).max(200),
        department: z.string().trim().min(2).max(200),
        description: z.string().trim().min(10).max(5000),
        officialApplicationUrl: z.string().url(),
        officialSourceUrl: z.string().url(),
      }).safeParse({
        type: row.type,
        name: String(row.name ?? ""),
        department: String(row.department ?? row.provider ?? ""),
        description: String(row.description ?? ""),
        officialApplicationUrl: String(row.officialApplicationUrl ?? ""),
        officialSourceUrl: String(row.officialSourceUrl ?? ""),
      });
      if (!parsed.success) throw new HttpError(400, `Row ${index + 2} is invalid: ${parsed.error.issues[0]?.message ?? "check required columns."}`);
      if (!parsed.data.officialApplicationUrl.startsWith("https://") || !parsed.data.officialSourceUrl.startsWith("https://")) {
        throw new HttpError(400, `Row ${index + 2} must use HTTPS official links.`);
      }
      return parsed.data;
    });
    const imported = await db.$transaction(async (transaction) => {
      const created: { type: "scholarships" | "schemes"; id: string }[] = [];
      for (const row of validRows) {
      const common = {
        name: row.name,
        description: row.description,
        sourceDepartment: row.department,
        officialApplicationUrl: row.officialApplicationUrl,
        officialSourceUrl: row.officialSourceUrl,
        officialSources: { create: { url: row.officialSourceUrl, label: "Imported official source" } },
        verificationStatus: "UNVERIFIED" as const,
        isPublished: false,
      };
        const record = row.type === "SCHOLARSHIP"
          ? await transaction.scholarship.create({ data: { ...common, provider: row.department } })
          : await transaction.governmentScheme.create({ data: { ...common, department: row.department } });
        created.push({ type: row.type === "SCHOLARSHIP" ? "scholarships" : "schemes", id: record.id });
      }
      return created;
    });
    await logAdminAction(req, "IMPORT", "opportunity", `${imported.length} records`);
    res.status(201).json({ imported: imported.length, message: "Imported records are unpublished and unverified. Review each record and add its eligibility rules and document checklist before publishing." });
  } catch (error) {
    if (error instanceof z.ZodError) return next(new HttpError(400, "Spreadsheet rows are invalid."));
    next(error);
  }
});

adminRouter.get("/users", async (req: AuthRequest, res, next) => {
  if (req.auth?.role !== "SUPER_ADMIN") return next(new HttpError(403, "Super Admin access is required."));
  try {
    const users = await db.user.findMany({
      select: { id: true, fullName: true, email: true, mobile: true, role: { select: { name: true } }, emailVerifiedAt: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 500,
    });
    res.json(users.map(({ role, ...user }) => ({ ...user, role: role.name })));
  } catch (error) {
    next(error);
  }
});

adminRouter.put("/users/:id/role", async (req: AuthRequest, res, next) => {
  if (req.auth?.role !== "SUPER_ADMIN") return next(new HttpError(403, "Super Admin access is required."));
  try {
    const id = z.string().min(1).parse(req.params.id);
    if (id === req.auth.userId) throw new HttpError(400, "You cannot change your own administrator role.");
    const { role } = z.object({ role: z.enum(["USER", "ADMIN", "SUPER_ADMIN"]) }).parse(req.body);
    const user = await db.user.update({ where: { id }, data: { role: { connect: { name: role } } }, select: { id: true, role: { select: { name: true } } } });
    await logAdminAction(req, "CHANGE_ROLE", "user", id);
    res.json({ id: user.id, role: user.role.name });
  } catch (error) {
    if (error instanceof z.ZodError) return next(new HttpError(400, "Choose a valid user role."));
    next(error);
  }
});

adminRouter.post("/states", async (req, res, next) => {
  try {
    const data = z.object({
      name: z.string().trim().min(2).max(100),
      code: z.string().trim().min(2).max(10).transform((value) => value.toUpperCase()),
      isUnionTerritory: z.boolean().default(false),
    }).parse(req.body);
    res.status(201).json(await db.state.create({ data }));
  } catch (error) {
    if (error instanceof z.ZodError) return next(new HttpError(400, "Provide a state name and unique code."));
    next(error);
  }
});

adminRouter.post("/states/:stateId/districts", async (req, res, next) => {
  try {
    const stateId = z.string().min(1).parse(req.params.stateId);
    const { name } = z.object({ name: z.string().trim().min(2).max(100) }).parse(req.body);
    res.status(201).json(await db.district.create({ data: { name, stateId } }));
  } catch (error) {
    if (error instanceof z.ZodError) return next(new HttpError(400, "Provide a valid district name."));
    next(error);
  }
});

adminRouter.post("/categories", async (req, res, next) => {
  try {
    const { name } = z.object({ name: z.string().trim().min(2).max(100) }).parse(req.body);
    res.status(201).json(await db.category.create({ data: { name } }));
  } catch (error) {
    if (error instanceof z.ZodError) return next(new HttpError(400, "Provide a valid category name."));
    next(error);
  }
});

async function logAdminAction(req: AuthRequest, action: string, entity: string, entityId: string) {
  await db.adminLog.create({ data: { adminId: req.auth!.userId, action, entity, entityId } });
}
