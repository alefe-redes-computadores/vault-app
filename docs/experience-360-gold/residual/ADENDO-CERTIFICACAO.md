# Gates reconciliados e revisão com ciclo comprovado

Na árvore reconciliada b1c1c8b8f8f72eeedbbe3b4fdac485e1bd785c02, gate V63 terminou com código 0. O M64 dessa árvore fez 625 verificações. Também passaram o contrato Experience Context, o M136 (41) e o teste estático V84 sobre safe area.

Com dois ciclos sintéticos de estoque válidos, o botão de revisão coletiva abriu a gaveta canônica com 2 elegíveis e 0 excluídas. Sem os ciclos, abriu com 0 elegíveis e 2 excluídas, e a confirmação ficou desativada. Ambos os ensaios terminam antes de registrar qualquer dose. O teste com ciclos é reproduzível via VAULT_QA_COUNTED=1 python qa-review-counted.py.
