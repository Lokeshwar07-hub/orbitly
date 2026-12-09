import { z } from "zod";

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Date must be a valid calendar date.");

export const dashboardQuerySchema = z.object({
  from: dateOnly.optional(),
  to: dateOnly.optional(),
}).strict().refine((range) => !range.from || !range.to || range.from <= range.to, {
  message: "Start date must be on or before end date.",
});

export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;
