# Como contribuir

## Branches (GitHub Flow)

- `main` é sempre estável e publicável. Nunca commite direto nela: tudo entra por Pull Request.
- Crie branches curtas a partir da `main` atualizada, em minúsculas e com hífen:
  `feat/`, `fix/`, `refactor/`, `docs/`, `test/`, `chore/` ou `hotfix/` + descrição.
- Uma branch trata de um assunto. Apague-a depois do merge.
- `hotfix/` sai da `main`, volta para a `main` e gera uma release de patch.

## Commits (Conventional Commits, em português)

Formato `tipo(escopo): descrição no imperativo`.

- `feat(calc): adiciona cálculo de saldo mensal`
- `fix(auth): renova token após 401`

Tipos: `feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `style`, `perf`, `ci`.

- Commits pequenos e atômicos, com o projeto funcionando e os testes passando.
- Quebra de compatibilidade (por exemplo, esquema da planilha): `feat!:` e rodapé
  `BREAKING CHANGE:` explicando a migração.
- Nunca commite segredos, tokens, planilhas reais ou dados pessoais. Testes usam dados anonimizados.
- Não use `git push --force` nem reescreva histórico publicado.

## Pull Requests

- Use o template, inclusive a seção "Não conferido": diga o que ficou de fora ou não foi testado de verdade. "Não consegui
  conferir" é uma resposta válida; esconder a lacuna não é.
- O CI precisa estar verde para o merge.
- Antes de uma release, de uma mudança na estrutura da planilha ou de uma mudança de segurança, uma segunda revisão, por
  outra pessoa ou pelo agente `consultor` (só leitura). O relatório dele é dado, não ordem.
- Merge por **squash**, com título no padrão Conventional Commits.
- PR empilhado (um sobre o outro): faça o merge do de baixo, aponte o de cima para a `main`, junte a `main` na branch e
  confira o `CHANGELOG.md` antes do merge, porque a junção pode repetir entradas.

## Versões e releases

- **Todo PR que muda o app** (`src/`, `assets/`, `index.html`, `privacy.html`) sobe a versão
  (`X.Y.Z-beta.N` até a release): `APP_VERSION` e `APP_UPDATED` em `src/config.js` e a `version` do `package.json`. O
  rodapé do app mostra "vX · atualizado em dd/mm/aaaa", e o CI (`scripts/check-version.mjs`) reprova o PR que esquecer.
  Mudança só em docs, testes ou CI não precisa.
- `MAJOR.MINOR.PATCH`, ainda na série `0.x`. PATCH: correções. MINOR: funcionalidades compatíveis.
  MAJOR: mudança de esquema que exige migração da planilha do usuário. Antes da `1.0.0`, uma mudança de esquema com
  migração automática sobe a MINOR (como a `0.2.0`).
- A cada release: tire o sufixo `-beta.N` de `APP_VERSION` e do `package.json`, mova "Não lançado" do `CHANGELOG.md` para
  `## [X.Y.Z] - data` (`tests/release.test.js` confere), crie a tag anotada `vX.Y.Z` na `main` e uma Release no GitHub com as notas.
- `schemaVersion` é independente de `APP_VERSION`: só muda quando a estrutura da planilha muda, e
  toda mudança precisa de migração automática testada.
- Defeito achado depois de lançar: não retire a versão. Publique a correção logo e, se der, acrescente "problema conhecido" e
  o contorno nas notas da Release antiga.

## Travas

As regras inegociáveis têm teste (`tests/travas.test.js` e `tests/workflows.test.js`): só endereços do Google no código e no
CSP, escopo OAuth só `drive.file`, token fora do armazenamento do navegador, sem `innerHTML`, nenhum arquivo de planilha ou
chave versionado, actions por SHA. Se um deles falhar, corrija o código. Só mude a regra de propósito, explicando a
decisão no PR. Regra nova que só existe na memória das pessoas é candidata a virar uma trava.

## Mudar a estrutura da planilha

1. Descreva a aba em `src/schema.js`, com `since` igual à nova versão, e suba `SCHEMA_VERSION`.
2. Inclua a aba em `src/presets.js` (planilhas novas) e leia-a em `src/sheets.js`.
3. A migração (`src/drive.js`) só acrescenta: não altere nem apague o que a pessoa já tem.
4. Teste migração interrompida e repetida (`tests/migracao.test.js`).

## Interface

- Todo botão precisa de `id` estável: a tela é redesenhada e o foco volta pelo `id`.
- Mensagens usam `notice()` ou `data-announce`, nunca `role="status"`.
- Confira em 360 px de largura: nenhuma tela deve rolar para o lado.
- Confira também o que sai impresso (PDF) e o arquivo do Excel abrindo de verdade, não só a tela.

## Publicação

O push na `main` publica o site pelo GitHub Actions. Se o GitHub Pages falhar, não use "Re-run" (duplica o artefato):
rode `gh workflow run deploy.yml --ref main`.

## Testes

```bash
npm test
```
