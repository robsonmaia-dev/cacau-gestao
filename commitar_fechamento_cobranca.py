# -*- coding: utf-8 -*-
"""
Script de Commit e Push Automático - Cacau Gestão (v26.1.0)
Consolida e envia para o GitHub:
1. Data de fechamento persistida no Supabase (data_ultimo_fechamento / data_fechamento_atual).
2. Extrato detalhado somente do período, com saldo anterior FIFO e linha informativa de Pix na hora.
3. Valor da cobrança, QR Code Pix e Baixa limitados até a data de fechamento.
4. Prévia visual da cobrança com cópia direta da imagem PNG do QR Code.
5. Suíte de testes unitários da CalculadoraCobranca e atualização de versão (26.1.0).
"""

from pathlib import Path
import shutil
import subprocess
import sys


def executar(args):
    """Executa comando com argumentos em lista (seguro no Linux e Windows)."""
    try:
        res = subprocess.run(
            args,
            check=True,
            text=True,
            capture_output=True
        )
        return res.stdout.strip()
    except subprocess.CalledProcessError as e:
        print(f"\n[✘] Erro ao executar: {' '.join(args)}")
        if e.stderr:
            print(f"    Detalhes: {e.stderr.strip()}")
        return None


def rodar_testes_se_disponivel():
    """Roda os testes unitários automaticamente caso o Node.js esteja instalado."""
    if not shutil.which("node"):
        print("[!] Node.js não encontrado no PATH; pulando execução automática dos testes.\n")
        return True

    teste_arq = Path("testes/CalculadoraCobranca.test.mjs")
    if not teste_arq.exists():
        return True

    print("[*] Executando testes unitários antes do commit...")
    res = subprocess.run(
        ["node", "--test", str(teste_arq)],
        text=True,
        capture_output=True
    )
    if res.returncode != 0:
        print("[✘] Os testes falharam! Commit abortado para proteger o repositório.")
        print(res.stdout)
        print(res.stderr)
        return False

    print("[✔] Todos os testes unitários passaram!\n")
    return True


def main():
    print("=== COMMIT AUTOMÁTICO: CACAU GESTÃO (FECHAMENTO & COBRANÇA) ===\n")

    # 1. Verifica se estamos dentro de um repositório Git válido
    if executar(["git", "rev-parse", "--is-inside-work-tree"]) != "true":
        print("[✘] Este diretório não é um repositório Git válido.")
        sys.exit(1)

    # 2. Valida testes unitários (se Node.js estiver disponível)
    if not rodar_testes_se_disponivel():
        sys.exit(1)

    # 3. Verifica alterações pendentes
    status = executar(["git", "status", "--porcelain"])
    if not status:
        print("[!] Nenhuma alteração pendente para commitar.")
        sys.exit(0)

    print("[*] Alterações detectadas no repositório:")
    for linha in status.splitlines():
        print(f"    {linha}")

    # 4. Adiciona apenas os arquivos do projeto (sem subir scripts avulsos de patch/commit)
    candidatos = [
        "index.html",
        "package.json",
        "codigo/",
        "estilos/",
        "testes/",
    ]
    alvos = [c for c in candidatos if Path(c).exists()]

    print("\n[*] Adicionando arquivos ao stage (git add)...")
    if executar(["git", "add", *alvos]) is None:
        sys.exit(1)

    staged = executar(["git", "diff", "--cached", "--name-only"])
    if not staged:
        print("[!] Nenhum dos arquivos do projeto possui alterações para commitar.")
        sys.exit(0)

    print("[*] Arquivos preparados para commit:")
    for arq in staged.splitlines():
        print(f"    + {arq}")

    # 5. Grava o commit
    mensagem_commit = (
        "feat: fechamento mensal configuravel, extrato por periodo e QR Code na cobranca\n\n"
        "- Cobranca: data_ultimo_fechamento e data_fechamento_atual persistidas no Supabase (configuracoes)\n"
        "- Cobranca: extrato detalhado apenas do periodo, saldos anteriores via FIFO cronologico\n"
        "- Cobranca: transparencia do PIX_IMEDIATO no periodo (Opcao 2) sem duplicar cobranca\n"
        "- Cobranca: corte de valor, QR Code e Baixa ate a data de fechamento + botao Encerrar Mes\n"
        "- QR Code: modal de previa visual com copia direta da imagem PNG (copiarImagemQrCode)\n"
        "- Testes: suite unitaria da CalculadoraCobranca e bump para v26.1.0"
    )

    print("\n[*] Gravando commit...")
    saida_commit = executar(["git", "commit", "-m", mensagem_commit])
    if saida_commit is None:
        print("[!] Não foi possível gerar o commit.")
        sys.exit(1)

    print("[✔] Commit registrado com sucesso!")
    print(saida_commit)

    # 6. Envia para o repositório remoto
    print("\n[*] Enviando alterações para o GitHub (git push)...")
    saida_push = executar(["git", "push"])
    if saida_push is not None:
        print("\n" + "=" * 60)
        print("🚀 SUCESSO! Tudo sincronizado com o GitHub!")
        print("=" * 60)
    else:
        print("\n[!] Falha no push automático. Verifique a mensagem acima ou rode: git push")
        sys.exit(1)


if __name__ == "__main__":
    main()