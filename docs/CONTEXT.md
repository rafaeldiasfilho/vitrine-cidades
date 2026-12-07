# CONTEXT — Vitrine Cidades (nome provisório)

Versão 0.2 (rascunho) · 2026-12-07 · Camada enxuta e viva do conceito.
A referência profunda continua em `prototype/docs/PRD.md`, `prototype/docs/TECH_SPEC.md` e no documento de projeto local.
Onde aparece **❓ Rafael decide**, a resposta é só dele; o resto é a melhor leitura até aqui.

## 1. Essência

O comércio de uma cidade pequena, num lugar só. Um app por cidade onde o morador acha quem está aberto, vê o cardápio e pede, e onde o comerciante tem uma vitrine com a cara dele, sem pagar comissão.

## 2. Para quem (os dois lados)

O app tem dois lados, e **os dois precisam ver que ele resolve o problema deles**.

| | Morador | Comerciante |
|---|---|---|
| Problema hoje | O comércio está espalhado: pede o número de cada loja, procura no Instagram, pede o cardápio no WhatsApp de cada um, não sabe quem está aberto. | Responde as mesmas perguntas o dia todo ("tá aberto?", "manda o cardápio", "quanto é?"), anota pedido bagunçado, e o iFood cobra caro ou nem chega na cidade. |
| O que o app entrega | Tudo da cidade num lugar: aberto agora, cardápio com preço, pedido montado, farmácia de plantão. | A vitrine responde por ele; o painel organiza os pedidos e mostra o que chama atenção (contador de cliques). |

**Ordem de lançamento:** primeiro as lojas (o plano Grátis enche a vitrine sem custo), depois o morador, que vem porque as lojas estão lá. É o "começo frio" de todo app de dois lados.

## 3. Como a loja se apresenta: galeria de efeitos

- Existe **uma galeria única de efeitos de apresentação** (esteira, órbita, prateleira de destaques, holofote do produto, capa com fotos e os que vierem).
- **Quem escolhe o efeito é o comerciante.** A galeria mostra primeiro os que combinam com o tipo da loja ("recomendado para lanchonete"), mas qualquer loja pode usar qualquer efeito.
- **Trava só onde a lei ou a lógica pedem:** farmácia não usa efeito de promoção (RDC 44/2009; já é assim no código).
- Cada loja tem a sua capa própria, em todos os planos (sem toldo igual para todos).

## 4. Planos (todos sem comissão)

| | Grátis | Plus | Pro |
|---|---|---|---|
| Efeitos | Um conjunto pequeno, igual para todas as lojas | Escolhe **quaisquer 3** da galeria | **A galeria inteira** |
| Painel | Hoje e a semana | + o mês e os cliques | + relatórios e planilha |

- O dono troca os efeitos quando quiser, sem limite de trocas.
- **Efeitos de datas comemorativas** (Natal, festa junina, Páscoa...) só ficam disponíveis no mês da data.
- ❓ **Rafael decide (depois):** quais efeitos formam o conjunto do Grátis.
- ❓ **Rafael decide (depois):** os efeitos de data entram no limite de 3 do Plus, ou são extras?
- Preços seguem em aberto, só depois de ~10 entrevistas com comerciantes.

## 5. O que o app NÃO é

- Não cobra comissão por pedido.
- Não faz entrega: quem entrega é a loja.
- Não recebe pagamento: o morador paga direto na loja.
- Não promove remédio nem recebe receita: farmácia é só vitrine até parecer jurídico.

## 6. Como o pedido chega

- **O caminho principal é pelo app:** o morador envia o pedido, o comerciante recebe e responde no painel.
- **WhatsApp é a saída secundária:** a mesma mensagem pronta continua disponível para quem preferir.
- A sacola aceita itens de várias lojas de uma vez.
- No protótipo isso é simulado (caixa de pedidos no painel). Para valer de verdade precisa servidor, login do comerciante, aviso no celular e cuidado com a LGPD.

## 7. Hipótese a validar

Se o comércio da cidade estiver junto num app, com vitrine bonita e sem comissão, o comerciante entra (e parte paga para se apresentar melhor), e o morador passa a abrir o app em vez de caçar número e Instagram.

**Como saber:** comerciantes da cidade piloto aceitando a vitrine Grátis; parte deles querendo Plus/Pro depois de ver os efeitos; moradores voltando ao app.

## 8. Ainda em aberto (fora deste rascunho)

Nome do produto; preços; parecer jurídico da farmácia; hospedagem do produto pago (não pode ser o GitHub Pages).

## 9. Telas como atualizações

As telas de planos (`#/planos`, a faixa de plano na loja, "ver como plano") estão arquivadas: escondidas pela chave `PLAN_SCREENS_ARCHIVED` em `prototype/src/merchant_plan_logic.js`, com o estado anterior guardado no commit `5c0bd6a` do main. A ordem em que as telas voltam, a partir deste conceito, está em [ROADMAP-TELAS.md](ROADMAP-TELAS.md).
