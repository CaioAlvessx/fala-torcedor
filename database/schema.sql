BEGIN;
CREATE TABLE IF NOT EXISTS serie (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nome VARCHAR(50) NOT NULL CHECK (length(trim(nome)) BETWEEN 1 AND 50)
);
CREATE UNIQUE INDEX IF NOT EXISTS serie_nome_unico ON serie (lower(nome));

CREATE TABLE IF NOT EXISTS equipe (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nome VARCHAR(100) NOT NULL CHECK (length(trim(nome)) BETWEEN 2 AND 100),
  data_fundacao DATE NOT NULL CHECK (data_fundacao <= CURRENT_DATE),
  serie_id INTEGER NOT NULL CONSTRAINT equipe_serie_fk REFERENCES serie(id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX IF NOT EXISTS equipe_nome_unico ON equipe (lower(nome));

-- Bancos antigos guardavam a série como texto fixo em equipe.serie.
-- Cria somente as séries que já estavam em uso e liga cada equipe à sua.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'equipe' AND column_name = 'serie'
  ) THEN
    INSERT INTO serie (nome)
    SELECT DISTINCT CASE WHEN e.serie = 'Sem série' THEN e.serie ELSE 'Série ' || e.serie END
    FROM equipe e
    ORDER BY 1
    ON CONFLICT DO NOTHING;

    ALTER TABLE equipe ADD COLUMN serie_id INTEGER;
    UPDATE equipe e SET serie_id = s.id
    FROM serie s
    WHERE lower(s.nome) =
      lower(CASE WHEN e.serie = 'Sem série' THEN e.serie ELSE 'Série ' || e.serie END);
    ALTER TABLE equipe
      ALTER COLUMN serie_id SET NOT NULL,
      ADD CONSTRAINT equipe_serie_fk FOREIGN KEY (serie_id) REFERENCES serie(id) ON DELETE RESTRICT,
      DROP COLUMN serie;
  END IF;
END
$$;
CREATE INDEX IF NOT EXISTS equipe_serie_idx ON equipe(serie_id);

CREATE TABLE IF NOT EXISTS torcedor (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nome VARCHAR(100) NOT NULL CHECK (length(trim(nome)) BETWEEN 2 AND 100),
  cpf VARCHAR(11) NOT NULL UNIQUE CHECK (cpf ~ '^[0-9]{11}$'),
  data_nascimento DATE NOT NULL CHECK (data_nascimento <= CURRENT_DATE),
  equipe_id INTEGER NOT NULL REFERENCES equipe(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS torcedor_equipe_idx ON torcedor(equipe_id);
COMMIT;
