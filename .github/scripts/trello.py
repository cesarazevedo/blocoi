"""Baixa o quadro público do Trello e grava tarefas.json só com o que o site precisa.

Funciona como um "carteiro": de tempos em tempos busca o quadro no Trello
e deixa uma cópia enxuta (listas e cartões) no repositório para a página ler.
Não usa chave nem senha: o quadro é público.
"""
import json
import sys
import urllib.request
from datetime import datetime, timezone

QUADRO = "89pMYl6c"
FONTES = [
    f"https://api.trello.com/1/boards/{QUADRO}?fields=name,url&lists=open&list_fields=name,pos"
    f"&cards=open&card_fields=name,desc,due,dueComplete,idList,pos,labels,shortUrl,dateLastActivity",
    f"https://trello.com/b/{QUADRO}.json",
]


def baixar(url):
    req = urllib.request.Request(url, headers={"User-Agent": "blocoi-site", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def main():
    dados = None
    for url in FONTES:
        try:
            dados = baixar(url)
            print("Quadro lido de", url.split("?")[0])
            break
        except Exception as e:  # tenta a próxima fonte
            print("Falhou", url.split("?")[0], "->", e)
    if not dados:
        sys.exit("Não consegui ler o quadro; tarefas.json fica como estava.")

    listas = sorted((l for l in dados.get("lists", []) if not l.get("closed")), key=lambda l: l.get("pos", 0))
    cartoes = sorted((c for c in dados.get("cards", []) if not c.get("closed")), key=lambda c: c.get("pos", 0))
    saida = {
        "atualizado": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "quadro": dados.get("url") or f"https://trello.com/b/{QUADRO}",
        "listas": [
            {
                "nome": l.get("name", ""),
                "cartoes": [
                    {
                        "titulo": c.get("name", ""),
                        "descricao": (c.get("desc") or "")[:400],
                        "prazo": c.get("due"),
                        "concluido": bool(c.get("dueComplete")),
                        "etiquetas": [{"nome": e.get("name", ""), "cor": e.get("color")} for e in c.get("labels", [])],
                        "mudou": c.get("dateLastActivity"),
                        "link": c.get("shortUrl"),
                    }
                    for c in cartoes if c.get("idList") == l.get("id")
                ],
            }
            for l in listas
        ],
    }

    # Só regrava se as tarefas mudaram (ignora a hora), para não criar commits à toa.
    try:
        with open("tarefas.json", encoding="utf-8") as f:
            antigo = json.load(f)
        if antigo.get("listas") == saida["listas"] and antigo.get("quadro") == saida["quadro"]:
            print("Nada mudou no quadro.")
            return
    except (FileNotFoundError, ValueError):
        pass
    with open("tarefas.json", "w", encoding="utf-8") as f:
        json.dump(saida, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print("tarefas.json atualizado:", sum(len(l["cartoes"]) for l in saida["listas"]), "cartões")


if __name__ == "__main__":
    main()
