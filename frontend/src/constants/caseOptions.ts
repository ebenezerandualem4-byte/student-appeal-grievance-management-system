// Options and rules for the "submit a case" form.
//
// Departments and categories are static here. With the real backend they come from
// GET /departments and GET /categories (the 10 categories are fixed by SRS section 2.3).
// The category names and examples below are copied from the SRS table.
//
// ASSUMPTION (confirm with the backend team, then keep both sides identical):
//   description 20 to 3000 characters; evidence PDF/JPG/PNG, 10 MB each, max 5 files.
// The SRS does not state these limits.

export const DEPARTMENTS = [
  { id: "software-engineering", name: "Software Engineering" },
  { id: "computer-science", name: "Computer Science" },
  { id: "information-systems", name: "Information Systems" },
  { id: "information-technology", name: "Information Technology" },
] as const;

export const CATEGORIES = [
  { id: "academic", name: "Academic-related", examples: "Unfair grading, examination issues, teaching problems" },
  { id: "harassment", name: "Harassment", examples: "Sexual harassment, verbal harassment, bullying, intimidation, unwanted conduct" },
  { id: "discrimination", name: "Discrimination", examples: "Unfair treatment based on race, sex, religion, disability, or other protected characteristics" },
  { id: "staff-misconduct", name: "Staff/personnel misconduct", examples: "Unprofessional behavior or misuse of authority by university personnel" },
  { id: "student-rights", name: "Student rights and privileges", examples: "Violation of student rights or unequal access to opportunities" },
  { id: "administrative", name: "Administrative services", examples: "Problems with registration, documentation, or other university services" },
  { id: "facilities", name: "Facilities and learning environment", examples: "Classroom, laboratory, library, or campus facility problems" },
  { id: "safety", name: "Safety and security", examples: "Threats to student safety or unsafe campus conditions" },
  { id: "financial", name: "Financial-related", examples: "Concerns about university fees, payments, or financial services" },
  { id: "other", name: "Other", examples: "Any grievance that does not fit the listed categories" },
] as const;

export const DESCRIPTION_RULES = { min: 20, max: 3000 } as const;

export const FILE_RULES = {
  maxFiles: 5,
  maxSizeBytes: 10 * 1024 * 1024,
  allowedTypes: ["application/pdf", "image/jpeg", "image/png"] as readonly string[],
  accept: ".pdf,.jpg,.jpeg,.png",
  label: "PDF, JPG or PNG, up to 10 MB each, maximum 5 files",
} as const;