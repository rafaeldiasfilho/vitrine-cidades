# PRD — Protótipo clicável "Vitrine" (nome provisório)

Versão 1.0 · 2026-11-10 · Deriva do `../../DOCUMENTO-DO-PROJETO.md` (v0.2)

## Objetivo

Um protótipo **estático e clicável**, com comércios fictícios de Ibirá (SP), para:
1. Mostrar aos comerciantes da cidade-piloto como a vitrine deles ficaria.
2. Validar o fluxo do morador: achar o comércio → ver o cardápio → montar o pedido → mensagem pronta de WhatsApp.
3. Validar a farmácia de plantão e a comparação de preços nos cardápios.

**Não é o produto.** Não tem backend, login, pagamento nem dados reais. Abre com dois cliques no `index.html`, sem instalar nada.

## Usuários do protótipo

- **Rafael**, apresentando no notebook ou no celular.
- **Comerciante de Ibirá**, vendo a demonstração (precisa parecer confiável e simples).

## O que o protótipo demonstra

1. Início com: banner da farmácia de plantão hoje, categorias, "abertos agora", destaques.
2. Lista por categoria com situação aberto/fechado calculada pela hora real.
3. Página do comércio: capa, horários, entrega/retirada, formas de pagamento, cardápio por seções.
4. Produto com adicionais, quantidade e observação.
5. Carrinho → dados do pedido → **mensagem de WhatsApp gerada e exibida**. O número do comércio é fictício e nunca é usado; desde o pacote 3, a mensagem pode ser enviada para um número de teste digitado pelo apresentador.
6. Busca por loja e por prato, com o "mais barato entre N lugares" nos cardápios. **Farmácia é só diretório** (Especificação Mestra v1.1, seção 9, aceita pelo dono em 2026-12-09): endereço, telefone, horário e plantão. Nenhum remédio aparece como produto, nem de venda livre: sem lista de preços, sem comparação entre farmácias, sem entrega anunciada, sem receita. Isso vale até um parecer jurídico e sanitário (a lógica `listPublicPharmacyProducts` com a lista branca `isOtc` continua no código para esse dia, mas nenhuma tela a usa).
7. Tela de plantão: hoje, amanhã e próximas semanas, calculadas por rodízio automático.
8. Produtos especiais: "sob encomenda" (comida caseira), "sob orçamento" (suportado no código, sem exemplo na demo: manipulados ficaram de fora por dependerem de receita), "esgotado hoje".

## Regras de negócio

- **Aberto/fechado**: pelos horários semanais do comércio, com mais de um turno por dia e turno que vira a madrugada (ex.: 18:00–00:30). Fechado mostra quando abre de novo.
- **Plantão**: rodízio semanal (segunda a domingo) entre as farmácias, a partir de uma data-âncora. Nunca fica sem resposta para uma data futura.
- **Sacola**: aceita itens de várias lojas (2026-12-07); cada loja tem a sua entrega, taxa e pagamento, e o envio é loja por loja.
- **Total** = soma de (preço + adicionais) × quantidade + taxa de entrega (só quando for entrega).
- **Mensagem de pedido**: nome do comércio, itens com adicionais, entrega ou retirada, endereço (se entrega), pagamento, total, nome do cliente, observações. Formato de WhatsApp (negrito com `*`).
- **Comparação de preço**: só entre pratos dos cardápios (ignorando acento e maiúsculas). Remédio nunca é comparado.

## Caminhos infelizes (obrigatórios no protótipo)

| Situação | Comportamento |
|---|---|
| Comércio fechado agora | Cardápio continua visível; aviso "fechado (abre …)"; pedido bloqueado com explicação |
| Produto esgotado | Não entra no carrinho; código `ERROR_PRODUCT_SOLD_OUT` |
| Pedido sem nome do cliente | Mensagem não gera; aviso no campo (`ERROR_MISSING_CUSTOMER_NAME`) |
| Entrega sem endereço | Mensagem não gera; aviso no campo (`ERROR_MISSING_DELIVERY_ADDRESS`) |
| Carrinho vazio no fechamento | Mensagem não gera (`ERROR_EMPTY_CART`) |
| Busca com menos de 2 letras | Não busca; dica na tela |
| Busca sem resultado | Estado vazio com orientação, nunca tela em branco |
| Horário não cadastrado | Trata como fechado, sem quebrar (`ERROR_MISSING_WEEKLY_HOURS`) |
| Busca por remédio | Não mostra preço nem lista: a farmácia aparece só pelo nome |

## Fora de escopo do protótipo

Login, painel do gestor de verdade (o `#/painel` é só uma simulação, sem salvar nada), backend, pagamento online, notificações, dados reais de comércios.

Mudança de escopo (pacote 3, 2026-12-02, pedido do dono): entram três peças de demonstração para comerciantes, sem backend:
- "Seu comércio aqui" (`#/seu-comercio`): prévia da loja montada na hora a partir de nome, horário e três produtos; nada é salvo.
- Painel do comerciante simulado (`#/painel`): pedidos de exemplo e marcar produto esgotado (vale até recarregar).
- Painel do dono (`#/dono`): pedidos entregues, cliques, funil, meta do mês e histórico com números fictícios; Grátis vê hoje e a semana, Plus o mês e os cliques, Pro relatórios e planilha. Desde 2026-12-09 nenhum número se chama "venda": o pedido termina fora do app, então o painel conta só pedido que o dono marcou como entregue e diz isso na tela (Especificação Mestra v1.1, 7.6 e 10.8).
- QR Code da loja: grátis para todas as lojas desde 2026-12-09 (Especificação Mestra v1.1, 10.5).
- Enviar o pedido no WhatsApp **somente para um número de teste digitado pelo apresentador**. O número fictício do comércio nunca é usado.
Também: folheto para o balcão com QR code que abre o app (`#/divulgar`, imprimível); compartilhar a farmácia de plantão pelo WhatsApp (o usuário escolhe o contato) e a etiqueta "mais barato entre N lugares" em pratos iguais de comércios diferentes (só alimentação, ignora esgotados).
