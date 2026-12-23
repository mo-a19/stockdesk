import { z } from "zod";
import { currencies } from "@/lib/money";

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));
const password = z.string().min(10, "Use at least 10 characters.").max(128, "Use 128 characters or fewer.");
const personName = z.string().trim().min(2, "Enter your name.").max(80, "Keep your name under 80 characters.");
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
  name: personName,
  companyName,
  email,
  password,
});

export const createWorkspaceSchema = z.object({ companyName });

/** Signing up with an invite link: the company already exists. */
export const joinSchema = signUpSchema.omit({ companyName: true });

export const nameSchema = z.object({ name: personName });

export const passwordSchema = z
  .object({ currentPassword: z.string().min(1, "Enter your current password.").max(128), newPassword: password })
  .refine((input) => input.currentPassword !== input.newPassword, {
    path: ["newPassword"],
    message: "Choose a password you don't use yet.",
  });

export const inviteSchema = z.object({
  label: z.string().trim().min(1, "Enter who this link is for.").max(80, "Keep this under 80 characters."),
  role: z.enum(["admin", "manager", "staff"], "Choose a role."),
});
export type InviteInput = z.output<typeof inviteSchema>;

const line = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`);
export const companySchema = z.object({
  name: companyName,
  email: z.union([z.literal(""), email]),
  phone: line(40),
  address: line(300),
  taxNumber: line(40),
  /** Left out when the currency can't be changed any more. */
  currency: z.enum(currencies, "Choose a currency.").optional(),
});
export type CompanyInput = z.output<typeof companySchema>;
