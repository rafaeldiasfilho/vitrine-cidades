# Vitrine (nome provisório)

Vitrine dos comércios de cidades pequenas em um só lugar: lanchonetes, comida caseira, sorveterias e farmácias, com a farmácia de plantão do dia e comparação de preços.

Este repositório tem o **protótipo clicável** usado para validar a ideia com comerciantes. Ainda não é o produto.

**Abrir o protótipo:** https://rafaeldiasfilho.github.io/vitrine-cidades/

> Todos os comércios, preços e telefones são **fictícios**.

## O que o protótipo mostra
- Início com a farmácia de plantão do dia, categorias, comércios abertos agora e destaques
- Cardápio com adicionais, observação, produtos sob encomenda e esgotados
- Carrinho e mensagem de pedido pronta para o WhatsApp do comércio
- Escala de plantão calculada automaticamente
- Busca com comparação de preço entre farmácias

## Rodar localmente
Dois cliques em `prototype/index.html`. Não precisa instalar nada.

## Testes
Precisa do Node.js 18 ou mais novo.

```bash
cd prototype
node --test tests/*.test.js
```

## Prévia do link (WhatsApp)
Quando alguém cola o link no WhatsApp, aparece um cartão com imagem, título e descrição. Os textos e o nome ficam em `prototype/link_preview_config.json`. Para trocar o nome do produto, edite esse arquivo e rode, dentro de `prototype/`:

```bash
node tools/link_preview_sync.js --image
```

Sem `--image`, só reescreve as tags dos dois `index.html`. Com `--image`, também refaz a imagem e os ícones em `prototype/assets/` (precisa do Playwright). O WhatsApp guarda a prévia de um link por um tempo, então a mudança pode demorar para aparecer em conversas antigas.

## Documentação
- [PRD](prototype/docs/PRD.md): objetivo, regras de negócio e caminhos de erro
- [TECH_SPEC](prototype/docs/TECH_SPEC.md): stack, estrutura de pastas e contratos de dados

Autor: Rafael Dias
