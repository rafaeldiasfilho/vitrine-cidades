# Telas como atualizações — Vitrine Cidades

Versão 0.3 · 2026-12-09 · Parte do [CONTEXT.md](CONTEXT.md). Cada item é uma atualização própria (um PR), na ordem abaixo.
Enquanto isso, as telas dos planos ficam arquivadas: a chave `PLAN_SCREENS_ARCHIVED` em `prototype/src/merchant_plan_logic.js` as esconde, e o commit `5c0bd6a` do main guarda o estado de antes (`git checkout 5c0bd6a`).

## 1. Galeria de efeitos (lógica, sem tela nova) — FEITO em 09/12, sem os limites por plano

Entregue: `store_effect_logic.js` com capas (troca suave, cortina) e extras (prateleira de destaques, vídeo do prato, imagem para story); campo `storeEffects` em cada loja; farmácia sem efeito promocional. Falta o limite por plano (Grátis/Plus/Pro), que volta junto com o item 5.

Transformar os efeitos leves que já existem em itens de uma galeria única: prateleira de destaques, holofote do produto, capa com fotos, vídeo do prato, imagem para story. Esteira e órbita ficam de fora (Especificação Mestra v1.1, aceita em 09/12; ver CONTEXT seção 10).
- Cada loja guarda os efeitos que escolheu (campo novo nos dados de exemplo).
- Uma lógica pura diz o que está liberado: Grátis = conjunto pequeno igual para todos; Plus = quaisquer 3; Pro = todos. Trocar é livre.
- Cada efeito diz para quais tipos de loja é "recomendado". Farmácia nunca recebe efeito de promoção.
- Testes da regra antes da tela.

## 2. Loja mostra os efeitos escolhidos — FEITO em 09/12

Entregue: a loja desenha prateleira, vídeo e story só se o comerciante ligou o efeito (não pelo plano). Esteira e órbita foram apagadas (código, estilos e testes).

A página da loja passa a desenhar os efeitos que o comerciante escolheu, e não mais os efeitos presos a cada loja de exemplo. Os efeitos deixam de ser presos a uma loja de exemplo e qualquer loja pode usar qualquer um. A esteira do Sushi Hana e a órbita do Trevo saem nesse passo.

## 3. Comerciante escolhe os efeitos no painel

Uma tela "Aparência da loja" no painel: a galeria com prévia de cada efeito, o selo "recomendado para o seu tipo", o contador do plano ("2 de 3 no Plus") e o botão de trocar. No protótipo vale até recarregar (sem servidor).

## 4. Efeitos de datas comemorativas

Natal, Páscoa, festa junina, Dia das Mães... Cada efeito de data só aparece na galeria no mês da data. Primeiro a entrar: Natal, porque dezembro é agora.

## 5. Planos voltam, já no conceito novo

Reescrever a tela `#/planos` como "o que cada plano libera na galeria" e desligar a chave de arquivamento. O "ver como plano" do painel volta mostrando a galeria travada e liberada.

## Junto, em outras frentes

- **Pedido pelo app com WhatsApp de saída secundária** e sacola com várias lojas: é o caminho principal do conceito e já tem frente própria.
- **Painel com cliques por produto:** já existe; só ajustar o texto quando os planos voltarem.

## Decisões que ficam para depois (do Rafael)

- Quais efeitos formam o conjunto do Grátis (precisa antes do item 1 terminar; até lá, a lógica usa um conjunto provisório marcado como tal).
- Se um efeito de data conta nos 3 do Plus ou é extra (precisa antes do item 4).
