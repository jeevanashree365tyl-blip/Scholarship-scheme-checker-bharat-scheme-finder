export interface EligibilityInput {
  age: number;
  gender?: string;
  state?: string;
  district?: string;
  categoryId?: string;
  income: number;
  educationLevel?: string;
  course?: string;
  marks?: number;
  occupation?: string;
  familyOccupation?: string;
  disability?: boolean;
}

interface RuleInput {
  ageMin: number | null;
  ageMax: number | null;
  incomeMax: { toString(): string } | number | null;
  minimumMarks: { toString(): string } | number | null;
  gender: string | null;
  occupation: string | null;
  familyOccupation: string | null;
  categoryId: string | null;
  states: string[];
  districts: string[];
  educationLevels: string[];
  courses: string[];
  requiresDisability: boolean | null;
}

export interface EligibilityAssessment {
  matches: boolean;
  missingInformation: string[];
}

export function assessEligibilityRule(input: EligibilityInput, rule: RuleInput): EligibilityAssessment {
  const missingInformation: string[] = [];
  const hasStructuredConditions = rule.ageMin !== null
    || rule.ageMax !== null
    || rule.incomeMax !== null
    || rule.minimumMarks !== null
    || Boolean(rule.gender || rule.occupation || rule.familyOccupation || rule.categoryId)
    || rule.states.length > 0
    || rule.districts.length > 0
    || rule.educationLevels.length > 0
    || rule.courses.length > 0
    || rule.requiresDisability !== null;
  const compareText = (value: string | undefined, expected: string, label: string) => {
    if (!value) {
      missingInformation.push(label);
      return true;
    }
    return expected.toLowerCase() === value.toLowerCase();
  };
  const compareList = (value: string | undefined, expected: string[], label: string) => {
    if (!value) {
      missingInformation.push(label);
      return true;
    }
    return expected.some((item) => item.toLowerCase() === value.toLowerCase());
  };

  if (rule.ageMin !== null && input.age < rule.ageMin) return { matches: false, missingInformation };
  if (rule.ageMax !== null && input.age > rule.ageMax) return { matches: false, missingInformation };
  if (rule.incomeMax !== null && input.income > Number(rule.incomeMax)) return { matches: false, missingInformation };
  if (rule.minimumMarks !== null) {
    if (input.marks === undefined) missingInformation.push("Academic percentage");
    else if (input.marks < Number(rule.minimumMarks)) return { matches: false, missingInformation };
  }
  if (rule.gender && !compareText(input.gender, rule.gender, "Gender")) return { matches: false, missingInformation };
  if (rule.occupation && !compareText(input.occupation, rule.occupation, "Employment status")) return { matches: false, missingInformation };
  if (rule.familyOccupation && !compareText(input.familyOccupation, rule.familyOccupation, "Family occupation")) return { matches: false, missingInformation };
  if (rule.categoryId && !input.categoryId) missingInformation.push("Social category");
  else if (rule.categoryId && rule.categoryId !== input.categoryId) return { matches: false, missingInformation };
  if (rule.states.length && !compareList(input.state, rule.states, "State / Union Territory")) return { matches: false, missingInformation };
  if (rule.districts.length && !compareList(input.district, rule.districts, "District")) return { matches: false, missingInformation };
  if (rule.educationLevels.length && !compareList(input.educationLevel, rule.educationLevels, "Education level")) return { matches: false, missingInformation };
  if (rule.courses.length && !compareList(input.course, rule.courses, "Course / programme")) return { matches: false, missingInformation };
  if (rule.requiresDisability !== null) {
    if (input.disability === undefined) missingInformation.push("Disability status");
    else if (rule.requiresDisability !== input.disability) return { matches: false, missingInformation };
  }
  if (!hasStructuredConditions) missingInformation.push("Structured eligibility details");
  return { matches: true, missingInformation: [...new Set(missingInformation)] };
}

export function matchesEligibilityRule(input: EligibilityInput, rule: RuleInput): boolean {
  const assessment = assessEligibilityRule(input, rule);
  return assessment.matches && assessment.missingInformation.length === 0;
}
