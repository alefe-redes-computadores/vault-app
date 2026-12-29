-- ONE VAULT — Reset e Verificação Sintética HML (EXCLUSIVAMENTE DADOS SINTÉTICOS)
-- ATENÇÃO:
-- 1. Executar SOMENTE em projeto Supabase HML completamente isolado.
-- 2. Nunca executar em produção nem importar dados clínicos reais.
-- 3. Todos os registros sintéticos usam o marcador de namespace: "[HML-SYNTH]".

-- Guarda fail-closed: exige variável de sessão explícita antes de qualquer operação de reset.
DO $$
BEGIN
  IF current_setting('vault.hml_confirm_synthetic_reset', true) IS DISTINCT FROM 'YES_ISOLATED_HML_ONLY' THEN
    RAISE EXCEPTION 'BLOQUEADO: defina SET vault.hml_confirm_synthetic_reset = ''YES_ISOLATED_HML_ONLY'' antes de resetar dados sintéticos em HML.';
  END IF;
END $$;

-- Escopo restrito de limpeza: apenas linhas explicitamente marcadas como sintéticas ([HML-SYNTH]).
-- Não utiliza TRUNCATE nem afeta linhas sem o marcador de isolamento.
DELETE FROM public.retiradas
 WHERE observacoes LIKE '%[HML-SYNTH]%';

DELETE FROM public.dose_logs
 WHERE motivo LIKE '%[HML-SYNTH]%'
    OR observacoes LIKE '%[HML-SYNTH]%';

DELETE FROM public.medicamentos
 WHERE nome LIKE '[HML-SYNTH]%'
    OR observacoes LIKE '%[HML-SYNTH]%';

DELETE FROM public.persons
 WHERE name LIKE '[HML-SYNTH]%';

-- Relatório de verificação pós-reset (deve retornar 0 em todas as contagens sintéticas).
SELECT 'persons_synth' AS tabela, count(*) AS restantes FROM public.persons WHERE name LIKE '[HML-SYNTH]%'
UNION ALL
SELECT 'medicamentos_synth', count(*) FROM public.medicamentos WHERE nome LIKE '[HML-SYNTH]%' OR observacoes LIKE '%[HML-SYNTH]%'
UNION ALL
SELECT 'dose_logs_synth', count(*) FROM public.dose_logs WHERE motivo LIKE '%[HML-SYNTH]%' OR observacoes LIKE '%[HML-SYNTH]%'
UNION ALL
SELECT 'retiradas_synth', count(*) FROM public.retiradas WHERE observacoes LIKE '%[HML-SYNTH]%';
