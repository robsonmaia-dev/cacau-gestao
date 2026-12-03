import subprocess
import sys


def executar(comando, usar_shell=True):
    """Executa um comando no terminal e retorna a saída padrão ou None em caso de erro."""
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


def main():
    """Adiciona alterações do projeto, registra o commit e envia para o repositório remoto."""
    print("=== COMMIT AUTOMÁTICO: CACAU GESTÃO ===\n")

    if executar("git rev-parse --is-inside-work-tree") != "true":
        print("[✘] Este diretório não é um repositório Git válido.")
        sys.exit(1)

    status = executar("git status --porcelain")
    if not status:
        print("[!] Nenhuma alteração pendente para commitar.")
        sys.exit(0)

    print("[*] Arquivos modificados/detectados:")
    for linha in status.splitlines():
        print(f"    {linha}")

    print("\n[*] Adicionando arquivos ao palco (git add)...")
    caminhos_para_adicionar = [
        "index.html",
        "catalogo.html",
        "dados_catalogo.json",
        "fonte_catalogo.txt",
        "codigo/",
        "estilos/",
        "*.py",
    ]
    for caminho in caminhos_para_adicionar:
        executar(["git", "add", "--", caminho], usar_shell=False)

    # Verifica se há realmente algo preparado após o git add
    mudancas_palco = executar(["git", "diff", "--cached", "--name-only"], usar_shell=False)
    if not mudancas_palco:
        print("[!] Nenhuma alteração selecionada foi adicionada ao palco.")
        sys.exit(0)

    if len(sys.argv) > 1 and " ".join(sys.argv[1:]).strip():
        mensagem_commit = " ".join(sys.argv[1:]).strip()
    else:
        mensagem_commit = (
            "fix: corrige escape de regex e adiciona fallback de iframe em gerar_catalogo.py\n\n"
            "- Corrige barras invertidas duplicadas em regex e quebra de linha em fonte_catalogo.txt\n"
            "- Adiciona headers de navegador e fallback para leitura de staticSettings via iframe\n"
            "- Adiciona diagnostico detalhado (status HTTP, URL final e titulo) em caso de falha"
        )

    print("[*] Gravando commit...")
    saida_commit = executar(["git", "commit", "-m", mensagem_commit], usar_shell=False)

    if saida_commit is None:
        print("[!] Não foi possível gerar o commit.")
        sys.exit(1)

    print("[✔] Commit registrado com sucesso!")
    print(saida_commit)

    print("\n[*] Enviando alterações para o GitHub (git push)...")
    saida_push = executar(["git", "push"], usar_shell=False)

    if saida_push is not None:
        print("\n" + "=" * 55)
        print("🚀 SUCESSO! Repositório perfeitamente sincronizado com o GitHub!")
        print("=" * 55)
    else:
        print("\n[!] Falha no push automático. Se necessário, rode: git push")
        sys.exit(1)


if __name__ == "__main__":
    main()