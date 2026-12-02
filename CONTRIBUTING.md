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

- Use o template. O CI precisa estar verde para o merge.
- Merge por **squash**, com título no padrão Conventional Commits.

## Versões e releases

- `MAJOR.MINOR.PATCH`, começando em `0.1.0`. PATCH: correções. MINOR: funcionalidades compatíveis.
  MAJOR: mudança de esquema que exige migração da planilha do usuário.
- A cada release: atualize `APP_VERSION` (`src/config.js`), a `version` do `package.json` e o `CHANGELOG.md`
  (mova "Não lançado" para `## [X.Y.Z] - data`; `tests/release.test.js` confere), crie a tag anotada
  `vX.Y.Z` na `main` e uma Release no GitHub com as notas.
- `schemaVersion` é independente de `APP_VERSION`: só muda quando a estrutura da planilha muda, e
  toda mudança precisa de migração automática testada.

## Testes

```bash
npm test
```
