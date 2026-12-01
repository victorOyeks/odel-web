// ODeL training videos · the story's people, calendar and data on the demo university ("Wesley University, Ondo").
//
// One cohort, one session, told in order: each video builds the data the next one uses. Staff sign in with Google on
// @wesleyuni.edu.ng (first.last, so no address is shared with the older Wesley test university); students get addresses on
// students.wesleyuni.edu.ng, which dev records in its email log and never sends.

export const DOMAIN = "wesleyuni.edu.ng";
export const STUDENT_DOMAIN = "students.wesleyuni.edu.ng";
export const UNIVERSITY = "Wesley University, Ondo";

const staff = (key, name, first, last, role, scopeType = "UNIVERSITY", scopeCode = "") => ({
  key,
  name,
  email: `${first}.${last}@${DOMAIN}`.toLowerCase(),
  role,
  scopeType,
  scopeCode,
});

export const ADMIN = { key: "admin", name: "Mrs Ngozi Adebayo", email: `n.adebayo@${DOMAIN}` };
export const DIRECTOR = staff("director", "Prof. Olumide Akinwale", "olumide", "akinwale", "ODEL_DIRECTOR");
export const COORDINATOR = staff("coordinator", "Mrs Bisi Ade", "bisi", "ade", "CENTRE_COORDINATOR", "CENTRE", "AKR");
export const LECTURER = staff("lecturer", "Dr Funmi Bello", "funmi", "bello", "LECTURER", "DEPARTMENT", "CSC");
export const HOD = staff("hod", "Prof. Kehinde Adeyemi", "kehinde", "adeyemi", "HOD", "DEPARTMENT", "CSC");
export const DEAN = staff("dean", "Prof. Aisha Lawal", "aisha", "lawal", "DEAN", "FACULTY", "SCI");
export const EXAM_OFFICER = staff("examOfficer", "Mr Kayode Ojo", "kayode", "ojo", "EXAM_OFFICER", "FACULTY", "SCI");
export const REGISTRY = staff("registry", "Mr Femi Adewale", "femi", "adewale", "REGISTRY");
export const MANAGEMENT = staff("management", "Prof. Tunde Adebayo", "tunde", "adebayo", "MANAGEMENT");
export const FACILITATOR = staff("facilitator", "Mr Dele Ojo", "dele", "ojo", "FACILITATOR", "DEPARTMENT", "CSC");
// Lecturers for the courses Dr Bello does not teach (invited in the same CSV file).
export const MATHS_LECTURER = staff("mathsLecturer", "Dr Chinedu Okeke", "chinedu", "okeke", "LECTURER", "DEPARTMENT", "MTH");
export const GST_LECTURER = staff("gstLecturer", "Mrs Yetunde Alade", "yetunde", "alade", "LECTURER", "DEPARTMENT", "CSC");
export const ACCOUNTING_LECTURER = staff("accLecturer", "Dr Halima Bako", "halima", "bako", "LECTURER", "DEPARTMENT", "ACC");

/** Invited on camera by hand in video 3. */
export const INVITED_BY_HAND = LECTURER;
/** Invited from one CSV file in video 3. */
export const INVITED_BY_CSV = [DIRECTOR, COORDINATOR, HOD, DEAN, EXAM_OFFICER, REGISTRY, MANAGEMENT, FACILITATOR, MATHS_LECTURER, GST_LECTURER, ACCOUNTING_LECTURER];

// ---------------------------------------------------------------- the calendar (2026/2027, the 1st semester running now)
export const SESSION = "2026/2027";
export const CALENDAR = {
  first: { startsOn: "2026-10-05", endsOn: "2027-02-26", opensOn: "2026-11-16", closesOn: "2026-12-18", lateClosesOn: "2027-01-08" },
  second: { startsOn: "2027-03-15", endsOn: "2027-07-30" },
};

// ---------------------------------------------------------------- academic structure and courses
export const STRUCTURE_CSV = [
  "faculty_name,faculty_code,department_name,department_code,programme_name,programme_code,degree,duration_years,entry_levels",
  "Faculty of Science,SCI,Department of Computer Science,CSC,B.Sc. Computer Science,BSC-CSC,B.Sc.,4,100;200",
  "Faculty of Science,SCI,Department of Mathematics,MTH,B.Sc. Mathematics,BSC-MTH,B.Sc.,4,100;200",
  "Faculty of Management Sciences,MGS,Department of Accounting,ACC,B.Sc. Accounting,BSC-ACC,B.Sc.,4,100;200",
];

/** [code, title, units, level, semester, [[programme, kind], …]] */
export const COURSES = [
  ["CSC 201", "Computer Programming I", 3, 200, 1, [["BSC-CSC", "compulsory"]]],
  ["CSC 203", "Discrete Structures", 3, 200, 1, [["BSC-CSC", "compulsory"]]],
  ["CSC 205", "Introduction to Web Design", 2, 200, 1, [["BSC-CSC", "elective"]]],
  ["MTH 201", "Mathematical Methods I", 3, 200, 1, [["BSC-CSC", "compulsory"], ["BSC-MTH", "compulsory"]]],
  ["STA 201", "Statistics for Physical Sciences", 3, 200, 1, [["BSC-CSC", "elective"], ["BSC-MTH", "compulsory"]]],
  ["GST 201", "Nigerian Peoples and Culture", 2, 200, 1, [["BSC-CSC", "compulsory"], ["BSC-MTH", "compulsory"], ["BSC-ACC", "compulsory"]]],
  ["ACC 201", "Financial Accounting I", 3, 200, 1, [["BSC-ACC", "compulsory"]]],
  ["CSC 202", "Computer Programming II", 3, 200, 2, [["BSC-CSC", "compulsory"]]],
  ["CSC 204", "Data Structures", 3, 200, 2, [["BSC-CSC", "compulsory"]]],
  ["MTH 202", "Mathematical Methods II", 3, 200, 2, [["BSC-CSC", "compulsory"], ["BSC-MTH", "compulsory"]]],
  ["GST 202", "Peace and Conflict Resolution", 2, 200, 2, [["BSC-CSC", "compulsory"], ["BSC-MTH", "compulsory"], ["BSC-ACC", "compulsory"]]],
  ["ACC 202", "Financial Accounting II", 3, 200, 2, [["BSC-ACC", "compulsory"]]],
];
/** Added by hand on camera in video 2; the rest come from the CSV file. */
export const COURSES_BY_HAND = ["CSC 201"];

export function catalogueCsv(codes) {
  const rows = ["code,title,units,level,semester,programme_code,kind"];
  for (const [code, title, units, level, semester, offered] of COURSES) {
    if (!codes.includes(code)) continue;
    for (const [programme, kind] of offered) rows.push(`${code},${title},${units},${level},${semester},${programme},${kind}`);
  }
  return rows;
}

/** Who teaches what (video 3 assigns CSC 201 on camera; the rest are set the same way before the take). */
export const TEACHES = {
  "CSC 201": LECTURER, "CSC 203": LECTURER, "CSC 205": LECTURER, "CSC 202": LECTURER, "CSC 204": LECTURER,
  "MTH 201": MATHS_LECTURER, "STA 201": MATHS_LECTURER, "MTH 202": MATHS_LECTURER,
  "GST 201": GST_LECTURER, "GST 202": GST_LECTURER,
  "ACC 201": ACCOUNTING_LECTURER, "ACC 202": ACCOUNTING_LECTURER,
};

// ---------------------------------------------------------------- study centres
export const AKURE = {
  name: "Akure Study Centre", code: "AKR", state: "Ondo", address: "Wesley ODeL Building, Oba Adesida Road, Akure", phone: "0803 555 0142",
  rooms: [{ name: "CBT Lab 1", seats: 40, computers: 30 }, { name: "Tutorial Room 2", seats: 60, computers: 0 }],
};
export const IKEJA = {
  name: "Lagos (Ikeja) Study Centre", code: "IKJ", state: "Lagos", address: "12 Allen Avenue, Ikeja, Lagos", phone: "0803 555 0188",
  rooms: [{ name: "Lecture Room A", seats: 50, computers: 0 }],
};

// Unit limits per level (registration rules): 200L students take 12 to 15 units, at most 2 electives.
export const UNIT_LIMITS = { level: 200, minUnits: 12, maxUnits: 15, maxElectives: 2 };

// ---------------------------------------------------------------- students (200L, admitted 2025)
const student = (first, surname, number, programme, centre) => ({
  first,
  surname,
  name: `${first} ${surname}`,
  matric: `WU/ODL/25/${number}`,
  programme,
  centre,
  email: `${first}.${surname}@${STUDENT_DOMAIN}`.toLowerCase(),
});
export const ADEOLA = student("Adeola", "Okafor", "0101", "BSC-CSC", "AKR");
export const STUDENTS = [
  ADEOLA,
  student("Chukwuemeka", "Eze", "0102", "BSC-CSC", "AKR"),
  student("Zainab", "Musa", "0103", "BSC-CSC", "AKR"),
  student("Tobiloba", "Ogunleye", "0104", "BSC-CSC", "AKR"),
  student("Ifeoma", "Nwosu", "0105", "BSC-CSC", "IKJ"),
  student("Babatunde", "Fashola", "0106", "BSC-CSC", "IKJ"),
  student("Amina", "Yusuf", "0107", "BSC-MTH", "IKJ"),
  student("Oluwaseun", "Adeyemo", "0108", "BSC-ACC", "IKJ"),
];
