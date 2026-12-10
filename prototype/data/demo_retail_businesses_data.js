"use strict";
/* Fictional retail shop for the demo (Especificação Mestra v1.1, seção 4.5: "Comércio varejista"). A catalog, not a menu:
   reference prices (or "consultar preço"), size and colour options, and what the OWNER said about availability. There is no
   real-time stock, no bag and no delivery promise: the resident asks the shop by WhatsApp before going.
   catalogSections marks a business as a retail shop. Phone and WhatsApp numbers are fake.
   availabilityKind (optional, set by the owner): "usually_has" | "on_order" | "sold_out"; without it, the page only says
   "confirme a disponibilidade com a loja". */

var DEMO_RETAIL_BUSINESSES = [
  {
    businessSlug: "bazar-da-neide-demo",
    verificationStatus: "claimed",
    merchantPlan: "free",
    businessName: "Bazar da Neide",
    categorySlug: "varejo",
    shortDescription: "Roupas, chinelos e utilidades para a casa",
    coverEmoji: "🛍️",
    coverGradient: ["#F3E6D3", "#E2C9A6"],
    facadePaint: "bandeira",
    storeBrand: { theme: "simples", kicker: "Roupas e utilidades", wordmark: "Bazar da Neide", tagline: "Roupas e coisas para a casa" },
    whatsappNumber: "5517990000031",
    storeFacts: { sinceYear: 2008, ownerConsented: true, ownerName: "Neide", ownerRole: "dona do bazar", hasGoogleReviews: false },
    addressLine: "Rua Quinze de Novembro, 310 (fictício)",
    phoneLine: "(17) 3500-0031 (fictício)",
    shoppingNote: "Compra no balcão. Pergunte pelo WhatsApp se tem; a loja pode separar para você buscar.",
    catalogCheckedOn: "2026-12-08",
    paymentMethods: ["Pix", "Dinheiro", "Cartão na loja"],
    deliveryAvailable: false,
    pickupAvailable: false,
    deliveryFeeCents: 0,
    avgPrepMinutes: 0,
    isHighlighted: false,
    weeklyHours: {
      sun: [], mon: [["08:30", "18:00"]], tue: [["08:30", "18:00"]], wed: [["08:30", "18:00"]],
      thu: [["08:30", "18:00"]], fri: [["08:30", "18:30"]], sat: [["08:00", "13:00"]]
    },
    catalogSections: [
      { sectionName: "Roupas e calçados", products: [
        { productSlug: "camiseta-basica", productName: "Camiseta básica de algodão", productDescription: "Gola redonda, malha fio 30",
          referencePriceCents: 2990, availabilityKind: "usually_has",
          variations: [{ variationName: "Tamanho", options: ["P", "M", "G", "GG"] }, { variationName: "Cor", options: ["Branca", "Preta", "Azul-marinho"] }] },
        { productSlug: "bermuda-tactel", productName: "Bermuda de tactel", productDescription: "Com elástico e cordão, dois bolsos",
          referencePriceCents: 3990,
          variations: [{ variationName: "Tamanho", options: ["38", "40", "42", "44", "46"] }] },
        { productSlug: "chinelo-de-borracha", productName: "Chinelo de borracha", productDescription: "Tira lisa, várias cores",
          referencePriceCents: 2490, availabilityKind: "usually_has",
          variations: [{ variationName: "Número", options: ["33/34", "35/36", "37/38", "39/40", "41/42", "43/44"] }, { variationName: "Cor", options: ["Preto", "Azul", "Rosa"] }] },
        { productSlug: "vestido-de-malha", productName: "Vestido de malha", productDescription: "Modelo solto, estampas variadas; a Neide manda foto das que tiver",
          referencePriceCents: null, availabilityKind: "on_order",
          variations: [{ variationName: "Tamanho", options: ["P", "M", "G"] }] }
      ] },
      { sectionName: "Utilidades para a casa", products: [
        { productSlug: "kit-potes", productName: "Kit 3 potes com tampa", productDescription: "Plástico sem BPA, 500 ml, 1 L e 1,5 L",
          referencePriceCents: 3490, availabilityKind: "usually_has", variations: [] },
        { productSlug: "garrafa-termica", productName: "Garrafa térmica 1 litro", productDescription: "Para café ou água gelada",
          referencePriceCents: 5990,
          variations: [{ variationName: "Cor", options: ["Inox", "Vermelha", "Preta"] }] },
        { productSlug: "varal-de-chao", productName: "Varal de chão dobrável", productDescription: "Aço com pintura, 12 m de fio",
          referencePriceCents: 8990, availabilityKind: "sold_out", variations: [] },
        { productSlug: "pilha-aa", productName: "Pilha AA (cartela com 4)", productDescription: "Alcalina",
          referencePriceCents: null, variations: [] }
      ] }
    ]
  }
];

if (typeof module !== "undefined" && module.exports) { module.exports = { DEMO_RETAIL_BUSINESSES: DEMO_RETAIL_BUSINESSES }; }
