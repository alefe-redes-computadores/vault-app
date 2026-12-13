\set ON_ERROR_STOP on
DO $$ BEGIN IF current_database()<>'vault_rx04_atomic_lab' OR current_setting('vault.rx04_lab',true) IS DISTINCT FROM 'on' THEN RAISE EXCEPTION 'RX04_ISOLATED_LAB_REQUIRED';END IF;END $$;
-- Minimal relational shape, exact six production document FKs and relevant
-- whole-person cascade chain. Not a copy of production clinical records.
CREATE TABLE public.persons(id uuid PRIMARY KEY,user_id uuid NOT NULL,UNIQUE(id,user_id));
CREATE TABLE public.documents(id uuid PRIMARY KEY,user_id uuid NOT NULL,person_id uuid REFERENCES persons ON DELETE CASCADE,UNIQUE(id,user_id,person_id));
CREATE TABLE public.medicamentos(id uuid PRIMARY KEY,user_id uuid NOT NULL,person_id uuid REFERENCES persons ON DELETE CASCADE,document_id uuid REFERENCES documents(id) ON DELETE SET NULL);
CREATE TABLE public.renovacoes(id uuid PRIMARY KEY,user_id uuid NOT NULL,person_id uuid REFERENCES persons ON DELETE CASCADE,document_id uuid REFERENCES documents(id) ON DELETE SET NULL);
CREATE TABLE public.exames(id uuid PRIMARY KEY,user_id uuid NOT NULL,person_id uuid REFERENCES persons ON DELETE CASCADE,document_id uuid REFERENCES documents(id) ON DELETE SET NULL);
CREATE TABLE public.consultas(id uuid PRIMARY KEY,user_id uuid NOT NULL,person_id uuid REFERENCES persons ON DELETE CASCADE,document_id uuid REFERENCES documents(id) ON DELETE SET NULL);
CREATE TABLE public.cirurgias(id uuid PRIMARY KEY,user_id uuid NOT NULL,person_id uuid REFERENCES persons ON DELETE CASCADE,document_id uuid REFERENCES documents(id) ON DELETE SET NULL);
CREATE TABLE public.fornecimentos(id uuid PRIMARY KEY,user_id uuid NOT NULL,person_id uuid NOT NULL,UNIQUE(id,user_id,person_id),FOREIGN KEY(person_id,user_id) REFERENCES persons(id,user_id) ON DELETE CASCADE);
CREATE TABLE public.fornecimento_ciclos(id uuid PRIMARY KEY,processo_id uuid NOT NULL,user_id uuid NOT NULL,person_id uuid NOT NULL,UNIQUE(id,processo_id,user_id,person_id),FOREIGN KEY(processo_id,user_id,person_id) REFERENCES fornecimentos(id,user_id,person_id) ON DELETE CASCADE);
CREATE TABLE public.fornecimento_documentos(id uuid PRIMARY KEY,ciclo_id uuid NOT NULL,processo_id uuid NOT NULL,document_id uuid NOT NULL,user_id uuid NOT NULL,person_id uuid NOT NULL,FOREIGN KEY(ciclo_id,processo_id,user_id,person_id) REFERENCES fornecimento_ciclos(id,processo_id,user_id,person_id) ON DELETE CASCADE,FOREIGN KEY(document_id,user_id,person_id) REFERENCES documents(id,user_id,person_id) ON DELETE CASCADE);
CREATE FUNCTION public.lab_id(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid $$;
INSERT INTO persons VALUES(lab_id(1),lab_id(2)),(lab_id(3),lab_id(4));
INSERT INTO documents SELECT lab_id(n),lab_id(2),lab_id(1) FROM generate_series(10,19) n;
INSERT INTO documents VALUES(lab_id(30),lab_id(4),lab_id(3));
INSERT INTO medicamentos VALUES(lab_id(40),lab_id(2),lab_id(1),lab_id(10));
INSERT INTO renovacoes VALUES(lab_id(41),lab_id(2),lab_id(1),lab_id(11));
INSERT INTO exames VALUES(lab_id(42),lab_id(2),lab_id(1),lab_id(12));
INSERT INTO consultas VALUES(lab_id(43),lab_id(2),lab_id(1),lab_id(13));
INSERT INTO cirurgias VALUES(lab_id(44),lab_id(2),lab_id(1),lab_id(14));
INSERT INTO fornecimentos VALUES(lab_id(50),lab_id(2),lab_id(1));
INSERT INTO fornecimento_ciclos VALUES(lab_id(51),lab_id(50),lab_id(2),lab_id(1));
INSERT INTO fornecimento_documentos VALUES(lab_id(52),lab_id(51),lab_id(50),lab_id(15),lab_id(2),lab_id(1));
