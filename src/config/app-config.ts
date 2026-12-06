import packageJson from "../../package.json";

const currentYear = new Date().getFullYear();

export const APP_CONFIG = {
  name: "AI-HR Portal",
  version: packageJson.version,
  copyright: `© ${currentYear}, AI-HR Portal.`,
  meta: {
    title: "AI-HR Portal | Gemini Resume Screening & Recruitment",
    description:
      "AI-powered HR recruitment portal with Google Drive CV storage, Gemini 0-100 rubric scoring, and Supabase candidate ranking.",
  },
};
