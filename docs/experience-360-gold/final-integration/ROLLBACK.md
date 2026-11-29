# Rollback seletivo · Experience 360

A PR #22 está em rascunho. Enquanto o HOLD estiver vigente, o descarte da candidata exige apenas manter a PR fora da main. O histórico de laboratório, a main produtiva e os dados clínicos ficam preservados.

Se houver integração autorizada futuramente, partir da ponta produtiva, localizar os hashes efetivamente integrados e revisar o revert em uma branch própria. Para a sequência atual de commits preservados, a ordem inversa do produto é:

1. `91a06a2cb78450c1489e24dd99c615030f5b56b3` — contrato P7 R4.
2. `df164497341eec22e018e02f0bd1a7fa4b7de5cc` — ordem das áreas de Hoje.
3. `77700fd64a3550a9e42f2eac93f5b8e04b1700f1` — delta da Experience.

Se a integração usar squash, reverter o commit integrado em vez dos três hashes de origem. Não usar reset, reescrita de histórico, migração ou exclusão de dados. A trava de publicação `9905061065d1c8738667d78228d1b1c487ae3638` é independente do produto e se aplica somente à branch de revisão. Os commits de autoridade `a4a3107b` e `fa5deed3` permanecem na ancestralidade. A recertificação cumulativa deve mirar a ponta resultante antes de qualquer ação produtiva.
