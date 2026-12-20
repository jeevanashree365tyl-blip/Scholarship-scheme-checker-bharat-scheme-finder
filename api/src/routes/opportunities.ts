import { Router } from "express";
import { z } from "zod";
import { OpportunityType, Prisma } from "@prisma/client";
import { db } from "../utils/db.js";
import { HttpError } from "../utils/errors.js";
import { optionalAuth, requireAuth, type AuthRequest } from "../middleware/auth.js";
import { assessEligibilityRule } from "../services/eligibility.js";

export const opportunitiesRouter = Router();
const includeDetails = {
  eligibilityRules: { include: { category: true } },
  requiredDocuments: true,
  officialSources: true,
} satisfies Prisma.ScholarshipInclude;

opportunitiesRouter.get("/metadata", async (_req, res, next) => {
  try {
    const [states, categories] = await Promise.all([
      db.state.findMany({
        orderBy: { name: "asc" },
        select: { id: true, name: true, isUnionTerritory: true, districts: { orderBy: { name: "asc" }, select: { id: true, name: true } } },
      }),
      db.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    ]);
    res.json({ states, categories });
  } catch (error) {
    next(error);
  }
});

opportunitiesRouter.get("/", async (req, res, next) => {
  try {
    const q = z.string().trim().max(120).optional().parse(req.query.q);
    const state = z.string().trim().max(100).optional().parse(req.query.state);
    const district = z.string().trim().max(100).optional().parse(req.query.district);
    const categoryId = z.string().trim().max(100).optional().parse(req.query.categoryId);
    const educationLevel = z.string().trim().max(100).optional().parse(req.query.educationLevel);
    const course = z.string().trim().max(120).optional().parse(req.query.course);
    const age = z.coerce.number().int().min(0).max(120).optional().parse(req.query.age);
    const income = z.coerce.number().min(0).optional().parse(req.query.income);
    const type = z.enum(["SCHOLARSHIP", "GOVERNMENT_SCHEME"]).optional().parse(req.query.type);
    const availability = z.enum(["OPEN", "UPCOMING"]).optional().parse(req.query.availability);
    const ruleFilters: Prisma.EligibilityRuleWhereInput[] = [];
    if (state) ruleFilters.push({ OR: [{ states: { isEmpty: true } }, { states: { has: state } }] });
    if (district) ruleFilters.push({ OR: [{ districts: { isEmpty: true } }, { districts: { has: district } }] });
    if (categoryId) ruleFilters.push({ OR: [{ categoryId: null }, { categoryId }] });
    if (educationLevel) ruleFilters.push({ OR: [{ educationLevels: { isEmpty: true } }, { educationLevels: { has: educationLevel } }] });
    if (course) ruleFilters.push({ OR: [{ courses: { isEmpty: true } }, { courses: { has: course } }] });
    if (age !== undefined) {
      ruleFilters.push({ AND: [
        { OR: [{ ageMin: null }, { ageMin: { lte: age } }] },
        { OR: [{ ageMax: null }, { ageMax: { gte: age } }] },
      ] });
    }
    if (income !== undefined) ruleFilters.push({ OR: [{ incomeMax: null }, { incomeMax: { gte: income } }] });
    const ruleWhere = ruleFilters.length ? { eligibilityRules: { some: { AND: ruleFilters } } } : {};
    const scholarshipConditions: Prisma.ScholarshipWhereInput[] = [];
    const schemeConditions: Prisma.GovernmentSchemeWhereInput[] = [];
    if (q) {
      scholarshipConditions.push({ OR: [{ name: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }, { provider: { contains: q, mode: "insensitive" } }] });
      schemeConditions.push({ OR: [{ name: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }, { department: { contains: q, mode: "insensitive" } }] });
    }
    if (ruleFilters.length) {
      scholarshipConditions.push(ruleWhere);
      schemeConditions.push(ruleWhere);
    }
    if (income !== undefined) {
      scholarshipConditions.push({ OR: [{ incomeLimit: null }, { incomeLimit: { gte: income } }] });
      schemeConditions.push({ OR: [{ incomeLimit: null }, { incomeLimit: { gte: income } }] });
    }
    if (age !== undefined) {
      schemeConditions.push({ AND: [
        { OR: [{ ageMin: null }, { ageMin: { lte: age } }] },
        { OR: [{ ageMax: null }, { ageMax: { gte: age } }] },
      ] });
    }
    if (availability === "OPEN") {
      const now = new Date();
      const openConditions = {
        applicationStart: { not: null, lte: now },
        OR: [{ deadline: null }, { deadline: { gte: now } }],
      };
      scholarshipConditions.push(openConditions);
      schemeConditions.push(openConditions);
    } else if (availability === "UPCOMING") {
      const now = new Date();
      const deadlineLimit = new Date(now);
      deadlineLimit.setDate(deadlineLimit.getDate() + 30);
      const upcomingDeadline = { gte: now, lte: deadlineLimit };
      scholarshipConditions.push({ deadline: upcomingDeadline });
      schemeConditions.push({ deadline: upcomingDeadline });
    }
    const whereScholarship: Prisma.ScholarshipWhereInput = {
      isPublished: true,
      verificationStatus: "VERIFIED",
      ...(scholarshipConditions.length ? { AND: scholarshipConditions } : {}),
    };
    const whereScheme: Prisma.GovernmentSchemeWhereInput = {
      isPublished: true,
      verificationStatus: "VERIFIED",
      ...(schemeConditions.length ? { AND: schemeConditions } : {}),
    };
    const [scholarships, schemes] = await Promise.all([
      type === "GOVERNMENT_SCHEME" ? [] : db.scholarship.findMany({ where: whereScholarship, include: includeDetails, orderBy: { name: "asc" }, take: 100 }),
      type === "SCHOLARSHIP" ? [] : db.governmentScheme.findMany({ where: whereScheme, include: { eligibilityRules: { include: { category: true } }, requiredDocuments: true, officialSources: true }, orderBy: { name: "asc" }, take: 100 }),
    ]);
    res.json({ scholarships, schemes });
  } catch (error) {
    if (error instanceof z.ZodError) return next(new HttpError(400, "Invalid search filters."));
    next(error);
  }
});

const eligibilitySchema = z.object({
  age: z.number().int().min(0).max(120),
  gender: z.string().optional(),
  state: z.string().optional(),
  categoryId: z.string().optional(),
  income: z.number().min(0),
  educationLevel: z.string().optional(),
  course: z.string().optional(),
  district: z.string().optional(),
  marks: z.number().min(0).max(100).optional(),
  occupation: z.string().optional(),
  familyOccupation: z.string().optional(),
  disability: z.boolean().optional(),
});

opportunitiesRouter.post("/eligibility", optionalAuth, async (req: AuthRequest, res, next) => {
  try {
    const input = eligibilitySchema.parse(req.body);
    const [scholarships, schemes] = await Promise.all([
      db.scholarship.findMany({
        where: { isPublished: true, verificationStatus: "VERIFIED", OR: [{ deadline: null }, { deadline: { gte: new Date() } }] },
        include: includeDetails,
      }),
      db.governmentScheme.findMany({
        where: { isPublished: true, verificationStatus: "VERIFIED" },
        include: { eligibilityRules: { include: { category: true } }, requiredDocuments: true, officialSources: true },
      }),
    ]);
    type Candidate = (typeof scholarships)[number] | (typeof schemes)[number];
    const evaluate = (records: Candidate[]) => {
      const eligible: (Candidate & { status: "ELIGIBLE"; reasons: string[]; missingInformation: string[] })[] = [];
      const potentiallyEligible: (Candidate & { status: "POTENTIALLY_ELIGIBLE"; reasons: string[]; missingInformation: string[] })[] = [];
      for (const record of records) {
      const matching = record.eligibilityRules
        .map((rule) => ({ rule, assessment: assessEligibilityRule(input, rule) }))
        .filter(({ assessment }) => assessment.matches);
      if (!matching.length) continue;
      const recordAgeMin = "ageMin" in record ? record.ageMin : null;
      const recordAgeMax = "ageMax" in record ? record.ageMax : null;
      if (recordAgeMin !== null && input.age < recordAgeMin) continue;
      if (recordAgeMax !== null && input.age > recordAgeMax) continue;
      if (record.incomeLimit !== null && input.income > Number(record.incomeLimit)) continue;
      const eligibleRule = matching.find(({ assessment }) => assessment.missingInformation.length === 0);
      const matched = eligibleRule ?? matching[0]!;
      const missingInformation = [...matched.assessment.missingInformation];
      if ("minimumMarks" in record && record.minimumMarks !== null) {
        if (input.marks === undefined) missingInformation.push("Academic percentage");
        else if (input.marks < Number(record.minimumMarks)) continue;
      }
      const result = {
        ...record,
        reasons: [matched.rule.conditions],
        matchedRuleId: matched.rule.id,
        missingInformation: [...new Set(missingInformation)],
      };
      if (result.missingInformation.length) potentiallyEligible.push({ ...result, status: "POTENTIALLY_ELIGIBLE" });
      else eligible.push({ ...result, status: "ELIGIBLE" });
      }
      return { eligible, potentiallyEligible };
    };
    const scholarshipResults = evaluate(scholarships);
    const schemeResults = evaluate(schemes);
    const scholarshipMatches = scholarshipResults.eligible;
    const schemeMatches = schemeResults.eligible;
    const potentialScholarships = scholarshipResults.potentiallyEligible;
    const potentialSchemes = schemeResults.potentiallyEligible;
    const potentiallyEligible = [...potentialScholarships, ...potentialSchemes];
    if (req.auth) {
      await db.eligibilityHistory.create({
        data: {
          userId: req.auth.userId,
          input: JSON.parse(JSON.stringify(input)),
          results: {
            scholarships: scholarshipMatches.map((r) => r.id),
            schemes: schemeMatches.map((r) => r.id),
            potentialScholarships: potentialScholarships.map((r) => r.id),
            potentialSchemes: potentialSchemes.map((r) => r.id),
          },
        },
      });
    }
    res.json({ scholarships: scholarshipMatches, schemes: schemeMatches, potentiallyEligible });
  } catch (error) {
    if (error instanceof z.ZodError) return next(new HttpError(400, "Complete all required eligibility fields with valid values."));
    next(error);
  }
});

opportunitiesRouter.get("/saved", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const [scholarships, schemes] = await Promise.all([
      db.savedScholarship.findMany({
        where: { userId: req.auth!.userId },
        include: { scholarship: true },
      }),
      db.savedScheme.findMany({
        where: { userId: req.auth!.userId },
        include: { governmentScheme: true },
      }),
    ]);
    res.json([
      ...scholarships.map(({ scholarship, ...saved }) => ({ ...saved, scholarship, governmentScheme: null })),
      ...schemes.map(({ governmentScheme, ...saved }) => ({ ...saved, scholarship: null, governmentScheme })),
    ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()));
  } catch (error) {
    next(error);
  }
});

opportunitiesRouter.post("/:type/:id/save", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const type = z.nativeEnum(OpportunityType).parse(req.params.type);
    const id = z.string().min(1).parse(req.params.id);
    if (type === "SCHOLARSHIP") {
      const record = await db.scholarship.findFirst({ where: { id, isPublished: true, verificationStatus: "VERIFIED" } });
      if (!record) throw new HttpError(404, "Verified opportunity not found.");
      await db.savedScholarship.upsert({
        where: { userId_scholarshipId: { userId: req.auth!.userId, scholarshipId: id } },
        create: { userId: req.auth!.userId, scholarshipId: id },
        update: {},
      });
    } else {
      const record = await db.governmentScheme.findFirst({ where: { id, isPublished: true, verificationStatus: "VERIFIED" } });
      if (!record) throw new HttpError(404, "Verified opportunity not found.");
      await db.savedScheme.upsert({
        where: { userId_governmentSchemeId: { userId: req.auth!.userId, governmentSchemeId: id } },
        create: { userId: req.auth!.userId, governmentSchemeId: id },
        update: {},
      });
    }
    res.status(201).json({ message: "Opportunity saved." });
  } catch (error) {
    if (error instanceof z.ZodError) return next(new HttpError(400, "Invalid opportunity."));
    next(error);
  }
});
