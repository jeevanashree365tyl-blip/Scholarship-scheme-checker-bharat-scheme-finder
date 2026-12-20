import axios from "axios";

export const api = axios.create({ baseURL: "/api" });
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("bharat-token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export interface Rule {
  id: string;
  conditions: string;
  states: string[];
  districts?: string[];
  educationLevels: string[];
  courses?: string[];
  category?: { name: string } | null;
  categoryId?: string | null;
  ageMin?: number | null;
  ageMax?: number | null;
  incomeMax?: string | number | null;
  minimumMarks?: string | number | null;
  gender?: string | null;
  occupation?: string | null;
  familyOccupation?: string | null;
  requiresDisability?: boolean | null;
}

export interface Opportunity {
  id: string;
  status?: string;
  reasons?: string[];
  missingInformation?: string[];
  name: string;
  provider?: string;
  department?: string;
  sourceDepartment?: string;
  description: string;
  benefit?: string | null;
  benefits?: string | null;
  incomeLimit?: string | number | null;
  minimumMarks?: string | number | null;
  ageMin?: number | null;
  ageMax?: number | null;
  applicationStart?: string | null;
  renewalDetails?: string | null;
  applicationProcess?: string | null;
  helpline?: string | null;
  officialApplicationUrl: string;
  notificationUrl?: string | null;
  officialSourceUrl: string;
  deadline?: string | null;
  verificationStatus: string;
  isPublished?: boolean;
  lastVerifiedAt?: string | null;
  requiredDocuments: { id: string; name: string; notes?: string | null }[];
  eligibilityRules: Rule[];
}

export function getErrorMessage(error: unknown) {
  if (axios.isAxiosError<{ error?: string }>(error)) {
    return error.response?.data?.error ?? "The service could not be reached. Please try again.";
  }
  return error instanceof Error ? error.message : "Something went wrong.";
}
