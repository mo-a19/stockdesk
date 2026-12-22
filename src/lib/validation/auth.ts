import { z } from "zod";

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));
const companyName = z
  .string()
  .trim()
  .min(2, "Enter your company name.")
  .max(80, "Keep the company name under 80 characters.");

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password.").max(128),
});

export const signUpSchema = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(80, "Keep your name under 80 characters."),
  companyName,
  email,
  password: z
    .string()
    .min(10, "Use at least 10 characters.")
    .max(128, "Use 128 characters or fewer."),
});

export const createWorkspaceSchema = z.object({ companyName });
