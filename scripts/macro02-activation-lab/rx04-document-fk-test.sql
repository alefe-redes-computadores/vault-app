\set ON_ERROR_STOP on
DO $test$
DECLARE n int;
BEGIN
 FOR n IN 10..15 LOOP
  BEGIN
   DELETE FROM documents WHERE id=lab_id(n);
   -- Exercise the deferred relation inside the rollback oracle, then test
   -- actual commit separately in the two-session shell suite.
   SET CONSTRAINTS fornecimento_documentos_document_id_user_id_person_id_fkey IMMEDIATE;
   RAISE EXCEPTION 'RX04_LINKED_DOCUMENT_DELETE_SUCCEEDED: %',n;
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 END LOOP;
 IF (SELECT count(*) FROM documents WHERE id IN (SELECT lab_id(g) FROM generate_series(10,15) g))<>6
  OR (SELECT document_id FROM medicamentos WHERE id=lab_id(40))<>lab_id(10)
  OR (SELECT document_id FROM renovacoes WHERE id=lab_id(41))<>lab_id(11)
  OR (SELECT document_id FROM exames WHERE id=lab_id(42))<>lab_id(12)
  OR (SELECT document_id FROM consultas WHERE id=lab_id(43))<>lab_id(13)
  OR (SELECT document_id FROM cirurgias WHERE id=lab_id(44))<>lab_id(14)
  OR (SELECT document_id FROM fornecimento_documentos WHERE id=lab_id(52))<>lab_id(15)
 THEN RAISE EXCEPTION 'RX04_FK_DATA_LOSS'; END IF;
 DELETE FROM documents WHERE id=lab_id(16);
 IF EXISTS(SELECT 1 FROM documents WHERE id=lab_id(16)) THEN RAISE EXCEPTION 'RX04_UNLINKED_DELETE';END IF;
 -- Explicit unlink retains the old document until separate deletion.
 UPDATE medicamentos SET document_id=NULL WHERE id=lab_id(40);
 IF NOT EXISTS(SELECT 1 FROM documents WHERE id=lab_id(10)) THEN RAISE EXCEPTION 'RX04_UNLINK_LOST_DOCUMENT';END IF;
 DELETE FROM documents WHERE id=lab_id(10);
 IF NOT EXISTS(SELECT 1 FROM medicamentos WHERE id=lab_id(40)) THEN RAISE EXCEPTION 'RX04_UNLINK_LOST_MEDICATION';END IF;
END $test$;
\echo RX04 six atomic FK protections, explicit unlink and unlinked deletion PASS
