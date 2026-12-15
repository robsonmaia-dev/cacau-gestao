from pathlib import Path
import subprocess
import sys


def executar(comando, usar_shell=True):
    try:
        res = subprocess.run(
            comando,
            check=True,
            text=True,
            capture_output=True,
            shell=usar_shell,
            encoding="utf-8",
            errors="replace"
        )
        return res.stdout.strip()
    except subprocess.CalledProcessError as e:
        cmd_exibicao = comando if isinstance(comando, str) else " ".join(comando)
        print(f"\n[✘] Erro ao executar: {cmd_exibicao}")
        detalhes = (e.stderr or e.stdout or "").strip()
        if detalhes:
            print(f"    Detalhes: {detalhes}")
        return None


def rodar_testes_locais():
    arquivos_teste = sorted(str(p) for p in Path("testes").glob("*.test.mjs"))
    if not arquivos_teste:
        return True

    print("[*] Rodando testes unitarios antes do commit...")
    try:
        res = subprocess.run(
            ["node", "--test", *arquivos_teste],
            check=False,
            text=True,
            encoding="utf-8",
            errors="replace"
        )
        if res.returncode != 0:
            print("\n[✘] Testes falharam! Commit e push bloqueados para proteger o repositorio.")
            return False
        print("[✔] Todos os testes passaram!\n")
        return True
    except FileNotFoundError:
        print("[!] Node.js nao encontrado neste computador; os testes serao validados no GitHub Actions.\n")
        return True


def main():
    print("=== COMMIT AUTOMATICO: CACAU GESTAO ===\n")

    if executar("git rev-parse --is-inside-work-tree") != "true":
        print("[✘] Este diretorio nao e um repositorio Git valido.")
        sys.exit(1)

    if not rodar_testes_locais():
        sys.exit(1)

    status = executar("git status --porcelain")
    if not status:
        print("[!] Nenhuma alteracao pendente para commitar.")
        sys.exit(0)

    print("[*] Arquivos modificados/detectados:")
    for linha in status.splitlines():
        print(f"    {linha}")

    print("\n[*] Adicionando arquivos ao palco (git add)...")
    caminhos_para_adicionar = [
        "index.html",
        "catalogo.html",
        "orcamento.html",
        "dados_catalogo.json",
        "fonte_catalogo.txt",
        "package.json",
        ".gitignore",
        ".env.example",
        ".github/",
        "codigo/",
        "estilos/",
        "testes/",
        "*.py",
    ]
    for caminho in caminhos_para_adicionar:
        if Path(caminho.rstrip("/")).exists() or "*" in caminho:
            executar(["git", "add", "--", caminho], usar_shell=False)

    mudancas_palco = executar(["git", "diff", "--cached", "--name-only"], usar_shell=False)
    if not mudancas_palco:
        print("[!] Nenhuma alteracao selecionada foi adicionada ao palco.")
        sys.exit(0)

    if len(sys.argv) > 1 and " ".join(sys.argv[1:]).strip():
        mensagem_commit = " ".join(sys.argv[1:]).strip()
    else:
        mensagem_commit = "chore: atualiza sistema e testes automatizados"

    print("[*] Gravando commit...")
    saida_commit = executar(["git", "commit", "-m", mensagem_commit], usar_shell=False)

    if saida_commit is None:
        print("[!] Nao foi possivel gerar o commit.")
        sys.exit(1)

    print("[✔] Commit registrado com sucesso!")
    print(saida_commit)

    print("\n[*] Enviando alteracoes para o GitHub (git push)...")
    saida_push = executar(["git", "push"], usar_shell=False)

    if saida_push is not None:
        print("\n" + "=" * 55)
        print("SUCESSO! Repositorio sincronizado com o GitHub!")
        print("=" * 55)
    else:
        print("\n[!] Falha no push automatico. Se necessario, rode: git push")
        sys.exit(1)


if __name__ == "__main__":
    main()
