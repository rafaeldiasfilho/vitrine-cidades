"use strict";
/* Fictional service shops for the demo (Especificação Mestra v1.1, seção 4.5: "Serviços e beleza"). No menu, no bag: the page
   lists services with a starting price or "sob orçamento", and the resident asks for a time by WhatsApp.
   serviceSections marks a business as a service shop. Phone and WhatsApp numbers are fake. */

var DEMO_SERVICE_BUSINESSES = [
  {
    businessSlug: "studio-da-bia-demo",
    verificationStatus: "not_claimed",
    merchantPlan: "free",
    businessName: "Studio da Bia",
    categorySlug: "beleza",
    shortDescription: "Corte, cor e unhas, com hora marcada",
    coverEmoji: "💇",
    coverGradient: ["#EADFF2", "#CDB6E2"],
    facadePaint: "bandeira",
    storeBrand: { theme: "simples", kicker: "Salão de beleza", wordmark: "Studio da Bia", tagline: "Corte, cor e unhas" },
    whatsappNumber: "5517990000021",
    storeFacts: { sinceYear: 2019, ownerConsented: true, ownerName: "Bia", ownerRole: "cabeleireira e manicure", hasGoogleReviews: false },
    addressLine: "Rua Rui Barbosa, 128 (fictício)",
    phoneLine: "(17) 3500-0021 (fictício)",
    serviceArea: "Atende no salão. Unhas também em domicílio na cidade, a combinar.",
    paymentMethods: ["Pix", "Dinheiro", "Cartão na loja"],
    deliveryAvailable: false,
    pickupAvailable: false,
    deliveryFeeCents: 0,
    avgPrepMinutes: 0,
    isHighlighted: true,
    weeklyHours: {
      sun: [], mon: [], tue: [["09:00", "18:00"]], wed: [["09:00", "18:00"]],
      thu: [["09:00", "19:00"]], fri: [["09:00", "19:00"]], sat: [["08:00", "16:00"]]
    },
    serviceSections: [
      { sectionName: "Cabelo", services: [
        { serviceSlug: "corte-feminino", serviceName: "Corte feminino", serviceDescription: "Lavagem, corte e secagem", startingPriceCents: 6000, durationMinutes: 60 },
        { serviceSlug: "corte-masculino", serviceName: "Corte masculino", serviceDescription: "Máquina e tesoura, com acabamento", startingPriceCents: 3500, durationMinutes: 40 },
        { serviceSlug: "coloracao", serviceName: "Coloração", serviceDescription: "O valor depende do comprimento e da cor; a Bia avalia antes", startingPriceCents: null, durationMinutes: 150 }
      ] },
      { sectionName: "Unhas", services: [
        { serviceSlug: "manicure", serviceName: "Manicure", serviceDescription: "Mãos, com esmaltação", startingPriceCents: 3000, durationMinutes: 45 },
        { serviceSlug: "pedicure", serviceName: "Pedicure", serviceDescription: "Pés, com esmaltação", startingPriceCents: 3500, durationMinutes: 50 },
        { serviceSlug: "unha-em-gel", serviceName: "Unha em gel", serviceDescription: "Aplicação ou manutenção, em domicílio também", startingPriceCents: null }
      ] }
    ]
  }
];

if (typeof module !== "undefined" && module.exports) { module.exports = { DEMO_SERVICE_BUSINESSES: DEMO_SERVICE_BUSINESSES }; }
