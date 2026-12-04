import { z } from "zod";

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("emailInvalid").max(254, "emailTooLong"));

export const signInSchema = z.object({
  email,
  // 72 bytes is the bcrypt limit used by Supabase Auth.
  password: z.string().min(1, "passwordRequired").max(72, "passwordTooLong"),
});

export const signUpSchema = z.object({
  fullName: z.string().trim().min(1, "nameRequired").max(100, "nameTooLong"),
  email,
  password: z.string().min(8, "passwordShort").max(72, "passwordLong"),
});

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;
