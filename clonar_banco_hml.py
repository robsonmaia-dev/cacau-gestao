import argparse
import os
from pathlib import Path
import re
import subprocess
import sys

REF_PRODUCAO = "bvqyiccynvgndugxayzh"
ARQUIVO_BACKUP = Path("dump_temporario_hml.sql")

SQL_LIMPAR_PUBLIC = """
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN (
        SELECT tablename FROM pg_tables
        WHERE schemaname = 'public'
    ) LOOP
        EXECUTE 'DROP TABLE IF EXISTS public.' || quote_ident(r.tablename) || ' CASCADE';
    END LOOP;

    FOR r IN (
        SELECT viewname FROM pg_views
        WHERE schemaname = 'public'
    ) LOOP
        EXECUTE 'DROP VIEW IF EXISTS public.' || quote_ident(r.viewname) || ' CASCADE';
    END LOOP;

    FOR r IN (
        SELECT sequencename FROM pg_sequences
        WHERE schemaname = 'public'
    ) LOOP
        EXECUTE 'DROP SEQUENCE IF EXISTS public.' || quote_ident(r.sequencename) || ' CASCADE';
    END LOOP;

    FOR r IN (
        SELECT p.oid::regprocedure AS assinatura
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.prokind IN ('f', 'p')
          AND NOT EXISTS (
              SELECT 1 FROM pg_depend d
              WHERE d.objid = p.oid AND d.deptype = 'e'
          )
    ) LOOP
        EXECUTE 'DROP ROUTINE IF EXISTS ' || r.assinatura || ' CASCADE';
    END LOOP;
END $$;
""".strip()

SQL_PERMISSOES_SUPABASE = """
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO anon, authenticated, service_role;
""".strip()


def carregar_arquivo_env(caminho=".env"):
    arq = Path(caminho)
    if not arq.exists():
        return

    for linha in arq.read_text(encoding="utf-8").splitlines():
        linha = linha.strip()
        if not linha or linha.startswith("#") or "=" not in linha:
            continue
        chave, valor = linha.split("=", 1)
        chave = chave.strip()
        valor = valor.strip().strip('"').strip("'")
        if chave and chave not in os.environ:
            os.environ[chave] = valor


def mascarar_uri(uri):
    return re.sub(r"://([^:]+):.+@([^@]+)$", r"://\1:****@\2", uri)


def validar_uris(uri_prod, uri_hml):
    if not uri_prod or not uri_hml:
        print("[ERRO] Defina SUPABASE_PROD_URI e SUPABASE_HML_URI no arquivo .env.")
        sys.exit(1)

    marcadores_invalidos = ("SUA_SENHA", "SEU_REF", "[SENHA", "[REF")
    for marcador in marcadores_invalidos:
        if marcador in uri_prod or marcador in uri_hml:
            print("[ERRO] Preencha o arquivo .env com suas URIs e senhas reais antes de executar.")
            sys.exit(1)

    if uri_prod == uri_hml:
        print("[ERRO CRITICO] As URIs de producao e homologacao sao identicas!")
        sys.exit(1)

    if REF_PRODUCAO in uri_hml:
        print(f"[ERRO CRITICO] A URI de homologacao contem a referencia de PRODUCAO ({REF_PRODUCAO})!")
        sys.exit(1)


def sanitizar_dump(caminho_sql):
    conteudo = caminho_sql.read_text(encoding="utf-8")
    conteudo = re.sub(
        r'^CREATE SCHEMA ("?public"?);\s*$',
        r"CREATE SCHEMA IF NOT EXISTS \1;",
        conteudo,
        flags=re.MULTILINE,
    )
    caminho_sql.write_text(conteudo, encoding="utf-8")


def executar_comando(comando, descricao):
    print(f"[*] {descricao}...")
    try:
        subprocess.run(comando, check=True, text=True, capture_output=True, encoding="utf-8", errors="replace")
        print(f"[OK] {descricao} concluido.")
    except FileNotFoundError:
        print(f"\n[ERRO] Comando '{comando[0]}' nao encontrado no computador.")
        print("Instale as ferramentas de cliente do PostgreSQL (pg_dump e psql) e adicione ao PATH.")
        sys.exit(1)
    except subprocess.CalledProcessError as e:
        print(f"\n[ERRO] Falha durante: {descricao}")
        detalhes = (e.stderr or e.stdout or "").strip()
        if detalhes:
            print(f"Detalhes: {detalhes}")
        sys.exit(1)


def main():
    parser = argparse.ArgumentParser(description="Clona schema/dados de Producao para Homologacao no Supabase.")
    parser.add_argument(
        "--apenas-estrutura",
        action="store_true",
        help="Copia apenas tabelas, funcoes e politicas RLS (banco de homologacao zerado, sem dados reais)."
    )
    args = parser.parse_args()

    carregar_arquivo_env()
    uri_prod = os.environ.get("SUPABASE_PROD_URI", "").strip()
    uri_hml = os.environ.get("SUPABASE_HML_URI", "").strip()
    validar_uris(uri_prod, uri_hml)

    modo_texto = "APENAS ESTRUTURA (banco zerado)" if args.apenas_estrutura else "COMPLETO (estrutura + dados)"
    print("=== Clonagem Segura: Producao -> Homologacao ===")
    print(f"Modo:    {modo_texto}")
    print(f"Origem:  {mascarar_uri(uri_prod)}")
    print(f"Destino: {mascarar_uri(uri_hml)}\n")

    confirmacao = input("Digite 'HML' para confirmar a sobrescrita do schema public de HOMOLOGACAO: ").strip()
    if confirmacao != "HML":
        print("[!] Operacao cancelada pelo usuario.")
        sys.exit(0)

    comando_dump = [
        "pg_dump",
        uri_prod,
        "--schema=public",
        "--no-owner",
        "--no-privileges",
        "-f",
        str(ARQUIVO_BACKUP),
    ]
    if args.apenas_estrutura:
        comando_dump.append("--schema-only")

    comando_limpar_hml = [
        "psql",
        uri_hml,
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        SQL_LIMPAR_PUBLIC,
    ]

    comando_restore = [
        "psql",
        uri_hml,
        "-v",
        "ON_ERROR_STOP=1",
        "-f",
        str(ARQUIVO_BACKUP),
    ]

    comando_permissoes = [
        "psql",
        uri_hml,
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        SQL_PERMISSOES_SUPABASE,
    ]

    try:
        executar_comando(comando_dump, "Extraindo schema public de Producao")
        sanitizar_dump(ARQUIVO_BACKUP)
        executar_comando(comando_limpar_hml, "Preparando schema public de Homologacao")
        executar_comando(comando_restore, "Aplicando copia no banco de Homologacao")
        executar_comando(comando_permissoes, "Aplicando permissoes padrao do Supabase em Homologacao")
        print("\n=== Clonagem finalizada com sucesso! ===")
    finally:
        if ARQUIVO_BACKUP.exists():
            ARQUIVO_BACKUP.unlink()
            print("[OK] Arquivo SQL temporario removido com seguranca.")


if __name__ == "__main__":
    main()