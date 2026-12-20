import assert from "node:assert/strict";
import test from "node:test";
import { assessEligibilityRule, matchesEligibilityRule, type EligibilityInput } from "./eligibility.js";

const applicant: EligibilityInput = {
  age: 19,
  gender: "female",
  state: "Karnataka",
  district: "Mysuru",
  categoryId: "category-obc",
  income: 240000,
  educationLevel: "undergraduate",
  course: "Engineering",
  marks: 82,
  occupation: "student",
  familyOccupation: "farmer",
  disability: false,
};

const rule = {
  ageMin: 17,
  ageMax: 25,
  incomeMax: 300000,
  minimumMarks: 60,
  gender: "female",
  occupation: "student",
  familyOccupation: "farmer",
  categoryId: "category-obc",
  states: ["Karnataka"],
  districts: ["Mysuru"],
  educationLevels: ["undergraduate"],
  courses: ["engineering"],
  requiresDisability: false,
};

test("matches only when all specified criteria are met", () => {
  assert.equal(matchesEligibilityRule(applicant, rule), true);
});

test("does not match when required marks are missing", () => {
  assert.equal(matchesEligibilityRule({ ...applicant, marks: undefined }, rule), false);
});

test("does not match outside a required district", () => {
  assert.equal(matchesEligibilityRule({ ...applicant, district: "Bengaluru" }, rule), false);
});

test("does not treat an omitted required category as eligible", () => {
  assert.equal(matchesEligibilityRule({ ...applicant, categoryId: undefined }, rule), false);
});

test("does not confuse family occupation with applicant employment", () => {
  assert.equal(matchesEligibilityRule({ ...applicant, occupation: "unemployed" }, rule), false);
  assert.equal(matchesEligibilityRule({ ...applicant, familyOccupation: "salaried" }, { ...rule, occupation: null }), false);
});

test("marks a rule as potential when a required profile detail is unknown", () => {
  const assessment = assessEligibilityRule({ ...applicant, state: undefined }, rule);
  assert.equal(assessment.matches, true);
  assert.deepEqual(assessment.missingInformation, ["State / Union Territory"]);
  assert.equal(matchesEligibilityRule({ ...applicant, state: undefined }, rule), false);
});

test("does not treat a text-only rule as a confirmed match", () => {
  const assessment = assessEligibilityRule(applicant, {
    ...rule,
    ageMin: null,
    ageMax: null,
    incomeMax: null,
    minimumMarks: null,
    gender: null,
    occupation: null,
    familyOccupation: null,
    categoryId: null,
    states: [],
    districts: [],
    educationLevels: [],
    courses: [],
    requiresDisability: null,
  });
  assert.equal(assessment.matches, true);
  assert.deepEqual(assessment.missingInformation, ["Structured eligibility details"]);
});

test("accepts zero age, income, and marks when the published rule allows them", () => {
  const zeroInput: EligibilityInput = { age: 0, income: 0, marks: 0, disability: false };
  const zeroRule = {
    ...rule,
    ageMin: 0,
    ageMax: null,
    incomeMax: 0,
    minimumMarks: 0,
    gender: null,
    occupation: null,
    familyOccupation: null,
    categoryId: null,
    states: [],
    districts: [],
    educationLevels: [],
    courses: [],
    requiresDisability: null,
  };
  assert.equal(matchesEligibilityRule(zeroInput, zeroRule), true);
});
