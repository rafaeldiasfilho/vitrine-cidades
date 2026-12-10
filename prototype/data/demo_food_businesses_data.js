"use strict";
/* Fictional food businesses for the demo. Phone numbers are fake. */

var DEMO_FOOD_BUSINESSES = [
  {
    businessSlug: "lanchonete-do-trevo-demo",
    verificationStatus: "documents_checked", verifiedAtIso: "2026-12-01",
    storeEffect: "cortina", /* the merchant's pick in the effects gallery (store_effect_logic.js) */
    productAdStyle: { backdrop: "wood", tone: "carvao", frame: "wide", badge: "none" },
    merchantPlan: "pro",
    businessName: "Lanchonete do Trevo",
    categorySlug: "lanchonetes",
    shortDescription: "Lanches na chapa desde 2009",
    coverEmoji: "🍔",
    coverGradient: ["#FFE2A8", "#FFC527"],
    facadePaint: "zarcao",
    storeBrand: { theme: "chapa", kicker: "Desde 2009", tagline: "Lanche na chapa, do jeito de sempre", coverPhoto: "assets/products/batata-frita.jpg" },
    storeEffects: ["prateleira", "story"], /* extras the merchant turned on (store_effect_logic.js) */
    whatsappNumber: "5517990000001",
    samePriceAsCounter: true,
    storeFacts: { sinceYear: 2009, ownerConsented: true, ownerName: "Seu Valdir", ownerRole: "na chapa desde o primeiro dia", neighborhoods: ["Centro", "Vila Nova", "Jardim Primavera", "Bela Vista", "Santa Rita"], hasGoogleReviews: true },
    addressLine: "Av. Brasil, 210 (fictício)",
    paymentMethods: ["Pix", "Dinheiro", "Cartão na entrega"],
    deliveryAvailable: true,
    pickupAvailable: true,
    deliveryFeeCents: 500,
    avgPrepMinutes: 40,
    isHighlighted: true,
    weeklyHours: {
      sun: [["18:00", "23:30"]], mon: [], tue: [["18:00", "23:30"]], wed: [["18:00", "23:30"]],
      thu: [["18:00", "23:30"]], fri: [["18:00", "00:30"]], sat: [["18:00", "00:30"]]
    },
    menuSections: [
      { sectionName: "Lanches", products: [
        { productSlug: "x-salada", ownerTags: { allergens: ["gluten", "leite", "ovo"] }, productPhoto: { src: "assets/products/x-salada.jpg", credit: "Anne Molina (CC BY-SA 4.0)" }, adStyle: { badge: "mais-pedido", caption: "Feito na chapa" }, inShowcase: true, productName: "X-salada", productDescription: "Pão, hambúrguer, queijo, alface e tomate", priceCents: 1800, productEmoji: "🍔",
          addons: [{ addonName: "Bacon", priceCents: 300 }, { addonName: "Ovo", priceCents: 200 }, { addonName: "Dobro de queijo", priceCents: 400 }] },
        { productSlug: "x-tudo", productPhoto: { src: "assets/products/x-tudo.jpg", credit: "Luca Nebuloni (CC BY 2.0)" }, inShowcase: true, productName: "X-tudo", productDescription: "Completo: bacon, ovo, presunto e milho", priceCents: 2500, productEmoji: "🍔",
          addons: [{ addonName: "Dobro de carne", priceCents: 600 }] },
        { productSlug: "cachorro-quente", productPhoto: { src: "assets/products/cachorro-quente.jpg", credit: "TheBusyBrain (CC BY 2.0)" }, inShowcase: true, productName: "Cachorro-quente", productDescription: "Duas salsichas, molho da casa e batata palha", priceCents: 1500, productEmoji: "🌭" }
      ] },
      { sectionName: "Porções", products: [
        { productSlug: "batata-frita", ownerTags: { serves: 2, vegetarian: true }, productPhoto: { src: "assets/products/batata-frita.jpg", credit: "Silpa11 (CC BY-SA 4.0)" }, inShowcase: true, productName: "Batata frita", productDescription: "Porção grande, serve duas pessoas", priceCents: 2200, productEmoji: "🍟",
          addons: [{ addonName: "Cheddar e bacon", priceCents: 700 }] }
      ] },
      { sectionName: "Bebidas", adStyle: { frame: "square" }, products: [
        { productSlug: "refri-lata", productPhoto: { src: "assets/products/refrigerante.jpg", credit: "pic_p_ter (domínio público)" }, productName: "Refrigerante lata", productDescription: "Coca, Guaraná ou Fanta", priceCents: 600, productEmoji: "🥤" },
        { productSlug: "suco-laranja", productName: "Suco de laranja 500 ml", productDescription: "Feito na hora", priceCents: 900, productEmoji: "🍊", soldOut: true }
      ] }
    ]
  },
  {
    businessSlug: "doces-da-dona-cida-demo",
    verificationStatus: "claimed",
    productAdStyle: { backdrop: "light", tone: "rosa", frame: "tall", badge: "none" },
    merchantPlan: "plus",
    storeEffects: ["prateleira", "natal"], /* "natal" only shows in December (store_effect_logic.js) */
    businessName: "Doces da Dona Cida",
    categorySlug: "comida-caseira",
    shortDescription: "Bolos, doces de festa e marmitas por encomenda",
    coverEmoji: "🍰",
    coverGradient: ["#FFD9E0", "#F6A6B8"],
    facadePaint: "vinho",
    storeBrand: { theme: "doceria", kicker: "Doces da", wordmark: "Dona Cida", tagline: "Feito em casa, com carinho" },
    whatsappNumber: "5517990000002",
    samePriceAsCounter: true,
    storeFacts: { sinceYear: 2015, ownerConsented: true, ownerName: "Dona Cida", ownerRole: "faz tudo na cozinha de casa", ordersUntilClock: "15:00", hasGoogleReviews: true },
    leftoverOfferSeed: { quantityLeft: 6, contentText: "bolos e doces do dia, uns 4 pedaços", priceCents: 1200, pickupUntil: "17:00" },
    addressLine: "Rua das Palmeiras, 87 (fictício)",
    paymentMethods: ["Pix", "Dinheiro"],
    pixKey: "pix@donacida.example", /* fictional; only shows because the store itself registered and confirmed it */
    pixKeyConfirmedByStore: true,
    deliveryAvailable: false,
    pickupAvailable: true,
    deliveryFeeCents: 0,
    avgPrepMinutes: 0,
    isHighlighted: true,
    weeklyHours: {
      sun: [], mon: [["08:00", "17:00"]], tue: [["08:00", "17:00"]], wed: [["08:00", "17:00"]],
      thu: [["08:00", "17:00"]], fri: [["08:00", "17:00"]], sat: [["08:00", "12:00"]]
    },
    menuSections: [
      { sectionName: "Bolos", products: [
        { productSlug: "bolo-cenoura", ownerTags: { serves: 12, allergens: ["gluten", "leite", "ovo"] }, productPhoto: { src: "assets/products/bolo-cenoura.jpg", credit: "Sintegrity (CC BY-SA 4.0)" }, adStyle: { badge: "feito-hoje", caption: "receita da vó" }, inShowcase: true, productName: "Bolo de cenoura com chocolate", productDescription: "Inteiro, serve 12 fatias", priceCents: 4500, productEmoji: "🍰", orderOnlyMinDays: 2 },
        { productSlug: "bolo-fuba", ownerTags: { serves: 12, allergens: ["gluten", "leite", "ovo"] }, productName: "Bolo de fubá cremoso", productDescription: "Inteiro, com goiabada", priceCents: 4000, productEmoji: "🍞", orderOnlyMinDays: 2 }
      ] },
      { sectionName: "Doces de festa", products: [
        { productSlug: "cento-brigadeiro", ownerTags: { allergens: ["leite"] }, inShowcase: true, productName: "Cento de brigadeiro", productDescription: "100 unidades enroladas na hora", priceCents: 9000, productEmoji: "🍫", orderOnlyMinDays: 3 }
      ] },
      { sectionName: "Marmitas", products: [
        { productSlug: "marmita-do-dia", inShowcase: true, productName: "Marmita do dia", productDescription: "Cardápio muda todo dia; retirar até 11h30", priceCents: 1800, productEmoji: "🍱" }
      ] }
    ]
  },
  {
    businessSlug: "sorveteria-geladinho-demo",
    verificationStatus: "claimed",
    productAdStyle: { backdrop: "pattern", tone: "ceu", frame: "square", badge: "none" },
    merchantPlan: "free",
    businessName: "Sorveteria Geladinho",
    categorySlug: "sorveterias",
    shortDescription: "Sorvete artesanal e açaí na praça",
    coverEmoji: "🍦",
    coverGradient: ["#CDEBDD", "#8FD6B4"],
    facadePaint: "turquesa",
    storeBrand: { theme: "gelato", kicker: "Sorveteria", wordmark: "Geladinho", tagline: "Sorvete artesanal e açaí na praça" },
    whatsappNumber: "5517990000003",
    samePriceAsCounter: true,
    storeFacts: { sinceYear: 2021, neighborhoods: ["Centro", "Vila Nova"] },
    addressLine: "Praça Central, 15 (fictício)",
    paymentMethods: ["Pix", "Dinheiro", "Cartão na loja"],
    deliveryAvailable: true,
    pickupAvailable: true,
    deliveryFeeCents: null, /* taxa combinada por bairro no WhatsApp: the screens say "a combinar", never R$ 0,00 */
    avgPrepMinutes: 25,
    isHighlighted: false,
    weeklyHours: {
      sun: [["13:00", "22:00"]], mon: [["13:00", "22:00"]], tue: [["13:00", "22:00"]], wed: [["13:00", "22:00"]],
      thu: [["13:00", "22:00"]], fri: [["13:00", "23:00"]], sat: [["13:00", "23:00"]]
    },
    menuSections: [
      { sectionName: "Açaí", products: [
        { productSlug: "acai-500", ownerTags: { vegetarian: true }, productName: "Açaí 500 ml", productDescription: "Com banana e granola", priceCents: 1600, productEmoji: "🫐",
          addons: [{ addonName: "Leite em pó", priceCents: 300 }, { addonName: "Paçoca", priceCents: 300 }, { addonName: "Leite condensado", priceCents: 200 }] }
      ] },
      { sectionName: "Sorvetes", products: [
        { productSlug: "milkshake-400", ownerTags: { allergens: ["leite"] }, productName: "Milk-shake 400 ml", productDescription: "Chocolate, morango ou ovomaltine", priceCents: 1400, productEmoji: "🥤" },
        { productSlug: "sundae", productPhoto: { src: "assets/products/taca-sorvete.jpg", credit: "Renee Comet (domínio público)" }, adStyle: { badge: "promocao", caption: "2 bolas + calda" }, productName: "Sundae da casa", productDescription: "Duas bolas, calda e amendoim", priceCents: 1200, productEmoji: "🍨" },
        { productSlug: "casquinha-mista", productName: "Casquinha mista", productDescription: "Morango e creme na casquinha", priceCents: 700, productEmoji: "🍦", productPhoto: { src: "assets/products/casquinha.jpg", credit: "Doggo19292 (CC BY-SA 4.0)" } }
      ] },
      { sectionName: "Bebidas", products: [
        { productSlug: "refri-lata-geladinho", productPhoto: { src: "assets/products/refrigerante.jpg", credit: "pic_p_ter (domínio público)" }, productName: "Refrigerante lata", productDescription: "Coca ou Guaraná, bem gelado", priceCents: 500, productEmoji: "🥤" }
      ] }
    ]
  },
  {
    /* Pro demo: the short product video and the story image (the sushi belt was removed, spec v1.1). */
    businessSlug: "sushi-hana-demo",
    verificationStatus: "documents_checked", verifiedAtIso: "2026-12-01",
    productAdStyle: { backdrop: "dark", tone: "carvao", frame: "square", badge: "none" },
    merchantPlan: "pro",
    businessName: "Sushi Hana",
    categorySlug: "japonesa",
    shortDescription: "Sushi, lámen e combinados do dia",
    coverEmoji: "🍣",
    coverGradient: ["#FBE3DC", "#F2A99A"],
    facadePaint: "laca",
    storeBrand: { theme: "noren", kicker: "寿司 · Sushi bar", mark: "花", tagline: "Sushi, lámen e combinados do dia" },
    storeEffects: ["prateleira", "video", "story"],
    productVideo: { videoSrc: "assets/demo/sushi-hana-combinado.mp4", posterSrc: "assets/demo/sushi-hana-combinado.jpg",
      productSlug: "combinado-hana", videoCaption: "Montagem do Combinado Hana (vídeo de exemplo, 8 s)",
      videoChapters: [{ startSeconds: 0, chapterTitle: "Niguiris e rolls" }, { startSeconds: 3, chapterTitle: "Tempurá e oniguiri" }, { startSeconds: 5.5, chapterTitle: "Pronto para sair" }] },
    whatsappNumber: "5517990000004",
    samePriceAsCounter: true,
    storeFacts: { sinceYear: 2019, ownerConsented: true, ownerName: "Kenji e Marta", ownerRole: "casal à frente do balcão", neighborhoods: ["Centro", "Jardim Primavera", "Vila Nova"], hasGoogleReviews: true },
    leftoverOfferSeed: { quantityLeft: 4, contentText: "combinado do fim da noite, 12 peças", priceCents: 2500, pickupUntil: "23:00" },
    addressLine: "Rua XV de Novembro, 330 (fictício)",
    paymentMethods: ["Pix", "Cartão na entrega", "Dinheiro"],
    deliveryAvailable: true,
    pickupAvailable: true,
    deliveryFeeCents: 700,
    avgPrepMinutes: 45,
    isHighlighted: true,
    weeklyHours: {
      sun: [["11:30", "14:30"], ["18:00", "23:00"]], mon: [], tue: [["18:00", "23:00"]], wed: [["18:00", "23:00"]],
      thu: [["18:00", "23:00"]], fri: [["18:00", "23:30"]], sat: [["11:30", "14:30"], ["18:00", "23:30"]]
    },
    menuSections: [
      { sectionName: "Sushis e rolls", products: [
        { productSlug: "niguiri-salmao", ownerTags: { allergens: ["peixe", "soja"] }, productName: "Niguiri de salmão (2 un)", productDescription: "Arroz temperado e fatia de salmão fresco", priceCents: 1200, productEmoji: "🍣", inShowcase: true },
        { productSlug: "hossomaki-pepino", ownerTags: { vegetarian: true, allergens: ["soja"] }, productName: "Hossomaki de pepino (8 un)", productDescription: "Enrolado fino com pepino japonês", priceCents: 1400, productEmoji: "🥒", inShowcase: true },
        { productSlug: "oniguiri-atum", productName: "Oniguiri de atum", productDescription: "Bolinho de arroz com atum e alga", priceCents: 1600, productEmoji: "🍙", inShowcase: true },
        { productSlug: "uramaki-filadelfia", productName: "Uramaki filadélfia (8 un)", productDescription: "Salmão, cream cheese e gergelim por fora", priceCents: 2800, productEmoji: "🍥", inShowcase: true,
          addons: [{ addonName: "Molho tarê extra", priceCents: 200 }] }
      ] },
      { sectionName: "Pratos quentes", products: [
        { productSlug: "gyoza", productName: "Guioza (6 un)", productDescription: "Pastelzinho de porco grelhado na chapa", priceCents: 2200, productEmoji: "🥟", inShowcase: true },
        { productSlug: "ebi-tempura", ownerTags: { allergens: ["crustaceos", "gluten", "ovo"] }, productName: "Ebi tempurá (5 un)", productDescription: "Camarão empanado e crocante, molho tentsuyu", priceCents: 3400, productEmoji: "🍤", inShowcase: true },
        { productSlug: "lamen-shoyu", productName: "Lámen shoyu", productDescription: "Caldo de shoyu, macarrão, ovo e chashu", priceCents: 4200, productEmoji: "🍜", inShowcase: true }
      ] },
      { sectionName: "Combinados", products: [
        { productSlug: "combinado-hana", ownerTags: { serves: 2, allergens: ["peixe", "soja", "crustaceos"] }, productName: "Combinado Hana (20 peças)", productDescription: "Niguiris, uramakis, hossomakis e sashimi do dia", priceCents: 6900, productEmoji: "🍱", inShowcase: true }
      ] },
      { sectionName: "Sobremesas e bebidas", products: [
        { productSlug: "dango", productName: "Dango (3 espetinhos)", productDescription: "Bolinho de arroz com calda doce de shoyu", priceCents: 1200, productEmoji: "🍡" },
        { productSlug: "cha-verde", ownerTags: { sugarFree: true }, productName: "Chá verde gelado 400 ml", productDescription: "Sem açúcar, feito na casa", priceCents: 800, productEmoji: "🍵" }
      ] }
    ]
  }
];

if (typeof module !== "undefined" && module.exports) {
  module.exports = { DEMO_FOOD_BUSINESSES: DEMO_FOOD_BUSINESSES };
}
