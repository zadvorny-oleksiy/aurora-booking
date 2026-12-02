import { z } from "zod";

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address.").max(254, "Email is too long."));

export const signInSchema = z.object({
  email,
  // 72 bytes is the bcrypt limit used by Supabase Auth.
  password: z.string().min(1, "Enter your password.").max(72, "Password is too long."),
});

export const signUpSchema = z.object({
  fullName: z.string().trim().min(1, "Enter your name.").max(100, "Name is too long."),
  email,
  password: z.string().min(8, "Use at least 8 characters.").max(72, "Use at most 72 characters."),
});

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;
