import { Router } from "express";
import { z } from "zod";
import { db } from "../utils/db.js";
import { HttpError } from "../utils/errors.js";
import { requireAuth, type AuthRequest } from "../middleware/auth.js";

export const profilesRouter = Router();
profilesRouter.use(requireAuth);

profilesRouter.get("/", async (req: AuthRequest, res, next) => {
  try {
    const [user, history, saved] = await Promise.all([
      db.user.findUnique({
        where: { id: req.auth!.userId },
        select: {
          id: true,
          fullName: true,
          email: true,
          mobile: true,
          role: { select: { name: true } },
          profile: { include: { state: true, district: true, category: true } },
        },
      }),
      db.eligibilityHistory.findMany({ where: { userId: req.auth!.userId }, orderBy: { createdAt: "desc" }, take: 10 }),
      db.savedScholarship.findMany({
        where: { userId: req.auth!.userId },
        include: { scholarship: true },
        orderBy: { createdAt: "desc" },
      }),
    ]);
    if (!user) throw new HttpError(404, "Account not found.");
    const savedSchemes = await db.savedScheme.findMany({
      where: { userId: req.auth!.userId },
      include: { governmentScheme: true },
      orderBy: { createdAt: "desc" },
    });
    const scholarshipIds = [...new Set(history.flatMap((row) => resultIds(row.results, "scholarships")))];
    const schemeIds = [...new Set(history.flatMap((row) => resultIds(row.results, "schemes")))];
    const potentialScholarshipIds = [...new Set(history.flatMap((row) => resultIds(row.results, "potentialScholarships")))];
    const potentialSchemeIds = [...new Set(history.flatMap((row) => resultIds(row.results, "potentialSchemes")))];
    const [scholarships, schemes, potentialScholarships, potentialSchemes] = await Promise.all([
      db.scholarship.findMany({ where: { id: { in: scholarshipIds }, isPublished: true, verificationStatus: "VERIFIED" } }),
      db.governmentScheme.findMany({ where: { id: { in: schemeIds }, isPublished: true, verificationStatus: "VERIFIED" } }),
      db.scholarship.findMany({ where: { id: { in: potentialScholarshipIds }, isPublished: true, verificationStatus: "VERIFIED" } }),
      db.governmentScheme.findMany({ where: { id: { in: potentialSchemeIds }, isPublished: true, verificationStatus: "VERIFIED" } }),
    ]);
    const historyWithMatches = history.map((row) => {
      return {
        ...row,
        matches: {
          scholarships: scholarships.filter((item) => resultIds(row.results, "scholarships").includes(item.id)),
          schemes: schemes.filter((item) => resultIds(row.results, "schemes").includes(item.id)),
          potentiallyEligible: [
            ...potentialScholarships.filter((item) => resultIds(row.results, "potentialScholarships").includes(item.id)),
            ...potentialSchemes.filter((item) => resultIds(row.results, "potentialSchemes").includes(item.id)),
          ],
        },
      };
    });

    function resultIds(results: unknown, key: string): string[] {
      if (!results || typeof results !== "object" || Array.isArray(results)) return [];
      const value = (results as Record<string, unknown>)[key];
      return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
    }
    res.json({
      user: { ...user, role: user.role.name },
      history: historyWithMatches,
      saved: [
        ...saved.map(({ scholarship, ...row }) => ({ ...row, scholarship, governmentScheme: null })),
        ...savedSchemes.map(({ governmentScheme, ...row }) => ({ ...row, scholarship: null, governmentScheme })),
      ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    });
  } catch (error) {
    next(error);
  }
});

profilesRouter.put("/", async (req: AuthRequest, res, next) => {
  try {
    const data = z.object({
      dateOfBirth: z.string().datetime().nullable().optional(),
      gender: z.string().max(40).optional(),
      stateId: z.string().nullable().optional(),
      districtId: z.string().nullable().optional(),
      categoryId: z.string().nullable().optional(),
      disability: z.boolean().optional(),
      annualIncome: z.number().min(0).nullable().optional(),
      familyOccupation: z.string().max(100).optional(),
      employmentStatus: z.string().max(50).optional(),
      educationLevel: z.string().max(100).optional(),
      course: z.string().max(120).optional(),
      institution: z.string().max(180).optional(),
      academicPercentage: z.number().min(0).max(100).nullable().optional(),
      studyYear: z.number().int().min(1).max(20).nullable().optional(),
    }).parse(req.body);
    if (data.districtId && data.stateId) {
      const district = await db.district.findFirst({ where: { id: data.districtId, stateId: data.stateId } });
      if (!district) throw new HttpError(400, "The selected district does not belong to that state.");
    }
    const profile = await db.userProfile.upsert({
      where: { userId: req.auth!.userId },
      create: {
        userId: req.auth!.userId,
        ...data,
        annualIncome: data.annualIncome ?? undefined,
        academicPercentage: data.academicPercentage ?? undefined,
        dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : undefined,
      },
      update: {
        ...data,
        annualIncome: data.annualIncome ?? undefined,
        academicPercentage: data.academicPercentage ?? undefined,
        dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : undefined,
      },
    });
    res.json(profile);
  } catch (error) {
    if (error instanceof z.ZodError) return next(new HttpError(400, "Some profile information is invalid."));
    next(error);
  }
});
