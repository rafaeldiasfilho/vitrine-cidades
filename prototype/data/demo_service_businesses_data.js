"use strict";
/* Fictional service shops for the demo (Especificação Mestra v1.1, seção 4.5: "Serviços e beleza"). No menu, no bag: the page
   lists services with a starting price or "sob orçamento", and the resident asks for a time by WhatsApp.
   serviceSections marks a business as a service shop. Phone and WhatsApp numbers are fake.
   serviceRequestKind says what the resident asks for: "appointment" (salão: pedir horário, the default) or "quote"
   (oficina: pedir orçamento, with what the vehicle has; never a promised price or deadline). workPhotos are the shop's
   photos of finished jobs, shown only when the owner authorized them (spec v1.1, 4.5: "Fotos de trabalhos, quando
   autorizadas"); in the demo they are drawings, not photos of real cars. */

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
  },
  {
    businessSlug: "mecanica-do-toninho-demo",
    verificationStatus: "not_claimed",
    merchantPlan: "free",
    businessName: "Mecânica do Toninho",
    categorySlug: "oficinas",
    shortDescription: "Carro e moto: freio, suspensão, óleo e elétrica",
    coverEmoji: "🔧",
    coverGradient: ["#E3E8EE", "#B9C4D0"],
    facadePaint: "bandeira",
    storeBrand: { theme: "simples", kicker: "Oficina mecânica", wordmark: "Mecânica do Toninho", tagline: "Carro e moto, com orçamento antes" },
    whatsappNumber: "5517990000031",
    storeFacts: { sinceYear: 2008, ownerConsented: true, ownerName: "Toninho", ownerRole: "mecânico", hasGoogleReviews: false },
    addressLine: "Av. Fernando Costa, 455 (fictício)",
    phoneLine: "(17) 3500-0031 (fictício)",
    serviceArea: "Atende na oficina. Socorro dentro da cidade, a combinar.",
    paymentMethods: ["Pix", "Dinheiro", "Cartão na loja"],
    deliveryAvailable: false,
    pickupAvailable: false,
    deliveryFeeCents: 0,
    avgPrepMinutes: 0,
    isHighlighted: false,
    serviceRequestKind: "quote",
    specialties: ["Freios", "Suspensão", "Troca de óleo", "Elétrica", "Injeção eletrônica", "Motos"],
    quoteItemLabel: "Veículo",
    quoteItemPlaceholder: "Ex.: Gol 2012, CG 160",
    quoteInstructions: "Diga o modelo e o ano, e o que está acontecendo. Se puder, mande depois uma foto ou um vídeo do barulho pelo WhatsApp.",
    weeklyHours: {
      sun: [], mon: [["07:30", "11:30"], ["13:00", "18:00"]], tue: [["07:30", "11:30"], ["13:00", "18:00"]],
      wed: [["07:30", "11:30"], ["13:00", "18:00"]], thu: [["07:30", "11:30"], ["13:00", "18:00"]],
      fri: [["07:30", "11:30"], ["13:00", "18:00"]], sat: [["07:30", "12:00"]]
    },
    serviceSections: [
      { sectionName: "Mais pedidos", services: [
        { serviceSlug: "avaliacao", serviceName: "Avaliação", serviceDescription: "Não sabe o que é? Conte o que está acontecendo e o Toninho diz se precisa trazer o carro", startingPriceCents: null },
        { serviceSlug: "troca-de-oleo", serviceName: "Troca de óleo e filtro", serviceDescription: "O valor muda com o óleo indicado para o seu motor", startingPriceCents: 15000 },
        { serviceSlug: "pastilhas-de-freio", serviceName: "Pastilhas de freio", serviceDescription: "Par dianteiro; discos só se precisar, com aviso antes", startingPriceCents: 12000 }
      ] },
      { sectionName: "Reparos", services: [
        { serviceSlug: "suspensao", serviceName: "Suspensão", serviceDescription: "Amortecedor, bandeja, barulho em lombada", startingPriceCents: null },
        { serviceSlug: "eletrica", serviceName: "Parte elétrica", serviceDescription: "Bateria, alternador, luz no painel", startingPriceCents: null },
        { serviceSlug: "revisao-moto", serviceName: "Revisão de moto", serviceDescription: "Óleo, relação, freios e regulagem", startingPriceCents: 9000 }
      ] }
    ],
    workPhotos: [
      { photoSlug: "freio", src: "assets/work-photos/freio.svg", caption: "Troca de pastilhas e discos de freio", ownerAuthorized: true },
      { photoSlug: "suspensao", src: "assets/work-photos/suspensao.svg", caption: "Amortecedores novos na dianteira", ownerAuthorized: true },
      { photoSlug: "oleo", src: "assets/work-photos/oleo.svg", caption: "Troca de óleo e filtro", ownerAuthorized: true },
      { photoSlug: "moto", src: "assets/work-photos/moto.svg", caption: "Relação nova em moto 160", ownerAuthorized: true },
      { photoSlug: "cliente-sem-ok", src: "assets/work-photos/eletrica.svg", caption: "Luz da injeção no painel", ownerAuthorized: false }
    ]
  }
];

if (typeof module !== "undefined" && module.exports) { module.exports = { DEMO_SERVICE_BUSINESSES: DEMO_SERVICE_BUSINESSES }; }
