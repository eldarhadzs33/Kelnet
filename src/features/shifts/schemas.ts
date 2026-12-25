import { z } from "zod";

const time24 = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Vrijeme u formatu HH:MM (00:00–23:59).");

export const shiftSchema = z
  .object({
    name: z.string().trim().min(2, "Naziv je obavezan.").max(40),
    startTime: time24,
    endTime: time24,
  })
  .refine((s) => s.startTime !== s.endTime, {
    message: "Početak i kraj smjene ne mogu biti isti.",
    path: ["endTime"],
  });
export type ShiftInput = z.infer<typeof shiftSchema>;

const tableNumber = z.number().int("Broj stola je cijeli broj.").min(1, "Najmanji broj stola je 1.").max(999);

export const assignmentSchema = z
  .object({
    membershipId: z.string().uuid("Odaberite konobara."),
    tableFrom: tableNumber,
    tableTo: tableNumber,
  })
  .refine((a) => a.tableFrom <= a.tableTo, {
    message: "Prvi sto mora biti manji ili jednak posljednjem.",
    path: ["tableTo"],
  });
export type AssignmentInput = z.infer<typeof assignmentSchema>;
