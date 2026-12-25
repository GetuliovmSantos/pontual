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

- **Gravar em dois aparelhos ao mesmo tempo pode estragar dados.** O app acha o número da linha e depois grava nele. Se outro
  aparelho (ou outra aba) mudar a planilha nesse intervalo, um turno pode ser apagado, sobrescrito ou duplicado, a turma
  trocada pode cair no turno errado, e um cadastro novo pode sumir. Grave em um aparelho de cada vez. Um depois do outro não
  tem esse problema.
- **Sites da mesma organização no GitHub Pages dividem a origem do navegador** (armazenamento local e origem autorizada no
  Google). Hoje a organização publica só o Pontual.

## Versões com correção

Corrigimos na versão mais recente. O site se atualiza sozinho e avisa quem está com uma versão antiga aberta.
