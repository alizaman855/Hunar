import type { ActivityType, Channel, LeadSource, LeadStatus, LeadType } from "@prisma/client";

/**
 * Client-safe enum values and labels. Values are checked against the Prisma enums
 * at compile time (`satisfies`), so a schema change breaks the build here.
 */

export const LEAD_STATUSES = [
  "NOT_CONTACTED",
  "MESSAGED",
  "REPLIED",
  "QUOTED",
  "SAMPLE_SENT",
  "ORDER",
  "LOST",
] as const satisfies readonly LeadStatus[];

export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
  NOT_CONTACTED: "Not contacted",
  MESSAGED: "Messaged",
  REPLIED: "Replied",
  QUOTED: "Quoted",
  SAMPLE_SENT: "Sample sent",
  ORDER: "Order",
  LOST: "Lost",
};

/** Tailwind classes for status pills (readable in light and dark). */
export const LEAD_STATUS_CLASS: Record<LeadStatus, string> = {
  NOT_CONTACTED: "bg-muted text-muted-foreground",
  MESSAGED: "bg-tone-ink-soft text-tone-ink",
  REPLIED: "bg-tone-ochre-soft text-tone-ochre",
  QUOTED: "bg-tone-tan-soft text-tone-tan",
  SAMPLE_SENT: "bg-tone-saddle-soft text-tone-saddle",
  ORDER: "bg-tone-olive-soft text-tone-olive",
  LOST: "bg-tone-oxblood-soft text-tone-oxblood",
};

export const LEAD_TYPES = [
  "GYM",
  "BRAND",
  "SHOP",
  "DISTRIBUTOR",
  "AMAZON_SELLER",
  "FITNESS_STUDIO",
  "BARBER_SHOP",
  "SALON",
  "DENTAL_SUPPLIER",
  "OTHER",
] as const satisfies readonly LeadType[];

export const LEAD_TYPE_LABEL: Record<LeadType, string> = {
  GYM: "Gym",
  BRAND: "Brand",
  SHOP: "Shop",
  DISTRIBUTOR: "Distributor",
  AMAZON_SELLER: "Amazon seller",
  FITNESS_STUDIO: "Fitness studio",
  BARBER_SHOP: "Barber shop",
  SALON: "Salon",
  DENTAL_SUPPLIER: "Dental supplier",
  OTHER: "Other",
};

export const LEAD_SOURCES = [
  "INSTAGRAM",
  "GOOGLE",
  "IMPORTYETI",
  "AMAZON",
  "ETSY",
  "LINKEDIN",
  "REFERRAL",
  "TRADE_FAIR",
  "OTHER",
] as const satisfies readonly LeadSource[];

export const LEAD_SOURCE_LABEL: Record<LeadSource, string> = {
  INSTAGRAM: "Instagram",
  GOOGLE: "Google",
  IMPORTYETI: "ImportYeti",
  AMAZON: "Amazon",
  ETSY: "Etsy",
  LINKEDIN: "LinkedIn",
  REFERRAL: "Referral",
  TRADE_FAIR: "Trade fair",
  OTHER: "Other",
};

export const CHANNELS = ["INSTAGRAM_DM", "EMAIL", "WHATSAPP", "PHONE", "OTHER"] as const satisfies readonly Channel[];

export const CHANNEL_LABEL: Record<Channel, string> = {
  INSTAGRAM_DM: "Instagram DM",
  EMAIL: "Email",
  WHATSAPP: "WhatsApp",
  PHONE: "Call",
  OTHER: "Other",
};

export const ACTIVITY_LABEL: Record<ActivityType, string> = {
  DM_SENT: "DM sent",
  EMAIL_SENT: "Email sent",
  EMAIL_REPLY: "Email reply",
  WHATSAPP: "WhatsApp",
  CALL: "Call",
  NOTE: "Note",
  STATUS_CHANGE: "Status changed",
  QUOTE_SENT: "Quote sent",
  SAMPLE_SENT: "Sample sent",
};

/** Activities a user can log by hand from the lead page. */
export const LOGGABLE_ACTIVITIES = ["DM_SENT", "WHATSAPP", "CALL", "NOTE"] as const satisfies readonly ActivityType[];
export type LoggableActivity = (typeof LOGGABLE_ACTIVITIES)[number];

/** Days after a first contact before the follow-up is due. */
export const FIRST_FOLLOW_UP_DAYS = 3;
