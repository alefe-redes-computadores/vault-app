-- Synthetic canonical host, no real health data.
CREATE ROLE anon NOLOGIN;CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
GRANT USAGE ON SCHEMA auth TO authenticated,anon;
CREATE TABLE public.persons(id uuid PRIMARY KEY,user_id uuid NOT NULL,UNIQUE(id,user_id));
CREATE TABLE public.registros_saude(
 id uuid PRIMARY KEY,user_id uuid NOT NULL,person_id uuid NOT NULL,
 source text,source_record_id text,categoria text,tipo text,nome text,data date,horario text,
 inicio_em timestamptz,fim_em timestamptz,duracao_minutos integer,valor_numerico double precision,valor_medicao text,unidade_medida text,intensidade integer,contexto text,observacoes text,registro_chave text,device_id uuid,medicamento_id uuid,tratamento_ids uuid[],cid_ids uuid[],created_at timestamptz,updated_at timestamptz,
 FOREIGN KEY(person_id,user_id) REFERENCES public.persons(id,user_id)
);
ALTER TABLE public.persons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registros_saude ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_person ON public.persons TO authenticated USING(user_id=auth.uid());
CREATE POLICY own_record ON public.registros_saude TO authenticated USING(user_id=auth.uid()) WITH CHECK(user_id=auth.uid());
GRANT SELECT ON public.persons TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.registros_saude TO authenticated;
