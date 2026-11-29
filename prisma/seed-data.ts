import type { TemplateCategory } from "@prisma/client";

/**
 * Starting copy for the default templates. These are drafts: edit them in the app.
 * Variables: {{contactPerson}} {{businessName}} {{productInterest}} {{personalLine}} {{signature}}
 * The opt-out line (Settings.unsubscribeText) is appended automatically at send time.
 */

export type SeedTemplate = { key: TemplateKey; name: string; subject: string; body: string; category: TemplateCategory };
export type TemplateKey = "first" | "follow1" | "follow2" | "final";

export type SeedWorkspace = {
  handle: string;
  slug: string;
  name: string;
  description: string;
  color: string;
  sortOrder: number;
  fromName: string;
  signature: string;
  pitch: { offer: string; audience: string; sampleLine: string };
};

export const WORKSPACES: SeedWorkspace[] = [
  {
    handle: "thehunar.pk",
    fromName: "TheHunar",
    slug: "thehunar-pk",
    name: "Hunar — Leather & Fight Gear",
    description: "Main brand: leather jackets, boxing/MMA gloves and fight gear",
    color: "#B8975A",
    sortOrder: 0,
    signature: "TheHunar\nLeather & fight gear · Sialkot, Pakistan\ninstagram.com/thehunar.pk",
    pitch: {
      offer: "private-label boxing gloves, MMA gear and leather jackets",
      audience: "gyms and fight brands",
      sampleLine: "check the stitching, padding and print quality",
    },
  },
  {
    handle: "thehunarleather",
    fromName: "TheHunar Leather",
    slug: "thehunarleather",
    name: "Hunar Leather (Outreach)",
    description: "Older page used for DM outreach",
    color: "#8C6A43",
    sortOrder: 1,
    signature: "TheHunar Leather\nLeather & fight gear · Sialkot, Pakistan\ninstagram.com/thehunarleather",
    pitch: {
      offer: "private-label leather jackets and fight gear",
      audience: "small brands and shops",
      sampleLine: "check the leather, stitching and finish",
    },
  },
  {
    handle: "hunarinstruments",
    fromName: "Hunar Instruments",
    slug: "hunarinstruments",
    name: "Hunar Instruments",
    description: "Barber, beauty & dental instruments",
    color: "#5E8C8A",
    sortOrder: 2,
    signature: "Hunar Instruments\nBarber, beauty & dental instruments · Sialkot, Pakistan\ninstagram.com/hunarinstruments",
    pitch: {
      offer: "barber, beauty and dental instruments with your branding",
      audience: "salons, barber suppliers and distributors",
      sampleLine: "check the steel, edge and finish",
    },
  },
];

export function templatesFor(ws: SeedWorkspace): SeedTemplate[] {
  const subject = "{{productInterest}} for {{businessName}}";
  return [
    {
      key: "first",
      name: "First touch",
      category: "FIRST_TOUCH",
      subject,
      body: [
        "Hi {{contactPerson}},",
        "",
        "{{personalLine}}",
        "",
        `I'm with Hunar, a manufacturer in Sialkot, Pakistan. We make ${ws.pitch.offer} for ${ws.pitch.audience}: your logo, your specs, and small minimum orders.`,
        "",
        "Would it help if I sent a few photos and a price sheet for {{productInterest}}?",
        "",
        "{{signature}}",
      ].join("\n"),
    },
    {
      key: "follow1",
      name: "Follow-up 1",
      category: "FOLLOW_UP",
      subject: `Re: ${subject}`,
      body: [
        "Hi {{contactPerson}},",
        "",
        "Just bumping this in case it got buried. Happy to send a quick price sheet for {{productInterest}}, no commitment.",
        "",
        "{{signature}}",
      ].join("\n"),
    },
    {
      key: "follow2",
      name: "Follow-up 2 (value)",
      category: "FOLLOW_UP",
      subject: `Re: ${subject}`,
      body: [
        "Hi {{contactPerson}},",
        "",
        `Most brands we work with start with one branded sample so they can ${ws.pitch.sampleLine} before placing an order.`,
        "",
        "If that's useful, I can put together a sample of {{productInterest}} for {{businessName}}. Want me to send the details?",
        "",
        "{{signature}}",
      ].join("\n"),
    },
    {
      key: "final",
      name: "Final check-in",
      category: "FOLLOW_UP",
      subject: `Re: ${subject}`,
      body: [
        "Hi {{contactPerson}},",
        "",
        "I'll stop following up after this one. If {{productInterest}} comes up for {{businessName}} later, just reply here and I'll send prices the same day.",
        "",
        "All the best,",
        "{{signature}}",
      ].join("\n"),
    },
  ];
}

export const DEFAULT_SEQUENCE = {
  name: "Default outreach (4 steps)",
  description: "Day 0 first touch → Day 3 follow-up → Day 7 value follow-up → Day 14 final check-in",
  // delayDays = days after the PREVIOUS step was actually sent (Day 0 / 3 / 7 / 14 when on time).
  steps: [
    { order: 0, delayDays: 0, template: "first" },
    { order: 1, delayDays: 3, template: "follow1" },
    { order: 2, delayDays: 4, template: "follow2" },
    { order: 3, delayDays: 7, template: "final" },
  ] satisfies { order: number; delayDays: number; template: TemplateKey }[],
};

/** Starter Instagram DM scripts (same {{variables}} as email). Edit them in Outreach → DM templates. */
export const DM_TEMPLATES: { name: string; body: string }[] = [
  {
    name: "First DM",
    body: "Hey {{contactPerson}}! {{personalLine}} We make {{productInterest}} in Sialkot for brands like {{businessName}}, with custom logos and low minimums. Want me to send a few photos and prices?",
  },
  {
    name: "Follow-up DM",
    body: "Hi {{contactPerson}}, just checking you saw my message about {{productInterest}}. Happy to send samples if useful.",
  },
];
