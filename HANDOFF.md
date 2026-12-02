# HANDOFF — Vitrine (protótipo clicável)

Atualizado em 2026-12-02. Só o que um agente de código precisa saber. O estado do projeto e as decisões ficam no card do vault (`01-Projects/vitrine-cidades.md`). O plano de negócio (`DOCUMENTO-DO-PROJETO.md`) é local e não deve ser lido para tarefas de código.

## 1. Stack e pastas
- HTML, CSS e JS puro (ES2020), sem build e sem dependências. Abre por `file://`, por isso usa scripts clássicos e nunca ES modules. Detalhes em `prototype/docs/TECH_SPEC.md`.
- Testes com `node --test` (Node 18+), rodados dentro de `prototype/`. Há um arquivo de teste por arquivo de lógica, em `prototype/tests/`.
- Lógica pura em `prototype/src/*_logic.js`; as telas ficam em `prototype/src/screen_*.js`; os dados fictícios em `prototype/data/`; os estilos em `prototype/styles/`.
- Código em inglês, textos de interface em pt-BR. Arquivos de até cerca de 150 linhas (dividir acima de 200).
- A raiz `index.html` só redireciona para `prototype/` (GitHub Pages serve o `main` a partir da raiz).

## 2. Contratos e assinaturas disponíveis
Os contratos de dados (Comércio, Product, Farmácia, Rodízio, Carrinho) e as rotas por hash estão em `TECH_SPEC.md`. As funções de lógica devolvem `{ code: "SUCCESS_…" | "ERROR_…", … }` e recebem a data por parâmetro, nunca usam um `Date` interno.
- `business_hours_logic.js`: `getBusinessOpenStatus(weeklyHours, referenceDate)`, `buildNextOpeningLabel(weeklyHours, referenceDate)`, `findActiveTurnForMinute(weeklyHours, jsDayIndex, minuteOfDay)`, `parseClockTimeToMinutes(clockTimeText)`, `isTurnCrossingMidnight(turnPair)`
- `pharmacy_duty_logic.js`: `findPharmacyOnDutyForDate(dutyRotation, referenceDate)`, `listUpcomingDutyPeriods(dutyRotation, fromDate, periodsCount)`, `parseIsoDateAtNoon`, `normalizeDateToNoon`, `countDaysBetweenDates`, `addDaysToDate`
- `cart_logic.js`: `createEmptyCartState()`, `addItemToCartState(cartState, businessSlug, product, quantity, selectedAddons, noteText)`, `changeItemQuantityInCartState(cartState, itemIndex, newQuantity)`, `calculateItemTotalCents`, `calculateCartSubtotalCents`, `calculateCartTotalCents(cartState, deliveryMode, deliveryFeeCents)`, `countCartItems`, `formatPriceCentsAsBRL`
- `order_whatsapp_message_logic.js`: `buildOrderWhatsappMessage(orderDetails)`, `buildWhatsappShareLink(whatsappNumber, messageText)`, `buildOrderItemLines`, `computeOrderItemTotalCents`, `formatOrderCentsAsBrlText`
- `price_comparison_logic.js`: `searchPharmacyProductOffers(pharmacyBusinessList, queryText)`, `searchFoodProductMatches(foodBusinessList, queryText)`, `normalizeSearchText`
- `cart_state.js` (estado no navegador, com localStorage opcional): `addProductToCurrentCart`, `changeCurrentCartItemQuantity`, `replaceCurrentCartState`, `clearCurrentCartState`, `loadCartStateFromStorage`, `persistCartStateToStorage`

## 3. Progresso
Modo: **leve** (um gate no fim de cada rodada de ajustes).
- [x] PRD e TECH_SPEC (2026-11-10)
- [x] Lógica com 28 testes passando (re-rodados em 2026-12-02)
- [x] Telas, tema escuro e publicação no GitHub Pages (2026-11-10)
- [ ] O dono percorre o protótipo clicando e lista os ajustes
- [ ] Rodada de ajustes (tarefas T-02 em diante, fatiadas a partir da lista do dono)
- [ ] Validação com comerciantes da cidade piloto (fase 0 do documento do projeto)

## 4. Última tarefa e próxima
- **Feito agora:** HANDOFF montado a partir do código, sem mudar nenhum código.
- **Atenção:**
  - Toda correção de bug vem com um teste de regressão que falha antes e passa depois, com o nome do bug (V-027; há um hook global que cobra isso).
  - Datas fixas nos testes levam o dia da semana calculado e comentado.
  - Antes de qualquer push: testes passando antes e leitura da página publicada depois (V-030).
  - Commit, push e deploy só com o OK do dono, a cada vez.
  - Nada de dados reais de comércios: tudo fictício.
- **Próxima tarefa:** T-01.

## 5. Tarefas
| ID | Objetivo | Arquivos (1-3) | Skill | Critério de pronto |
|---|---|---|---|---|
| T-01 | Lista de ajustes do dono a partir do clique no protótipo | nenhum (entrada do dono) | — | Lista recebida e fatiada em T-02… |
| T-02… | A definir a partir da T-01 | a definir | a definir | `node --test tests` passando, mais checagem visual no navegador em 390 px e no desktop |
