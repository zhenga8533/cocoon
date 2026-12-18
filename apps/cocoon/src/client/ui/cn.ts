import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/** Joins class names; later Tailwind classes win over earlier ones that set the same thing. */
export const cn = (...classes: ClassValue[]) => twMerge(clsx(classes));
