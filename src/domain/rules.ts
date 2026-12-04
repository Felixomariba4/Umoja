export const UMOJA_RULES_VERSION = "2026-12-01";

export type RuleLocale = "en" | "sw";

export interface UmojaRuleSection {
  id: "kenyan-celebrations" | "paystack-compliance" | "personal-privacy";
  title: Record<RuleLocale, string>;
  items: ReadonlyArray<Record<RuleLocale, string>>;
}

export const UMOJA_RULE_SECTIONS: ReadonlyArray<UmojaRuleSection> = [
  {
    id: "kenyan-celebrations",
    title: {
      en: "1. Kenyan Celebrations & Harambee Rules",
      sw: "1. Kanuni za Sherehe na Harambee za Kenya",
    },
    items: [
      {
        en: "Genuine occasions & honest goals: Every fundraiser must represent a real Kenyan celebration, milestone, or community harambee with an accurate story, target in KES, and end date.",
        sw: "Matukio ya kweli na malengo ya ukweli: Kila mchango lazima uwakilishe sherehe halisi ya Kenya, hatua muhimu, au harambee ya jamii yenye hadithi sahihi, lengo kwa KES, na tarehe ya mwisho.",
      },
      {
        en: "Family & beneficiary consent: You must have explicit consent from the person, family, or community group before publishing—especially for funerals, medical needs, or events involving minors.",
        sw: "Idhini ya familia na mpokeaji: Lazima uwe na idhini ya wazi kutoka kwa mtu, familia, au kikundi kabla ya kuchapisha—hasa kwa mazishi, matibabu, au matukio yanayohusu watoto.",
      },
      {
        en: "Dignity & zero harassment: Stories, updates, photos, and messages must remain respectful and free from hate speech, defamation, or shaming people who cannot contribute.",
        sw: "Heshima na kutokuwepo kwa unyanyasaji: Hadithi, taarifa, picha, na ujumbe lazima viwe vya heshima na bila matamshi ya chuki, kashfa, au kuwadhalilisha wasioweza kuchangia.",
      },
      {
        en: "Transparent pledges vs. paid totals: Non-payment pledges are tracked separately as informal commitments and never count toward confirmed money raised.",
        sw: "Uwazi wa ahadi dhidi ya malipo: Ahadi zisizo za malipo zinarekodiwa kando na hazihesabiwi kamwe kama fedha zilizokusanywa.",
      },
      {
        en: "Lawful appeals & moderation: Fraudulent appeals, impersonation, or unauthorized collections are prohibited. Umoja may hide or suspend reported fundraisers.",
        sw: "Michango halali na uangalizi: Udanganyifu, kujifanya mtu mwingine, au ukusanyaji usio halali ni marufuku. Umoja inaweza kuficha au kusitisha michango iliyoripotiwa.",
      },
    ],
  },
  {
    id: "paystack-compliance",
    title: {
      en: "2. Paystack & Payment Compliance Rules",
      sw: "2. Kanuni za Malipo ya Paystack",
    },
    items: [
      {
        en: "Paystack Acceptable Use: Illegal goods or services, scams, pyramid/ponzi schemes, controlled substances, weapons, counterfeit items, and adult content are strictly prohibited.",
        sw: "Matumizi yanayokubalika ya Paystack: Bidhaa au huduma haramu, utapeli, mipango ya piramidi, dawa za kulevya, silaha, bidhaa bandia, na maudhui ya watu wazima ni marufuku kabisa.",
      },
      {
        en: "Restricted businesses prohibited: Under Paystack policy, political campaign financing and cash-raffle, gambling, or betting fundraisers are not allowed on Umoja.",
        sw: "Shughuli zilizozuiliwa: Chini ya sera ya Paystack, ufadhili wa kampeni za kisiasa na michango ya bahati nasibu ya fedha, kamari, au ubashiri hairuhusiwi kwenye Umoja.",
      },
      {
        en: "KES & supported Kenyan channels only: Payments are processed strictly in Kenyan Shillings (KES) through Paystack-enabled local channels (such as M-Pesa, cards, and bank transfer where approved).",
        sw: "KES na njia za Kenya pekee: Malipo yanafanywa kwa Shilingi ya Kenya (KES) pekee kupitia njia zilizoidhinishwa na Paystack Kenya (kama M-Pesa, kadi, na benki pale zinaporuhusiwa).",
      },
      {
        en: "Direct-to-organizer payouts & Paystack KYC: Umoja does not hold or pool funds. Live checkout opens only after organizer verification and Paystack merchant onboarding; never upload ID documents to Umoja.",
        sw: "Malipo ya moja kwa moja kwa mwandalizi na KYC ya Paystack: Umoja haihifadhi fedha. Malipo hufunguliwa baada ya uthibitishaji wa mwandalizi na Paystack; usipakie nyaraka za kitambulisho kwenye Umoja.",
      },
      {
        en: "Fees, settlements, refunds & disputes: Paystack transaction charges, settlement schedules, and refund/chargeback policies apply. Organizers remain responsible for resolving valid disputes.",
        sw: "Ada, malipo, kurejesha fedha na migogoro: Ada za Paystack, ratiba ya malipo, na sera za kurejesha fedha au malalamiko zinatumika. Waandalizi wanawajibika kutatua malalamiko halali.",
      },
      {
        en: "Webhook-verified payments only: Only transactions verified via Paystack checkout and signed webhooks count as paid contributions.",
        sw: "Malipo yaliyothibitishwa pekee: Ni miamala iliyothibitishwa na Paystack pekee inayohesabiwa kama michango iliyolipwa.",
      },
    ],
  },
  {
    id: "personal-privacy",
    title: {
      en: "3. Privacy & Zero Personal Data Exposure",
      sw: "3. Faragha na Kutofichua Data za Watu",
    },
    items: [
      {
        en: "No personal data in public views: Umoja hides personal account details, organizer IDs, emails, phone numbers, and beneficiary personal names from public pages and discovery APIs.",
        sw: "Hakuna data za kibinafsi hadharani: Umoja huficha maelezo ya akaunti, vitambulisho vya waandalizi, barua pepe, nambari za simu, na majina ya kibinafsi kwenye kurasa na API za umma.",
      },
      {
        en: "Do not post sensitive personal details: Never include national ID numbers, personal phone numbers, home addresses, M-Pesa PINs, or private medical records in titles, stories, photos, or comments.",
        sw: "Usichapishe taarifa nyeti za kibinafsi: Usiweke nambari za kitambulisho, simu za kibinafsi, anwani za nyumbani, PIN za M-Pesa, au rekodi za siri za matibabu kwenye michango au maoni.",
      },
    ],
  },
];
