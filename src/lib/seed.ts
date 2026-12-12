import { addDays } from "@/domain/deadlines";
import { shiftCalendarDays, todayInLagos } from "@/domain/dates";
import type { Stage } from "@/domain/workflow";
import { isTerminal } from "@/domain/workflow";
import { nextRef } from "./cases";
import { textCell, withTransaction, type Query } from "./db";

const ACTOR = "sample@example.test";

type SampleEvent = {
  action: string;
  from: string | null;
  to: Stage;
  daysAgo: number;
  channel?: string | null;
  note?: string;
};

type Sample = {
  complainant: string;
  complainantEmail: string;
  phone: string;
  respondent: string;
  respondentEmail: string;
  address: string;
  summary: string;
  sector: string;
  stage: Stage;
  receivedDaysAgo: number;
  events: SampleEvent[];
  clock: "none" | "respondent" | "reminder";
  clockDaysAgo: number;
};

const SAMPLES: Sample[] = [
  {
    complainant: "Amaka Okonkwo (sample)",
    complainantEmail: "amaka.sample@example.test",
    phone: "08030000001",
    respondent: "Example Retail Ltd",
    respondentEmail: "care@example-retail.test",
    address: "14 Sample Market Road, Enugu",
    summary:
      "SAMPLE. A blender bought last month gives a shock when it is plugged in. The shop refused a replacement.",
    sector: "E-commerce and retail",
    stage: "received",
    receivedDaysAgo: 1,
    clock: "none",
    clockDaysAgo: 0,
    events: [{ action: "opened", from: null, to: "received", daysAgo: 1, note: "Pasted from the portal. Fictional sample." }],
  },
  {
    complainant: "Chinedu Bello (sample)",
    complainantEmail: "chinedu.sample@example.test",
    phone: "08030000002",
    respondent: "Sample Power Cooperative",
    respondentEmail: "customers@sample-power.test",
    address: "2 Grid Close, Ikeja, Lagos",
    summary: "SAMPLE. Three months of estimated bills after the meter was already installed. The office has not reconciled them.",
    sector: "Electricity",
    stage: "acknowledged",
    receivedDaysAgo: 4,
    clock: "none",
    clockDaysAgo: 0,
    events: [
      { action: "opened", from: null, to: "received", daysAgo: 4 },
      { action: "send_acknowledgement", from: "received", to: "acknowledged", daysAgo: 3, channel: "portal", note: "Acknowledgement pasted to the portal." },
    ],
  },
  {
    complainant: "Fatima Sule (sample)",
    complainantEmail: "fatima.sample@example.test",
    phone: "08030000003",
    respondent: "Northwind Telecoms Sample Ltd",
    respondentEmail: "complaints@northwind-sample.test",
    address: "8 Mast Street, Abuja",
    summary: "SAMPLE. Airtime was deducted for a data plan that never activated. The shop and the network each say the other should refund it.",
    sector: "Telecommunications",
    stage: "with_respondent",
    receivedDaysAgo: 9,
    clock: "respondent",
    clockDaysAgo: 7,
    events: [
      { action: "opened", from: null, to: "received", daysAgo: 9 },
      { action: "send_acknowledgement", from: "received", to: "acknowledged", daysAgo: 8, channel: "portal" },
      { action: "send_to_respondent", from: "acknowledged", to: "with_respondent", daysAgo: 7, channel: "email", note: "Emailed the complaint. 7-day clock started." },
    ],
  },
  {
    complainant: "Tunde Bakare (sample)",
    complainantEmail: "tunde.sample@example.test",
    phone: "08030000004",
    respondent: "Sample Airways Ltd",
    respondentEmail: "",
    address: "1 Apron Road, Ikeja, Lagos",
    summary: "SAMPLE. A paid seat was cancelled at the gate and the fare has not been returned. No email for the airline desk, so the letter went by hand.",
    sector: "Aviation",
    stage: "with_respondent",
    receivedDaysAgo: 14,
    clock: "respondent",
    clockDaysAgo: 10,
    events: [
      { action: "opened", from: null, to: "received", daysAgo: 14 },
      { action: "send_acknowledgement", from: "received", to: "acknowledged", daysAgo: 13, channel: "portal" },
      { action: "send_to_respondent", from: "acknowledged", to: "with_respondent", daysAgo: 10, channel: "letter", note: "No email on file. Physical letter dispatched." },
    ],
  },
  {
    complainant: "Ngozi Eze (sample)",
    complainantEmail: "ngozi.sample@example.test",
    phone: "08030000005",
    respondent: "Harbour Bank Sample Plc",
    respondentEmail: "resolve@harbour-sample.test",
    address: "Marina Sample House, Lagos",
    summary: "SAMPLE. A transfer left the account and never arrived. The bank said it was investigating and then went quiet.",
    sector: "Banking and finance",
    stage: "reminder_sent",
    receivedDaysAgo: 20,
    clock: "reminder",
    clockDaysAgo: 5,
    events: [
      { action: "opened", from: null, to: "received", daysAgo: 20 },
      { action: "send_acknowledgement", from: "received", to: "acknowledged", daysAgo: 19, channel: "portal" },
      { action: "send_to_respondent", from: "acknowledged", to: "with_respondent", daysAgo: 16, channel: "email" },
      { action: "send_reminder", from: "with_respondent", to: "reminder_sent", daysAgo: 5, channel: "email", note: "No reply. Reminder gives 5 more days." },
    ],
  },
  {
    complainant: "Ifeoma Nwankwo (sample)",
    complainantEmail: "ifeoma.sample@example.test",
    phone: "08030000006",
    respondent: "Sample Estates Ltd",
    respondentEmail: "hello@sample-estates.test",
    address: "9 Layout Crescent, Port Harcourt",
    summary: "SAMPLE. A deposit was taken for a generator that was not delivered, and the company stopped answering.",
    sector: "Real estate and housing",
    stage: "reminder_sent",
    receivedDaysAgo: 30,
    clock: "reminder",
    clockDaysAgo: 8,
    events: [
      { action: "opened", from: null, to: "received", daysAgo: 30 },
      { action: "send_acknowledgement", from: "received", to: "acknowledged", daysAgo: 28, channel: "portal" },
      { action: "send_to_respondent", from: "acknowledged", to: "with_respondent", daysAgo: 24, channel: "email" },
      { action: "send_reminder", from: "with_respondent", to: "reminder_sent", daysAgo: 8, channel: "letter", note: "Reminder posted. Still nothing back." },
    ],
  },
  {
    complainant: "Kunle Adeyemi (sample)",
    complainantEmail: "kunle.sample@example.test",
    phone: "08030000007",
    respondent: "FreshMart Sample Ltd",
    respondentEmail: "care@freshmart-sample.test",
    address: "4 Cold Room Street, Ibadan",
    summary: "SAMPLE. Tinned milk was sold past the date on the tin. The shop has now offered a refund.",
    sector: "Food and beverages",
    stage: "pending_confirmation",
    receivedDaysAgo: 12,
    clock: "none",
    clockDaysAgo: 0,
    events: [
      { action: "opened", from: null, to: "received", daysAgo: 12 },
      { action: "send_acknowledgement", from: "received", to: "acknowledged", daysAgo: 11, channel: "portal" },
      { action: "send_to_respondent", from: "acknowledged", to: "with_respondent", daysAgo: 10, channel: "email" },
      { action: "respondent_will_resolve", from: "with_respondent", to: "pending_confirmation", daysAgo: 6, note: "Shop says the refund will be paid this week. Forwarded on the portal for confirmation." },
    ],
  },
  {
    complainant: "Halima Musa (sample)",
    complainantEmail: "halima.sample@example.test",
    phone: "08030000008",
    respondent: "Sample Clinic Ltd",
    respondentEmail: "frontdesk@sample-clinic.test",
    address: "6 Ward Lane, Kano",
    summary: "SAMPLE. A paid test result was never issued, and the clinic says the sample was not theirs.",
    sector: "Healthcare",
    stage: "awaiting_complainant",
    receivedDaysAgo: 15,
    clock: "none",
    clockDaysAgo: 0,
    events: [
      { action: "opened", from: null, to: "received", daysAgo: 15 },
      { action: "send_acknowledgement", from: "received", to: "acknowledged", daysAgo: 14, channel: "portal" },
      { action: "send_to_respondent", from: "acknowledged", to: "with_respondent", daysAgo: 13, channel: "email" },
      { action: "respondent_disputes", from: "with_respondent", to: "awaiting_complainant", daysAgo: 4, note: "Clinic denies the receipt. Reply forwarded to the complainant." },
    ],
  },
  {
    complainant: "Emeka Obi (sample)",
    complainantEmail: "emeka.sample@example.test",
    phone: "08030000009",
    respondent: "Campus Books Sample",
    respondentEmail: "orders@campus-books-sample.test",
    address: "18 Library Road, Nsukka",
    summary: "SAMPLE. A textbook paid for online was a different edition from the one advertised. The complainant has rejected the partial refund.",
    sector: "Education",
    stage: "awaiting_respondent_final",
    receivedDaysAgo: 18,
    clock: "none",
    clockDaysAgo: 0,
    events: [
      { action: "opened", from: null, to: "received", daysAgo: 18 },
      { action: "send_acknowledgement", from: "received", to: "acknowledged", daysAgo: 17, channel: "portal" },
      { action: "send_to_respondent", from: "acknowledged", to: "with_respondent", daysAgo: 16, channel: "email" },
      { action: "respondent_will_resolve", from: "with_respondent", to: "pending_confirmation", daysAgo: 9, note: "Seller offered half the price back." },
      { action: "resolution_unsatisfactory", from: "pending_confirmation", to: "awaiting_respondent_final", daysAgo: 3, note: "Complainant wants the book exchanged or the full sum returned. Sent back for a final response." },
    ],
  },
  {
    complainant: "Aisha Danjuma (sample)",
    complainantEmail: "aisha.sample@example.test",
    phone: "08030000010",
    respondent: "Sample Bus Lines Ltd",
    respondentEmail: "hello@sample-bus.test",
    address: "3 Park Gate, Kaduna",
    summary: "SAMPLE. Luggage paid for as cargo did not arrive with the bus. Both sides still disagree about the value.",
    sector: "Transport",
    stage: "mediation",
    receivedDaysAgo: 25,
    clock: "none",
    clockDaysAgo: 0,
    events: [
      { action: "opened", from: null, to: "received", daysAgo: 25 },
      { action: "send_acknowledgement", from: "received", to: "acknowledged", daysAgo: 24, channel: "portal" },
      { action: "send_to_respondent", from: "acknowledged", to: "with_respondent", daysAgo: 22, channel: "email" },
      { action: "respondent_disputes", from: "with_respondent", to: "awaiting_complainant", daysAgo: 14, note: "Company says the luggage was not tagged." },
      { action: "record_complainant_reply", from: "awaiting_complainant", to: "awaiting_respondent_final", daysAgo: 8, note: "Complainant sent the receipt and a photo of the tag." },
      { action: "schedule_mediation", from: "awaiting_respondent_final", to: "mediation", daysAgo: 2, note: "No agreement. Mediation to be fixed." },
    ],
  },
  {
    complainant: "Blessing Okoro (sample)",
    complainantEmail: "blessing.sample@example.test",
    phone: "08030000011",
    respondent: "Sample Hotels Ltd",
    respondentEmail: "stay@sample-hotels.test",
    address: "5 Beach Road, Calabar",
    summary: "SAMPLE. A prepaid room was given away and the hotel has refunded the guest. The guest confirmed that is enough.",
    sector: "Hospitality",
    stage: "closed_resolved",
    receivedDaysAgo: 21,
    clock: "none",
    clockDaysAgo: 0,
    events: [
      { action: "opened", from: null, to: "received", daysAgo: 21 },
      { action: "send_acknowledgement", from: "received", to: "acknowledged", daysAgo: 20, channel: "portal" },
      { action: "send_to_respondent", from: "acknowledged", to: "with_respondent", daysAgo: 19, channel: "email" },
      { action: "respondent_will_resolve", from: "with_respondent", to: "pending_confirmation", daysAgo: 16, note: "Hotel refunded the room the same day." },
      { action: "complainant_satisfied", from: "pending_confirmation", to: "closed_resolved", daysAgo: 14, note: "Guest confirmed the refund. File closed." },
    ],
  },
  {
    complainant: "Yemi Lawal (sample)",
    complainantEmail: "yemi.sample@example.test",
    phone: "08030000012",
    respondent: "Sample Works Ltd",
    respondentEmail: "hr@sample-works.test",
    address: "7 Factory Road, Aba",
    summary: "SAMPLE. A former employee wants unpaid wages. That is a labour matter, not a consumer complaint.",
    sector: "Other",
    stage: "out_of_mandate",
    receivedDaysAgo: 6,
    clock: "none",
    clockDaysAgo: 0,
    events: [
      { action: "opened", from: null, to: "received", daysAgo: 6 },
      {
        action: "close_out_of_mandate",
        from: "received",
        to: "out_of_mandate",
        daysAgo: 5,
        note: "Unpaid wages. Redirected toward the labour office. Not a consumer right under the Act.",
      },
    ],
  },
];

async function insertSample(query: Query, sample: Sample, today: string): Promise<void> {
  const receivedOn = shiftCalendarDays(today, -sample.receivedDaysAgo);
  const ref = await nextRef(query, receivedOn);
  let deadlineOn: string | null = null;
  let deadlineKind: string | null = null;
  if (sample.clock === "respondent") {
    deadlineOn = addDays(shiftCalendarDays(today, -sample.clockDaysAgo), 7, "calendar", new Set());
    deadlineKind = "respondent_reply";
  } else if (sample.clock === "reminder") {
    deadlineOn = addDays(shiftCalendarDays(today, -sample.clockDaysAgo), 5, "calendar", new Set());
    deadlineKind = "reminder_reply";
  }
  const rows = await query(
    `insert into cases (
      ref, complainant_name, complainant_email, complainant_phone, complainant_address,
      respondent_name, respondent_email, respondent_address, summary, sector, stage, received_on,
      deadline_on, deadline_kind, deadline_mode, is_sample, closed_at
    ) values (
      $1,$2,$3,$4,'',
      $5,$6,$7,$8,$9,$10,$11,
      $12,$13,$14,true, case when $15::boolean then now() else null end
    ) returning id`,
    [
      ref,
      sample.complainant,
      sample.complainantEmail,
      sample.phone,
      sample.respondent,
      sample.respondentEmail,
      sample.address,
      sample.summary,
      sample.sector,
      sample.stage,
      receivedOn,
      deadlineOn,
      deadlineKind,
      deadlineOn ? "calendar" : null,
      isTerminal(sample.stage),
    ],
  );
  const id = textCell(rows[0]?.id);
  for (const event of sample.events) {
    await query(
      `insert into case_events (case_id, action, from_stage, to_stage, note, channel, occurred_on, actor_email)
       values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        id,
        event.action,
        event.from,
        event.to,
        event.note ?? "",
        event.channel ?? null,
        shiftCalendarDays(today, -event.daysAgo),
        ACTOR,
      ],
    );
  }
}

export async function seedSamplesIfEmpty(today = todayInLagos()): Promise<void> {
  await withTransaction(async (query) => {
    await query("select pg_advisory_xact_lock(909001)");
    const flag = await query("select value from settings where key = 'samples_loaded'");
    const value = flag[0] ? textCell(flag[0].value) : "";
    if (value === "yes" || value === "cleared") return;
    const count = await query("select count(*)::text as count from cases");
    if (Number(textCell(count[0]?.count)) > 0) {
      await query(
        `insert into settings (key, value) values ('samples_loaded', 'yes')
         on conflict (key) do update set value = 'yes'`,
      );
      return;
    }
    for (const sample of SAMPLES) await insertSample(query, sample, today);
    await query(
      `insert into settings (key, value) values ('samples_loaded', 'yes')
       on conflict (key) do update set value = 'yes'`,
    );
  });
}
