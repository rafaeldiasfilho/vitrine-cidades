# HANDOFF — Vitrine (protótipo clicável)

Atualizado em 2026-12-04 (pacotes 1 a 6, correção do iPhone e pacote 7 de melhorias). Só o que um agente de código precisa saber. O estado do projeto e as decisões ficam no card do vault (`01-Projects/vitrine-cidades.md`). O plano de negócio (`DOCUMENTO-DO-PROJETO.md`) é local e não deve ser lido para tarefas de código.

## 1. Stack e pastas
- HTML, CSS e JS puro (ES2020), sem build e sem dependências. Abre por `file://`, por isso usa scripts clássicos e nunca ES modules. Detalhes em `prototype/docs/TECH_SPEC.md`.
- Testes com `node --test` (Node 18+), rodados dentro de `prototype/`. Os testes ficam em `prototype/tests/`: lógica pura (quase todo `*_logic.js` tem o seu; `checkout_draft_logic` é coberto em `mobile_fixes_logic.test.js` e `storefront_logic` em `design_refresh_guard.test.js`) e guardas de texto (`*_guard.test.js`) que checam que as telas chamam os helpers dos bugs corrigidos. `prototype/tools/smoke_flow.js` percorre o fluxo principal num iPhone simulado (Playwright). O GitHub Actions (`.github/workflows/tests.yml`) roda os dois em todo PR e push no `main`.
- Lógica pura em `prototype/src/*_logic.js`; as telas ficam em `prototype/src/screen_*.js`; os dados fictícios em `prototype/data/`; os estilos em `prototype/styles/`.
- Código em inglês, textos de interface em pt-BR. Arquivos de até cerca de 150 linhas (dividir acima de 200).
- A raiz `index.html` só redireciona para `prototype/` (GitHub Pages serve o `main` a partir da raiz).
- Versão dos arquivos: todo CSS/JS local de `prototype/index.html` leva `?v=<hash>`. Depois de mudar qualquer arquivo em `src/`, `styles/` ou `data/`, rode `node tools/asset_version_stamp.js` (o teste `asset_version_guard` falha se esquecer). Assim o celular nunca mistura arquivo novo com velho do cache do Pages.
- No celular quem rola é a página, não `.phone-screen` (senão o Safari do iPhone não recolhe as barras). Código que precisa do elemento que rola usa `readAppScrollRoot()` e `scrollAppToTop()`; timers, observers e listeners de documento de uma tela se registram em `registerRouteCleanup()`.
- PWA: `prototype/manifest.webmanifest` (nome igual ao `siteName` do `link_preview_config.json`, conferido por teste) e `prototype/sw.js` (rede primeiro, cópia só sem sinal; registra só em https).
- Prévia do link (Open Graph/Twitter, ícones): o bloco entre `<!-- link-preview:start -->` e `<!-- link-preview:end -->` dos dois `index.html` é gerado por `prototype/tools/link_preview_sync.js` a partir de `prototype/link_preview_config.json`; nunca editar à mão. `tests/link_preview_logic.test.js` falha se o bloco e o config divergirem.

## 2. Contratos e assinaturas disponíveis
Os contratos de dados (Comércio, Product, Farmácia, Rodízio, Carrinho) e as rotas por hash estão em `TECH_SPEC.md`. As funções de lógica devolvem `{ code: "SUCCESS_…" | "ERROR_…", … }` e recebem a data por parâmetro, nunca usam um `Date` interno.
- `business_hours_logic.js`: `buildTodayHoursLabel(weeklyHours, referenceDate)`, `checkBusinessAcceptsOrderNow(weeklyHours, referenceDate)` (`ERROR_BUSINESS_CLOSED` com `nextOpeningLabel`), `getBusinessOpenStatus(weeklyHours, referenceDate)`, `buildNextOpeningLabel(weeklyHours, referenceDate)`, `findActiveTurnForMinute(weeklyHours, jsDayIndex, minuteOfDay)`, `parseClockTimeToMinutes(clockTimeText)`, `isTurnCrossingMidnight(turnPair)`
- `pharmacy_duty_logic.js`: `buildDutyEndDayLabel(periodEndDate)`, `findPharmacyOnDutyForDate(dutyRotation, referenceDate)`, `listUpcomingDutyPeriods(dutyRotation, fromDate, periodsCount)`, `parseIsoDateAtNoon`, `normalizeDateToNoon`, `countDaysBetweenDates`, `addDaysToDate`
- `cart_logic.js`: `createEmptyCartState()`, `addItemToCartState(cartState, businessSlug, product, quantity, selectedAddons, noteText)`, `changeItemQuantityInCartState(cartState, itemIndex, newQuantity)`, `calculateItemTotalCents`, `calculateCartSubtotalCents`, `calculateCartTotalCents(cartState, deliveryMode, deliveryFeeCents)`, `countCartItems`, `formatPriceCentsAsBRL`
- `order_whatsapp_message_logic.js`: `buildOrderWhatsappMessage(orderDetails)`, `buildWhatsappShareLink(whatsappNumber, messageText)`, `buildOrderItemLines`, `computeOrderItemTotalCents`, `formatOrderCentsAsBrlText`
- `price_comparison_logic.js`: `searchPharmacyProductOffers(pharmacyBusinessList, queryText)`, `searchFoodProductMatches(foodBusinessList, queryText)` (só nome do prato; esgotados no fim), `searchBusinessesByName(businessList, queryText)`, `normalizeSearchText`
- `checkout_form_logic.js`: `buildPaymentOptionList(paymentMethods)` (primeira opção é o placeholder vazio), `resolveDeliveryModeForBusiness(selectedMode, business)`
- `demo_share_logic.js`: `normalizeDemoWhatsappNumber(input)` (só celular/fixo brasileiro com DDD), `maskDemoWhatsappNumber(number)`, `buildDutyShareMessage(details)`, `buildWhatsappShareLinkWithoutNumber(text)`, `buildStoreShareMessage(businessName, storeLinkUrl)`
- `merchant_demo_logic.js`: `parseBrlPriceToCents(text)`, `buildPreviewBusinessFromForm(fields, allowedCategorySlugs)`, `pickSampleOrderProducts(business, count)`, `setProductSoldOutInBusiness(business, productSlug, isSoldOut)`
- `price_comparison_logic.js` também: `annotateCheapestFoodMatches(matches)` (só alimentação; ignora esgotados)
- `qr_code_logic.js` + `qr_code_matrix_logic.js`: `encodeQrCodeMatrix(text)` (byte, nível M, versões 1-10) e `buildQrCodeSvg(qrResult, label)`
- `price_comparison_logic.js` também: `listPublicPharmacyProducts(pharmacy)` (lista branca: só produto com `isOtc: true` e sem `requiresPrescription` aparece em qualquer lista)
- `checkout_form_logic.js` também: `buildOrderPrivacyNoticeText(businessName)` (aviso mínimo de LGPD no formulário de pedido)
- `route_parsing_logic.js`: `parseRouteFromHash(hashText)` (`ERROR_MALFORMED_ROUTE` volta ao início)
- `cart_logic.js` também: `validateStoredCartState(storedCart, knownBusinessSlugs)` (carrinho salvo inválido é descartado)
- `order_whatsapp_message_logic.js` limpa o texto livre do cliente (quebras de linha, `*` `_` `~`) e devolve `ERROR_INVALID_ORDER_ITEM` para item com preço ou quantidade inválidos
- `device_actions_logic.js`: `copyTextWithClipboardApi(clipboardApi, text)` (Promise com código), `buildTelephoneCallLink(phoneLine)`, `buildPharmacyCallAction(phoneLine)` (número fictício vira `SUCCESS_DEMO_CALL`, nunca disca), `pickFocusTrapTargetIndex(count, activeIndex, isShiftTab)`
- `cart_state.js` (estado no navegador, com localStorage opcional): `addProductToCurrentCart`, `changeCurrentCartItemQuantity`, `replaceCurrentCartState`, `clearCurrentCartState`, `loadCartStateFromStorage`, `persistCartStateToStorage`

## 3. Progresso
Modo: **leve** (um gate no fim de cada rodada de ajustes).
- [x] PRD e TECH_SPEC (2026-11-10)
- [x] Lógica com 28 testes passando (re-rodados em 2026-12-02)
- [x] Pacote 1 da revisão (2026-12-02): bloqueio de comércio fechado, botão Ligar (demo não disca), cópia honesta, pagamento sem pré-seleção, alvos de toque de 44 px, ficha do produto acessível. 45 testes (inclui a checagem de ligação das telas). Gate refeito: APROVADO.
- [x] Pacote 2 (2026-12-02): carrinho salvo validado, hash malformado, ordenação de preços, modo de entrega, texto livre no WhatsApp, horários malformados (lógica e página do comércio), reconferência de aberto/fechado a cada 30 s, contraste e tamanhos mínimos nos dois temas, leitor de tela (foco no título, erros anunciados, aria-pressed, contagem do carrinho), guardas de CSS. 71 testes. Gate: APROVADO na segunda rodada.
- [x] Pacote 3 (2026-12-02): enviar pedido para o número de teste do apresentador (sessionStorage, nunca o número fictício), compartilhar plantão, "mais barato entre N lugares" (só comida), "Seu comércio aqui" (`#/seu-comercio`), painel simulado (`#/painel`). 94 testes.
- [x] Pacote 4 (2026-12-03, ordem do dono): remédios de receita fora da busca, da comparação e da lista da farmácia; folheto com QR code (`#/divulgar`). 108 testes; gate APROVADO. Leitura do QR por um celular de verdade: pendente.
- [x] Folheto para gráfica (2026-12-04): `folheto/` com QR em SVG e PNG 300 dpi (lido de volta com zxing), folheto A5 em PDF e HTML para convidar comerciantes de Ibirá, com campos de contato para preencher à mão. Ver `folheto/LEIAME.md`. É diferente do folheto de balcão `#/divulgar`, que é para clientes.
- [x] Farmácia mais segura (2026-12-04): filtro virou lista branca (`isOtc: true`); Amoxicilina e fórmula manipulada saíram do arquivo de dados público; a tela não pede mais foto da receita; aviso mínimo de LGPD no carrinho. 113 testes. Farmácia segue só vitrine até parecer jurídico.
- [x] Prévia do link no WhatsApp e correções do celular (PRs 6 e 7, 2026-12-04). 135 testes.
- [x] Pacote 5, base dos planos (2026-12-04, dono escolheu começar antes das entrevistas; Grátis até 30 produtos): campo `merchantPlan`, `merchant_plan_logic.js` (plano + categoria; farmácia sem recursos promocionais), `styles/styles_motion.css` (animações leves para todos, caprichadas no Pro, desligadas com movimento reduzido), seletor "Ver como plano" no `#/painel`. Demonstração apenas: a trava é visual. 146 testes.
- [x] Redesign visual (2026-12-04, duas rodadas aprovadas pelo dono): paleta "Toldo & Cal" com modo escuro "noite de praça", texto base 16px, plaquinha de porta pendurada (Aberto/Fechado/Plantão) e "rua de fachadas": cor de tinta por loja (`src/storefront_logic.js`, campo `facadePaint`), fachada com letreiro, etiqueta de preço, varal "Abertos agora", abas do cardápio, comanda no carrinho, cartaz de plantão, quadro de avisos na busca, total que rola e botão que confirma. Efeitos adaptados da biblioteca de prompts do dono, sem dependências, parados com movimento reduzido. `tests/design_refresh_guard.test.js` confere contraste AA de todas as cores. 164 testes.
- [x] Pacote de referências (2026-12-04, do painel de referências de design): pontilhado nome–preço no cardápio, luz no "Aberto" e "fecha em N min" na última meia hora, taxa de entrega sem valor (`deliveryFeeCents: null`) aparece "a combinar no WhatsApp", dia mais cedo da encomenda no "Para quando?" (pula dia fechado), mensagem pronta sai como comanda de impressora, total que sobe ou desce e botão que afunda. Preço que rola nos planos fica para quando houver preço. `tests/reference_pack.test.js`. 224 testes.
- [x] Pacote 6, lojas de demonstração por plano (2026-12-04, dono escolheu "as 5 + tela Planos"): Sushi Hana (Pro, nova categoria "Comida japonesa") com esteira de sushi girando (cor do prato = faixa de preço), vídeo curto com capítulos (`assets/demo/`, gerado por `tools/demo_video_render.js`) e imagem para story feita em canvas; Lanchonete do Trevo (Pro) com lanche do dia em órbita; Doces da Dona Cida (Plus) com prateleira de destaques e QR da loja; Sorveteria Geladinho (Grátis) com aviso do que o Plus acrescenta; Farmácia Central (Plus) só com QR. Tela `#/planos` compara os planos e leva às lojas. Efeitos adaptados dos prompts do vault (sushi conveyor, dish orbit, skincare shelf, show QR, media-01, pricing selector), sem dependências e parados com movimento reduzido. Preços seguem "a definir". 192 testes.
- [x] Holofote do produto (2026-12-04, pedido do dono): tocar na foto de um produto do cardápio (com a lupinha), no lanche do dia do Trevo ou num item da prateleira abre o produto grande. A tela escurece num círculo a partir do toque, um feixe de luz cai sobre o produto, ele sobe num chão iluminado na cor da loja, e dá para arrastar para girar. Diferente do prato voador do sushi. Também corrigido: setas do lanche do dia passavam por cima da barra de baixo no iPhone (barra agora com z-index 30).
- [x] Tela no iPhone (2026-12-04, PR 12): a página rola no celular, não uma caixa dentro dela. 200 testes.
- [x] Pacote 7 de melhorias (2026-12-04, dono pediu "faça tudo"): celular (aviso e rodapé pela altura real da barra, janela do produto acima da barrinha do iPhone, alvos de 44px, dicas de teclado, campo "Para quando?"), confiabilidade (versão nos arquivos, tela de erro com volta ao início, limpeza de timers e observers ao trocar de tela, voltar do histórico só sobre a própria entrada), produto ("Compartilhar loja", busca mostra a loja uma vez e marca esgotado, busca fica no endereço, preço unitário na mensagem), fonte sem bloquear a página, PWA, CI e teste de navegador.
- [x] Versão para computador (2026-12-04): a partir de 960 px sai a moldura de celular; barra no topo com nome da cidade, busca e "Para comerciantes"; início em grade; loja com cardápio em grade e a comanda do pedido fixa ao lado (`src/desktop_layout_logic.js`, `src/screen_desktop_cart_panel.js`); carrinho em duas colunas; janela do produto no meio da tela. Tudo em `styles/styles_desktop.css` dentro de um único `@media (min-width: 960px)`: o celular fica idêntico (conferido pixel a pixel). `tools/smoke_flow.js` agora também testa o computador. 222 testes.
- [x] Computador, segunda passada com os prompts do vault (2026-12-05): rodapé do site com o nome da cidade grande (wordmark footer), barra do topo translúcida (progressive blur, uma camada), troca de tela com desfoque via View Transitions (Swup crossfade-blur, só no computador e sem movimento reduzido) e "Para comerciantes" como pílula com seta (button-02). Celular idêntico. 243 testes.
- [x] Telas, tema escuro e publicação no GitHub Pages (2026-11-10)
- [ ] O dono percorre o protótipo clicando e lista os ajustes
- [ ] Rodada de ajustes (tarefas T-02 em diante, fatiadas a partir da lista do dono)
- [ ] Validação com comerciantes da cidade piloto (fase 0 do documento do projeto)

## 4. Última tarefa e próxima
- **Feito agora:** correção da tela no iPhone e pacote 7 de melhorias (ver Progresso).
- **Atenção:**
  - Toda correção de bug vem com um teste de regressão que falha antes e passa depois, com o nome do bug (V-027; há um hook global que cobra isso).
  - Datas fixas nos testes levam o dia da semana calculado e comentado.
  - Antes de qualquer push: testes passando antes e leitura da página publicada depois (V-030).
  - Commit, push e deploy só com o OK do dono, a cada vez.
  - Nada de dados reais de comércios: tudo fictício.
- **Próxima tarefa:** T-01 (clique do dono). Pendentes que dependem do dono: escanear o QR com um celular, escolher nome e preços (opções no inbox do vault). O folheto para gráfica usa "Vitrine Ibirá" como nome provisório; trocar em `folheto/folheto.html` quando o nome sair.

## 5. Tarefas
| ID | Objetivo | Arquivos (1-3) | Skill | Critério de pronto |
|---|---|---|---|---|
| T-01 | Lista de ajustes do dono a partir do clique no protótipo | nenhum (entrada do dono) | — | Lista recebida e fatiada em T-02… |
| T-02… | A definir a partir da T-01 | a definir | a definir | `node --test tests/*.test.js` passando, mais checagem visual no navegador em 390 px e no desktop |
