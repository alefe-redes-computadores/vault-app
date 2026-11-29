# Reprodução e rollback — Experience 360

| Identidade | SHA |
|---|---|
| Base remota preservada | `82b83a0634fd42574823c461c1f1972a6e2f6f4f` |
| Main consultada e ensaiada | `1f268ae42af38a5985ab4fb1262e15726350921e` |
| Macro02 Legacy ensaiada | `3e1f58629fa213b48017898adcbd38f06ce29ff0` |
| Commit do ensaio local | `7616ee50b950dd84b93812f225756802462b7c83` |
| Árvore do ensaio local | `c855fdb7dd957a1413ccd68e348d7e65bb21f59c` |
| Árvore reconstruída com os documentos históricos | `7aedad3d0c57fb97f3c252a4c02486b45dd56aaa` |

O patch reproduz todos os arquivos do ensaio fora de `docs/experience-360-gold`. Os documentos e capturas da base permanecem na árvore reconstruída. O conflito em `app/globals.css` foi resolvido conservando o bloco inteiro de H01 da main e o bloco de consultas por largura do card de doses. O `vercel.json` ficou byte a byte igual ao da branch de laboratório.

Em um checkout descartável, com o caminho absoluto do patch fora do checkout:

```bash
git worktree add --detach /caminho/experience-rehearsal 82b83a0634fd42574823c461c1f1972a6e2f6f4f
cd /caminho/experience-rehearsal
git apply --index --check /caminho/VAULT-RECONCILIACAO-LAB.patch
git apply --index /caminho/VAULT-RECONCILIACAO-LAB.patch
git write-tree
```

O resultado deve ser `7aedad3d0c57fb97f3c252a4c02486b45dd56aaa`. O patch inclui arquivos de workflow vindos das bases ensaiadas. Manter a árvore local para reproduzir o ensaio. O teste V63 foi executado localmente com `node scripts/test-v63-release-gate.mjs`.

Em caso de descarte local, aplicar `git apply --index -R /caminho/VAULT-RECONCILIACAO-LAB.patch` ao checkout intacto do ensaio. O rollback retorna à base acima. A branch remota contém o patch como evidência documental, com publicação em HOLD.

## Procedimento de homologação física

Usar instalação e conta separadas de homologação. Registrar SHA do build, versão Android, modelo e método de navegação. Repetir Hoje e a gaveta em fontes padrão e ampliada, com teclado, rotação e gesto de voltar. Conferir último CTA, FAB, sobreposição da navegação e posição de retorno. Repetir o ciclo offline e conferir leitura local após reabrir. Guardar captura do estado de sincronização sem dados de pacientes. Permanecem válidos o HOLD e a exigência de autorização separada para qualquer promoção.

## Reprodução do Chromium

Gerar o export web de laboratório apontando a URL de teste para `http://127.0.0.1:8765` e usando um valor fictício para a chave pública. O patch `sentry-lab-build.patch` é uma transformação de build isolada. Os ensaios foram feitos com DSN vazio e fontes recuperadas por byte de um export anterior. O arquivo `qa-exceptions.py` usa os helpers versionados em `scripts/h01-recovery`, o Chromium em `/tmp/chromium` e bloqueia os pedidos que não sejam para o loopback. Executar na raiz do checkout com `VAULT_QA_COUNTED=1 VAULT_QA_WIDTH=390 VAULT_QA_OUT=/caminho/evidencias python /caminho/qa-exceptions.py`. Repetir em 320 e 430.

Os ensaios de escrita, retorno e reload offline reutilizam os scripts do checkpoint base em `docs/experience-360-gold/conclusion`. O ensaio H01 é o script da main ensaiada, com a única adaptação de indicar o executável Chromium do laboratório. Os resultados de Chromium referem-se ao export web. O verificador do export Android certifica a estrutura do bundle Capacitor.
