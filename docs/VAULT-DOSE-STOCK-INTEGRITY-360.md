# Vault Dose & Stock Integrity 360

Base produtiva de partida: `78905427fd36ae51f4d79e6614e0f12e4e9d5b0f`.
A B2383 de laboratório (`7aa44f95a9d9bba36add3f71e56a3dd79bbd3e37`, execução 47555859082) já continha o mesmo QuickDose, repositório de doses e seletor de autoridade que essa main. As mudanças são independentes de Authentication e Value Extraction.

| Bloco | Evidência de implementação | Prova |
| --- | --- | --- |
| 01 — Estoque e fatos | `doseLogs.ts` preserva a referência no consumo. `renovacoes.ts` preserva a data existente na aquisição aditiva. Cronologia Premium aceita recibo compatível com conta, pessoa, medicamento e ciclo. A conferência usa o formulário de contagem e o escritor Macro02. | Chromium dirigido: saldo atual, retroativo com prova, já coberto e sem recibo. PostgreSQL ativo R7: cerca, ACK, replay, concorrência, RLS e isolamento. |
| 02 — Autoridade | `useMacro02ModeR5.ts` retém o modo de leitura da mesma conta na revalidação. Eventos explícitos de identidade e dispositivo invalidam a observação. A preparação de escrita e as cercas continuam no host canônico. | Chromium de autoridade, com dados sintéticos. |
| 03 — Quantidade | QuickDose usa histórico com apresentação e unidade comparáveis, separado do cadastro. SOS e revisão de pendências usam a mesma avaliação com referência configurada compatível. A confirmação acompanha o contexto. | Fundação da inteligência, estabilidade e cenários de registro no Chromium. |
| 04 — Inteligência relacional | Janelas usam o instante real; agregados por apresentação/unidade. Acompanhamento Home resolve vínculos por ID e abre histórico, ficha, tratamento, consulta, profissional e relatório factual existentes. | Fundação da inteligência, M93 e revisão dos destinos. |
| 05 — QuickDose | Intenção Agora permanece estável. Data/hora manual, incremento contextual, campo focado visível com teclado, link ao histórico e rascunho temporário no retorno. | Chromium a 320, 360, 390 e 430 px, com escala de fonte e viewport reduzido. |
| 06 — Acabamento | Revisão de estoque em âmbar, estados pendentes informativos, avisos verdes redundantes removidos, texto histórico por data, composição de Receita e rótulo Renovação. | V63/V70, H01 dirigido e Chromium. Android físico exige aceite próprio. |
| 07 — Publicação | A branch de laboratório desativa deploy automático. A publicação exige o APK de identidade verificada, o aceite físico/Guardian e a revalidação da base produtiva. | Conferir a execução e a identidade para o SHA exato. O build de laboratório, por si só, jamais certifica promoção. |

## Conciliação de dados existentes

A data de referência exibida no cadastro legado é insuficiente para classificar uma tomada como incluída numa contagem. A prova deve vir do recibo do ciclo e do horário real disponível, com a precisão original. Um `updated_at` posterior pode servir de limite conservador para excluir uma baixa retroativa inconclusiva, sem representar uma nova contagem física.

Os eventos pessoais citados no vídeo permanecem para revisão dirigida quando houver recibo e contexto de contagem verificáveis. A distribuição deste patch não executa replay, migração histórica, baixa em massa ou alteração de posologia. Na ausência de prova, a pessoa pode conferir e confirmar o saldo físico atual no fluxo existente. A contagem cria evidência a partir daquele momento, sem reescrever o passado.

## Rollback de publicação

Em caso de regressão impeditiva, interromper a promoção e conservar o APK produtivo anterior. Se o código já tiver sido publicado, reverter seletivamente o commit de integração e reimplantar o Web a partir desse revert. Para Android já instalado, reconstruir o código revertido com VersionCode superior e o certificado permanente, passando pelos mesmos gates. Preservar Dexie, fila, operações, recibos, ciclos e migrações aplicadas. Uma reversão de código não reverte automaticamente uma operação clínica.
