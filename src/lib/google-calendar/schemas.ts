import { z } from "zod";

/**
 * The shape of what Google returns, checked before anyone reads it. Only the
 * fields this app uses are declared; the rest is dropped by zod, so a field
 * Google adds tomorrow never reaches a screen or a log by accident.
 */

export const tokenResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().int().positive(),
  /** Only on the first consent, or with `prompt=consent`. */
  refresh_token: z.string().min(1).optional(),
  scope: z.string().default(""),
  token_type: z.string().optional(),
});
export type TokenResponse = z.infer<typeof tokenResponseSchema>;

/** 204 of a delete, `{}` of the revoke endpoint. */
export const emptySchema = z.object({});

export const calendarListEntrySchema = z.object({
  id: z.string().min(1),
  summary: z.string().default(""),
  summaryOverride: z.string().optional(),
  primary: z.boolean().optional(),
  /** `freeBusyReader`, `reader`, `writer`, `owner`; a new one must not break the list. */
  accessRole: z.string(),
  timeZone: z.string().optional(),
  backgroundColor: z.string().optional(),
  deleted: z.boolean().optional(),
});
export type CalendarListEntry = z.infer<typeof calendarListEntrySchema>;

export const calendarListSchema = z.object({
  items: z.array(calendarListEntrySchema).default([]),
  nextPageToken: z.string().optional(),
});

export const calendarSchema = z.object({
  id: z.string().min(1),
  summary: z.string().default(""),
  timeZone: z.string().optional(),
});

/** `dateTime` for a timed compromisso, `date` (yyyy-mm-dd) for an all-day one. */
const eventTimeSchema = z.object({
  dateTime: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  timeZone: z.string().optional(),
});

export const eventSchema = z.object({
  id: z.string().min(1),
  etag: z.string().optional(),
  status: z.enum(["confirmed", "tentative", "cancelled"]).default("confirmed"),
  summary: z.string().optional(),
  description: z.string().optional(),
  location: z.string().optional(),
  htmlLink: z.string().optional(),
  start: eventTimeSchema.optional(),
  end: eventTimeSchema.optional(),
  /** Present on an instance of a recurring compromisso. */
  recurringEventId: z.string().optional(),
  attendees: z.array(z.object({ email: z.string().optional(), self: z.boolean().optional() })).optional(),
  transparency: z.enum(["opaque", "transparent"]).optional(),
  extendedProperties: z
    .object({ private: z.record(z.string(), z.string()).optional() })
    .optional(),
});
export type GoogleEvent = z.infer<typeof eventSchema>;

export const eventListSchema = z.object({
  items: z.array(eventSchema).default([]),
  nextPageToken: z.string().optional(),
  timeZone: z.string().optional(),
});
