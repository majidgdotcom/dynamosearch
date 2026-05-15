import { z } from 'zod';

export const CreatePersonSchema = z.object({
  firstName:    z.string().min(1).max(100).trim(),
  lastName:     z.string().min(1).max(100).trim(),
  email:        z.string().email().toLowerCase().trim(),
  phone:        z.string().min(1).max(30).trim(),
  placeOfBirth: z.string().min(1).max(150).trim(),
  job:          z.string().min(1).max(150).trim(),
});

export const UpdatePersonSchema = z.object({
  firstName:    z.string().min(1).max(100).trim().optional(),
  lastName:     z.string().min(1).max(100).trim().optional(),
  email:        z.string().email().toLowerCase().trim().optional(),
  phone:        z.string().min(1).max(30).trim().optional(),
  placeOfBirth: z.string().min(1).max(150).trim().optional(),
  job:          z.string().min(1).max(150).trim().optional(),
});

export const ListPeopleQuerySchema = z.object({
  limit:   z.coerce.number().int().min(1).max(50).default(20),
  lastKey: z.string().optional(),
});

export const TextSearchQuerySchema = z.object({
  q:      z.string().min(1).max(200).trim(),
  limit:  z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().optional(),
});

export type CreatePersonInput  = z.infer<typeof CreatePersonSchema>;
export type UpdatePersonInput  = z.infer<typeof UpdatePersonSchema>;
export type ListPeopleQuery    = z.infer<typeof ListPeopleQuerySchema>;
export type TextSearchQuery    = z.infer<typeof TextSearchQuerySchema>;
