# Segurança

O Pontual não tem servidor: os dados ficam na planilha Google de cada pessoa, e o app só pede a permissão `drive.file`.
Mesmo assim, se você achar uma falha, queremos saber antes de ela ser divulgada.

## Como relatar

Use o relato **privado** do GitHub: aba **Security** do repositório > **Report a vulnerability**
(<https://github.com/Pontual-app/pontual/security/advisories/new>). Não abra uma issue pública com os detalhes.

Conte o que você viu, como reproduzir e o que isso permitiria fazer. Não inclua dados pessoais de verdade.

A primeira resposta sai em até 7 dias.

## O que vale como falha

- Um jeito de ler ou gravar dados fora da planilha da própria pessoa.
- Token de acesso, planilha ou dados saindo do navegador para outro endereço que não seja o Google.
- Script de terceiros ou conteúdo injetado na página (XSS), ou enfraquecimento do `Content-Security-Policy`.
- Segredo, chave ou arquivo pessoal publicado no repositório.

## O que o projeto garante hoje

Cada item abaixo tem um teste automático em `tests/travas.test.js`: só endereços do Google no código e no CSP, escopo OAuth
somente `drive.file`, token só em memória, nenhum `innerHTML` ou `eval`, nenhum arquivo de planilha ou chave versionado.

## Riscos aceitos

Conhecidos, e por enquanto sem correção:

- **Gravar em dois aparelhos ao mesmo tempo não tem trava.** O mesmo turno lançado nos dois fica duplicado (as Conferências
  avisam); no mesmo turno ou no mesmo cadastro, vale a última gravação, e o mesmo acontece com mudanças que reordenam uma
  aba, como os horários da Folha. O app acha o número da linha e depois grava nele: por isso ele não move linhas, mas apagar
  ou ordenar linhas direto na planilha durante uma gravação pode fazê-la cair no registro errado.
- **Sites da mesma organização no GitHub Pages dividem a origem do navegador** (armazenamento local e origem autorizada no
  Google). Hoje a organização publica só o Pontual.

## Versões com correção

Corrigimos na versão mais recente. O site se atualiza sozinho e avisa quem está com uma versão antiga aberta.
