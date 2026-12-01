/**
 * Form structure: which fields each step has by default ("main") and which can be added
 * from "Add more details (optional)", grouped.
 */
export type Section = "personal" | "family" | "contact";

export interface FieldDef {
  key: string;
  label: string;
  type?: "text" | "date" | "select" | "textarea";
  options?: string[];
  placeholder?: string;
  required?: boolean;
  /** value is computed (e.g. age from date of birth) */
  readOnly?: boolean;
}

export interface FieldGroup {
  /** key in GROUP_TITLES (fieldTranslations.ts) */
  id: string;
  fields: FieldDef[];
}

export const GENDER_OPTIONS = [
  "Male", "Female", "Transgender Male", "Transgender Female", "Transgender", "Non-Binary",
  "Genderqueer", "Genderfluid", "Agender", "Bigender", "Androgynous", "Two-Spirit",
  "Intersex", "Other", "Prefer Not to Say",
];
export const MARITAL_OPTIONS = ["Never Married", "Divorced", "Widowed", "Separated", "Annulled"];
export const RELIGION_OPTIONS = [
  "Hindu", "Muslim", "Christian", "Sikh", "Jain", "Buddhist", "Parsi / Zoroastrian",
  "Jewish", "Tribal / Indigenous", "No Religion", "Other",
];
export const FAMILY_TYPE_OPTIONS = ["Joint Family", "Nuclear Family"];
export const FAMILY_STATUS_OPTIONS = ["Middle Class", "Upper Middle Class", "Affluent", "Rich"];
export const FAMILY_VALUES_OPTIONS = ["Traditional", "Moderate", "Liberal"];
export const YES_NO = ["Yes", "No"];

const T = (key: string, label: string, extra: Partial<FieldDef> = {}): FieldDef => ({ key, label, ...extra });

export const MAIN_FIELDS: Record<Section, FieldDef[]> = {
  personal: [
    T("fullName", "Full Name", { required: true, placeholder: "Enter your full name" }),
    T("gender", "Gender", { required: true, type: "select", options: GENDER_OPTIONS }),
    T("dob", "Date of Birth", { required: true, type: "date" }),
    T("age", "Age", { readOnly: true, placeholder: "Calculated from date of birth" }),
    T("height", "Height", { required: true, placeholder: "5'8\"" }),
    T("maritalStatus", "Marital Status", { required: true, type: "select", options: MARITAL_OPTIONS }),
    T("religion", "Religion", { type: "select", options: RELIGION_OPTIONS }),
    T("caste", "Caste / Community", { placeholder: "e.g. your community" }),
    T("subCaste", "Sub-Caste"),
    T("motherTongue", "Mother Tongue", { placeholder: "e.g. Gujarati" }),
  ],
  family: [
    T("familyType", "Family Type", { type: "select", options: FAMILY_TYPE_OPTIONS }),
    T("familyStatus", "Family Status", { type: "select", options: FAMILY_STATUS_OPTIONS }),
    T("familyValues", "Family Values", { type: "select", options: FAMILY_VALUES_OPTIONS }),
    T("nativePlaceExtra", "Native Place"),
    T("familyLocation", "Family Location"),
    T("fatherName", "Father's Name"),
    T("fatherOccupation", "Father's Occupation"),
    T("motherName", "Mother's Name"),
    T("motherOccupation", "Mother's Occupation"),
    T("brothers", "Number of Brothers"),
    T("marriedBrothers", "Married Brothers"),
    T("sisters", "Number of Sisters"),
    T("marriedSisters", "Married Sisters"),
  ],
  contact: [
    T("phone", "Mobile Number", { required: true, placeholder: "10-digit mobile" }),
    T("whatsapp", "WhatsApp Number"),
    T("email", "Email Address", { placeholder: "name@email.com" }),
    T("country", "Country", { placeholder: "e.g. India" }),
    T("state", "State"),
    T("city", "City"),
    T("pinCode", "PIN Code"),
  ],
};

export const OPTIONAL_GROUPS: Record<Section, FieldGroup[]> = {
  personal: [
    { id: "personal", fields: [
      T("weight", "Weight", { placeholder: "e.g. 70 kg" }), T("bloodGroup", "Blood Group", { placeholder: "e.g. B+" }),
      T("nationality", "Nationality"), T("birthPlace", "Birth Place"), T("birthTime", "Birth Time", { placeholder: "e.g. 10:30 AM" }),
      T("currentLocation", "Current Location"), T("disabilityStatus", "Disability Status"),
    ] },
    { id: "religious", fields: [
      T("gotra", "Gotra"), T("rashi", "Rashi"), T("nakshatra", "Nakshatra"),
      T("manglik", "Manglik Status", { placeholder: "Yes / No / Anshik" }),
      T("kundliAvailable", "Kundli Available", { type: "select", options: YES_NO }),
      T("horoscopeDetails", "Horoscope Details", { type: "textarea" }),
    ] },
    { id: "education", fields: [
      T("education", "Highest Education", { placeholder: "e.g. B.Tech Computer Science" }), T("degreeName", "Degree Name"),
      T("college", "College / University"), T("additionalQualification", "Additional Qualification"),
      T("otherEducation", "Other Education Details", { type: "textarea" }),
    ] },
    { id: "career", fields: [
      T("occupation", "Occupation", { placeholder: "e.g. Software Engineer" }), T("jobTitle", "Job Title / Designation"),
      T("companyName", "Company Name"), T("employmentType", "Employment Type", { placeholder: "e.g. Private / Government / Business" }),
      T("workingLocation", "Working Location"), T("annualIncome", "Annual Income"), T("monthlyIncome", "Monthly Income"),
      T("businessDetails", "Business Details", { type: "textarea" }),
    ] },
    { id: "lifestyle", fields: [
      T("diet", "Diet", { placeholder: "e.g. Vegetarian" }), T("smoking", "Smoking Habits"), T("drinking", "Drinking Habits"),
      T("hobbies", "Hobbies"), T("interests", "Interests"), T("languagesKnown", "Languages Known"), T("personality", "Personality"),
    ] },
    { id: "about", fields: [T("aboutMe", "About Me", { type: "textarea", placeholder: "A few lines about yourself" })] },
  ],
  family: [
    { id: "father", fields: [T("fatherDesignation", "Father's Designation"), T("fatherBusiness", "Father's Business Details")] },
    { id: "mother", fields: [T("motherProfession", "Mother's Profession")] },
    { id: "siblings", fields: [
      T("brotherNames", "Brother's Names"), T("brotherOccupations", "Brother's Occupations"),
      T("sisterNames", "Sister's Names"), T("sisterOccupations", "Sister's Occupations"),
    ] },
    { id: "financial", fields: [
      T("annualFamilyIncome", "Annual Family Income"), T("familyBusiness", "Family Business"),
      T("propertyDetails", "Property Details"), T("landDetails", "Agricultural Land Details"),
    ] },
    { id: "aboutFamily", fields: [T("aboutFamily", "About Family", { type: "textarea" })] },
  ],
  contact: [
    { id: "extraContact", fields: [T("alternatePhone", "Alternative Mobile Number"), T("additionalEmail", "Additional Email"), T("contactPersonName", "Contact Person Name")] },
    { id: "contactPerson", fields: [T("relationship", "Relationship"), T("contactPersonMobile", "Contact Person Mobile"), T("contactPersonEmail", "Contact Person Email")] },
    { id: "address", fields: [
      T("houseNo", "House / Flat Number"), T("street", "Street / Area"), T("landmark", "Landmark"), T("district", "District"),
      T("address", "Full Address", { type: "textarea", placeholder: "House, area, city, state, PIN" }),
    ] },
  ],
};

/** Privacy switches (contact step): each one shows / hides these fields in the biodata */
export const PRIVACY_SWITCHES: { id: string; titleKey: string; keys: string[] }[] = [
  { id: "mobile", titleKey: "showMobile", keys: ["phone"] },
  { id: "whatsapp", titleKey: "showWhatsapp", keys: ["whatsapp"] },
  { id: "email", titleKey: "showEmail", keys: ["email", "additionalEmail"] },
  { id: "address", titleKey: "showAddress", keys: ["address", "houseNo", "street", "landmark", "district"] },
  { id: "contactPerson", titleKey: "showContactPerson", keys: ["contactPersonName", "relationship", "contactPersonMobile", "contactPersonEmail"] },
];

export function findDef(key: string): FieldDef | undefined {
  for (const s of Object.keys(MAIN_FIELDS) as Section[]) {
    const d = MAIN_FIELDS[s].find((f) => f.key === key);
    if (d) return d;
    for (const g of OPTIONAL_GROUPS[s]) {
      const o = g.fields.find((f) => f.key === key);
      if (o) return o;
    }
  }
  return undefined;
}

export function calcAge(dob: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob || "");
  if (!m) return "";
  const b = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(b.getTime())) return "";
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  if (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())) age--;
  return age >= 0 && age < 120 ? String(age) : "";
}
