# Folheto e QR code

Material impresso para convidar comerciantes de Ibirá (SP) a ver o protótipo.

| Arquivo | Para que serve |
|---|---|
| `qr-vitrine.svg` | QR em vetor (preto no branco). Use este na gráfica: escala sem perder qualidade. |
| `qr-vitrine.png` | QR em 2970 x 2970 px, 300 dpi (até cerca de 25 cm impresso). |
| `folheto.pdf` | Folheto A5 (148 x 210 mm) pronto para imprimir. Em A4, imprima duas por folha. |
| `folheto.html` | Fonte do folheto. Edite o texto aqui e gere o PDF de novo. |
| `folheto-previa.png` | Prévia do folheto. |

- O QR abre `https://rafaeldiasfilho.github.io/vitrine-cidades/` (correção de erro nível Q). Foi lido de volta com zxing no PNG e na prévia do folheto.
- Tamanho mínimo recomendado do QR impresso: 2,5 cm. No folheto ele tem 4,4 cm.
- Os campos "Fale com" e "WhatsApp" ficam em branco para preencher à mão.
- Se o endereço do site mudar, o QR precisa ser gerado de novo:

```bash
pip install segno
python3 -c "import segno; q=segno.make('https://rafaeldiasfilho.github.io/vitrine-cidades/', error='q'); q.save('qr-vitrine.svg', scale=10, border=4); q.save('qr-vitrine.png', scale=66, border=4, dpi=300)"
```

Para gerar o PDF a partir do HTML: abra `folheto.html` no Chrome, Imprimir, tamanho A5, margens "Nenhuma", com "Gráficos de plano de fundo" ligado.
