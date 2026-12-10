# TECH_SPEC — Protótipo clicável "Vitrine"

Versão 1.0 · 2026-11-10

## Stack (estrita)

- HTML + CSS + JavaScript puro (ES2020), **sem build, sem dependências, sem npm install**.
- Abre por `file://` (dois cliques no `index.html`). Por isso: **scripts clássicos, nunca ES modules** (módulos falham em `file://`).
- Fonte Bricolage Grotesque via Google Fonts, com fallback de sistema (funciona offline).
- Testes: **`node --test`** (runner embutido do Node, v18+). Substitui o Jest do método para manter zero dependências; mesma função, mesmo loop.

**Proibido:** frameworks (React etc.), CDNs de JS, ES modules, localStorage obrigatório (só como conveniência com try/catch), qualquer chamada de rede além da fonte.

## Árvore de pastas (obrigatória)

```
prototype/
  index.html              casca única (SPA por hash)
  docs/PRD.md             este par de documentos
  docs/TECH_SPEC.md
  styles/styles_base.css      tokens, casca do celular, tipografia, navegação
  styles/styles_screens.css   estilos por tela
  styles/styles_showcases.css efeitos extras da loja (prateleira, vídeo, QR, janela do produto)
  styles/styles_motion.css    animações por plano (paradas com movimento reduzido)
  manifest.webmanifest        app na tela inicial (nome = siteName do link_preview_config.json)
  sw.js                       cópia offline, rede primeiro (só em https)
  link_preview_config.json    nome e textos da prévia do link
  tools/link_preview_sync.js  gera as tags de prévia e os ícones
  tools/asset_version_stamp.js carimba ?v=<hash> nos CSS/JS do index.html
  tools/smoke_flow.js         fluxo principal num iPhone simulado (Playwright)
  tools/demo_video_render.js  gera o vídeo curto da loja Pro
  data/demo_city_data.js          cidade, categorias, escala de plantão (DEMO_PHARMACY_DUTY_ROSTER)
  data/demo_food_businesses_data.js
  data/demo_pharmacy_data.js
  src/business_hours_logic.js     aberto/fechado + próxima abertura
  src/pharmacy_duty_logic.js      plantão lido de uma escala confirmada, com fonte e data (nunca inferido)
  src/duty_card_logic.js          cartão 1080x1920 do plantão para o status do WhatsApp (só com escala válida)
  src/cart_logic.js               carrinho, totais, formatação de preço
  src/order_whatsapp_message_logic.js
  src/price_comparison_logic.js
  src/checkout_form_logic.js       opções do formulário (pagamento com placeholder vazio)
  src/device_actions_logic.js      copiar (Clipboard API injetada), link de ligação, armadilha de foco
  src/route_parsing_logic.js       leitura do hash da URL (hash malformado volta ao início)
  src/demo_share_logic.js          número de teste do apresentador, texto de compartilhar o plantão, link wa.me sem número
  src/merchant_demo_logic.js       prévia "Seu comércio aqui", preço em texto → centavos, marcar esgotado
  src/screen_order_message.js      mensagem gerada: enviar para o número de teste, copiar
  src/screen_merchant_preview.js   tela "Seu comércio aqui"
  src/screen_merchant_panel.js     painel do comerciante simulado
  src/qr_code_logic.js             QR code: Reed-Solomon, bits de formato e versão, capacidade, codewords (nível M, versões 1-10)
  src/qr_code_matrix_logic.js      QR code: matriz, máscara e SVG
  src/screen_merchant_handout.js   folheto imprimível com QR code
  src/cart_state.js               estado do carrinho (memória + localStorage opcional)
  src/checkout_draft_logic.js     rascunho do checkout (sobrevive a redesenhos)
  src/storefront_logic.js         cor de tinta por loja (fachadas)
  src/merchant_plan_logic.js      plano do comerciante (Grátis/Plus/Pro) e recursos por categoria
  src/plan_showcase_logic.js      vitrines por plano, link e QR da loja, imagem para story
  src/screen_plans.js             tela #/planos
  src/merchant_dashboard_logic.js histórico fictício com semente por loja e dia, resumos, funil, meta, dicas (puro)
  src/merchant_activity_state.js  cliques e pedidos deste aparelho em localStorage, sem dados do cliente
  src/screen_owner_dashboard.js   tela #/dono (painel do dono)
  src/screen_plan_showcases.js    efeitos extras na página da loja (prateleira, vídeo, story, QR), pelos efeitos que o comerciante ligou (store_effect_logic.js)
  src/product_spotlight_logic.js  janela do produto (ex-holofote): detalhes reais (loja, seção, preparo, adicionais), apresentação por plano, botão esgotado
  src/screen_product_spotlight.js janela do produto: tocar na foto ou na prateleira abre um cartão claro com a foto
  src/app_router.js               rotas por hash, toast, utilidades de DOM
  src/screen_home.js
  src/screen_category_and_search.js
  src/screen_business_page.js
  src/screen_cart_checkout.js
  src/screen_pharmacy_duty.js
  tests/<um .test.js por arquivo de lógica>
  tests/screen_wiring_guard.test.js   checagem textual de que as telas chamam os helpers dos bugs corrigidos
  tests/css_variables_guard.test.js   toda var(--x) usada existe; tokens do tema escuro existem no claro
```

## Convenções (do método)

- Nomes longos, únicos e greppáveis, **código em inglês, textos de interface em pt-BR**.
- Arquivos pequenos (~100–150 linhas; dividir acima de 200 por responsabilidade).
- Guard clauses e retorno cedo; nada de if/else aninhado.
- Resultados explícitos: `{ code: "SUCCESS_…" | "ERROR_…", … }`. A interface decide o texto; a lógica devolve o código.
- Lógica **pura** (sem DOM, sem Date interno — a data entra por parâmetro) para ser testável.
- Cada arquivo de lógica termina com exportação dupla: global no navegador (declaração de função em script clássico) e `module.exports` quando `module` existir (para os testes).

## Contratos de dados

```js
// Comércio (alimentação e farmácia compartilham a base)
{ businessSlug, businessName, categorySlug, shortDescription, coverEmoji,
  coverGradient: [hex, hex], whatsappNumber /* fictício */, addressLine,
  paymentMethods: ["Pix", ...], deliveryAvailable, pickupAvailable,
  deliveryFeeCents, avgPrepMinutes, isHighlighted,
  merchantPlan?: "free" | "plus" | "pro",   // ausente = "free"; demo, sem cobrança (pacote 5)
  showcaseStyle?: "kaiten" | "orbit",        // vitrine animada do Pro (pacote 6); sem ela, Plus mostra a prateleira
  productVideo?: { videoSrc, posterSrc, productSlug, videoCaption, videoChapters: [{ startSeconds, chapterTitle }] },
  weeklyHours: { sun|mon|...|sat: [["18:00","23:30"], ...] },   // [] = fechado
  menuSections: [{ sectionName, products: [Product] }] }        // só alimentação

// Product
{ productSlug, productName, productDescription, priceCents, productEmoji,
  soldOut?, orderOnlyMinDays?, inShowcase? /* entra na prateleira e no story */, addons?: [{ addonName, priceCents }] }

// Farmácia: base acima + pharmacyProducts: [] (sempre vazio desde 2026-12-09; o campo só marca que é farmácia).
// Especificação Mestra v1.1, seção 9: farmácia é diretório (endereço, telefone, horário, plantão), sem remédio listado,
// sem preço, sem comparação e sem entrega (deliveryAvailable: false), até parecer jurídico e sanitário.
// Formato guardado para esse dia: { productName, priceCents|null, quoteOnly?, isOtc: true, requiresPrescription?, priceUpdatedOn }.
// isOtc === true sozinho NÃO libera nada (a especificação diz isso de propósito).
// Planos (merchant_plan_logic.js): cada plano herda o anterior; Grátis até 30 produtos, Plus até 150, Pro sem limite.
// QR da loja (store_qr_code) é do Grátis desde 2026-12-09. Os limites da Especificação Mestra (Grátis 12 produtos e 3 com foto)
// entram quando as telas dos planos voltarem (ver docs/CONTEXT.md, seção 10).
// Farmácia nunca recebe destaque, vitrine, vídeo nem imagem de story, qualquer que seja o plano (RDC 44/2009 art. 54).
// Animações em styles/styles_motion.css, só transform/opacity e sempre dentro de prefers-reduced-motion: no-preference.

// Rodízio de plantão
{ anchorMondayDate: "2026-11-09", periodDays: 7, pharmacySlugsInOrder: [slug, ...] }

// Carrinho
{ businessSlug|null, items: [{ productSlug, productName, unitPriceCents,
  quantity, selectedAddons: [{ addonName, priceCents }], noteText }] }
```

## Rotas (hash)

`#/` início · `#/categoria/<slug>` · `#/loja/<slug>` · `#/buscar` · `#/buscar/<texto>` · `#/farmacias` · `#/carrinho` · `#/pedido-gerado` · `#/seu-comercio` · `#/painel` · `#/dono[/<slug>]` (também `#/administrador`, `#/admin`) · `#/divulgar` · `#/planos`

## Testes

- Espelho por arquivo de lógica em `tests/`, com `node:test` + `node:assert/strict`.
- Caminho feliz + os caminhos infelizes do PRD (mínimo 3 falhas por arquivo).
- Rodar: `node --test tests/*.test.js` dentro de `prototype/`. Todo ajuste em lógica roda os testes de novo antes de reportar pronto.

## Decisões de design (resumo)

Vitrine de mercado do interior: verde de toldo `#17603A`, amarelo sol `#FFC527`, tinta quente `#26221B`, fundo `#FBFAF7`, vermelho só no selo de plantão `#C7351B`. Display Bricolage Grotesque, corpo system-ui. Casca de celular (máx. 414px) centrada no desktop, tela cheia no celular. Um elemento memorável: o toldo listrado com barrado ondulado no topo do início; o resto quieto. Sem letras maiúsculas de etiqueta, sem setas decorativas, sem cartões idênticos com a mesma sombra.
