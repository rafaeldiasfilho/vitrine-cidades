"use strict";
/* Fictional pharmacies for the demo. Phone numbers are fake.
   Especificação Mestra v1.1 (09/12, accepted by the owner): pharmacies are a directory only (address, phone,
   hours, duty roster). No medicine is listed, priced or compared until a legal and sanitary opinion, so
   pharmacyProducts stays empty; it only marks the business as a pharmacy. No delivery claim either. */

var DEMO_PHARMACIES = [
  {
    businessSlug: "farmacia-central-demo",
    verificationStatus: "documents_checked", verifiedAtIso: "2026-12-01",
    merchantPlan: "plus",
    businessName: "Farmácia Central",
    categorySlug: "farmacias",
    shortDescription: "No centro desde 1988, aberta até as 22h",
    coverEmoji: "💊",
    coverGradient: ["#D7E9DF", "#A9CDBB"],
    facadePaint: "bandeira",
    storeBrand: { theme: "botica", kicker: "Farmácia", wordmark: "Central", tagline: "Aberta até as 22h" },
    whatsappNumber: "5517990000011",
    storeFacts: { sinceYear: 1988, licenseText: "Farmacêutico responsável e alvará sanitário em dia (números fictícios)", hasGoogleReviews: true },
    addressLine: "Rua São João, 340 (fictício)",
    phoneLine: "(17) 3500-0001 (fictício)",
    paymentMethods: ["Pix", "Dinheiro", "Cartão na loja"],
    deliveryAvailable: false,
    pickupAvailable: true,
    deliveryFeeCents: 0,
    avgPrepMinutes: 30,
    isHighlighted: false,
    weeklyHours: {
      sun: [["08:00", "12:00"]], mon: [["08:00", "22:00"]], tue: [["08:00", "22:00"]], wed: [["08:00", "22:00"]],
      thu: [["08:00", "22:00"]], fri: [["08:00", "22:00"]], sat: [["08:00", "20:00"]]
    },
    pharmacyProducts: []
  },
  {
    businessSlug: "farmacia-sao-bento-demo",
    verificationStatus: "claimed",
    businessName: "Farmácia São Bento",
    categorySlug: "farmacias",
    shortDescription: "A mais antiga da cidade, atendimento de família",
    coverEmoji: "⚕️",
    coverGradient: ["#DCE6F5", "#AFC6E8"],
    facadePaint: "anil",
    storeBrand: { theme: "clinica", kicker: "Farmácia", wordmark: "São Bento", tagline: "Atendimento de família" },
    whatsappNumber: "5517990000012",
    addressLine: "Praça Central, 52 (fictício)",
    phoneLine: "(17) 3500-0002 (fictício)",
    paymentMethods: ["Pix", "Dinheiro", "Cartão na loja"],
    deliveryAvailable: false,
    pickupAvailable: true,
    deliveryFeeCents: 300,
    avgPrepMinutes: 45,
    isHighlighted: false,
    weeklyHours: {
      sun: [], mon: [["07:30", "19:00"]], tue: [["07:30", "19:00"]], wed: [["07:30", "19:00"]],
      thu: [["07:30", "19:00"]], fri: [["07:30", "19:00"]], sat: [["07:30", "13:00"]]
    },
    pharmacyProducts: []
  },
  {
    businessSlug: "drogaria-da-praca-demo",
    verificationStatus: "not_claimed",
    businessName: "Drogaria da Praça",
    categorySlug: "farmacias",
    shortDescription: "Perfumaria e o dia a dia da casa",
    coverEmoji: "🩹",
    coverGradient: ["#F3E2D9", "#E0BBA8"],
    facadePaint: "quaresmeira",
    storeBrand: { theme: "praca", kicker: "Drogaria", wordmark: "da Praça", tagline: "Perfumaria e o dia a dia da casa" },
    whatsappNumber: "5517990000013",
    addressLine: "Rua do Comércio, 120 (fictício)",
    phoneLine: "(17) 3500-0003 (fictício)",
    paymentMethods: ["Pix", "Dinheiro"],
    deliveryAvailable: false,
    pickupAvailable: true,
    deliveryFeeCents: 0,
    avgPrepMinutes: 0,
    isHighlighted: false,
    weeklyHours: {
      sun: [], mon: [["08:00", "18:00"]], tue: [["08:00", "18:00"]], wed: [["08:00", "18:00"]],
      thu: [["08:00", "18:00"]], fri: [["08:00", "18:00"]], sat: [["08:00", "14:00"]]
    },
    pharmacyProducts: []
  }
];

if (typeof module !== "undefined" && module.exports) {
  module.exports = { DEMO_PHARMACIES: DEMO_PHARMACIES };
}
