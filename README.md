# Vitrine (nome provisório)

Vitrine dos comércios de cidades pequenas em um só lugar: lanchonetes, comida caseira, sorveterias e farmácias, com a farmácia de plantão do dia e comparação de preços nos cardápios (farmácia é só endereço, telefone, horário e plantão).

Este repositório tem o **protótipo clicável** usado para validar a ideia com comerciantes. Ainda não é o produto.

**Abrir o protótipo:** https://rafaeldiasfilho.github.io/vitrine-cidades/

> Todos os comércios, preços e telefones são **fictícios**.

## O que o protótipo mostra
- Início com a farmácia de plantão do dia, categorias, comércios abertos agora e destaques
- Cardápio com adicionais, observação, produtos sob encomenda e esgotados
- Carrinho e mensagem de pedido pronta para o WhatsApp do comércio
- Escala de plantão calculada automaticamente
- Busca por loja e por prato, com o mais barato entre os cardápios (remédios não aparecem: farmácia é só diretório)
- Botão "Compartilhar loja" e QR code da loja
- Tela de planos (`#/planos`) com lojas de demonstração de cada plano
- "Seu comércio aqui" (`#/seu-comercio`), painel do comerciante simulado (`#/painel`) e folheto de balcão (`#/divulgar`)
- Painel do dono (`#/dono`, também `#/administrador`): vendas de hoje, da semana e do mês, cliques por produto, funil da visita ao pedido, meta do mês, horário de movimento e histórico com busca e planilha. Números fictícios, o que cada plano vê muda
- Pode ser adicionado à tela inicial do celular

## Rodar localmente
Dois cliques em `prototype/index.html`. Não precisa instalar nada.

## Testes
Precisa do Node.js 18 ou mais novo.

```bash
cd prototype
node --test tests/*.test.js
```

O fluxo no navegador (iPhone simulado) precisa do Playwright: `node tools/smoke_flow.js`. O GitHub Actions roda os dois em todo PR.

Revisor de telas (a "Dona Lurdes"): `node tools/screen_patrol.js` abre todas as telas no celular e no computador, claro e escuro, toca em cada botão e link e grava um relatório em pt-BR com capturas em `prototype/revisor-saida/` (fora do git). O GitHub Actions roda em todo PR e toda segunda (`.github/workflows/revisor-de-telas.yml`), com o relatório no resumo da execução. É obrigatório: um achado grave barra o PR. No Claude Code, o agente `.claude/agents/dona-lurdes-revisora.md` roda o robô, olha as capturas como cliente e entrega a lista de bugs, sem corrigir nada.

Depois de mudar arquivos em `prototype/src`, `styles` ou `data`, rode `node tools/asset_version_stamp.js` para atualizar a versão dos arquivos no `index.html`.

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
