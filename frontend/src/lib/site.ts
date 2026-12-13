// Single place for links the landing page points to, so they change without touching sections.
export const AUTH_ROUTES = { login: "/login", signup: "/register" } as const;

export const CREATOR = {
  name: "Lokeshwar Sikarwar",
  initials: "LS",
  role: "Full-Stack Developer | Computer Science Student",
  email: "lokeshwarwork007@gmail.com",
  linkedin: "https://www.linkedin.com/in/lokeshwar-sikarwar-a3084327a",
  portfolio: "https://lokeshwar-portfolio-eight.vercel.app/",
  github: "https://github.com/Lokeshwar07-hub",
} as const;

export const TECH_STACK = [
  "React",
  "TypeScript",
  "Tailwind CSS",
  "Node.js",
  "Express",
  "PostgreSQL",
  "Prisma",
  "RESTAPIs",
] as const;

export const NAV_LINKS = [
  { label: "Features", href: "#features" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "Product", href: "#product" },
  { label: "About", href: "#about" },
  { label: "Creator", href: "#creator" },
] as const;
