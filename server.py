from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
import unicodedata
import random

app = FastAPI()
salas = {}

def normalizar_texto(texto):
    nfkd = unicodedata.normalize('NFKD', texto)
    return "".join([c for c in nfkd if not unicodedata.combining(c)]).upper()

class GestorSala:
    def __init__(self):
        self.jogadores = []
        self.jogo_atual = "galo"
        self.estado = self.novo_estado("galo")

    def novo_estado(self, jogo):
        if jogo == "galo":
            return {
                "tabuleiro": [""] * 9,
                "turno": 0,
                "vencedor": None
            }
        elif jogo == "ppt":
            return {
                "escolhas": [None, None],
                "resultado": None
            }
        elif jogo == "quatro":
            return {
                "grelha": [[0 for _ in range(7)] for _ in range(6)],
                "turno": 0,
                "vencedor": None
            }
        elif jogo == "domino":
            return {
                "fase": "espera",
                "maos": [],
                "stock": [],
                "tabuleiro": [],
                "turno": 0,
                "passes": 0,
                "vencedor": None,
                "aviso": ""
            }
        elif jogo == "forca":
            return {
                "fase": "definir",
                "desafiador": 0,
                "palavra": "",
                "tema": "",
                "letras_usadas": [],
                "vidas": 6,
                "vencedor": None
            }

    # ---------- Dominó ----------
    def distribuir(self):
        n = len(self.jogadores)
        pecas = [[a, b] for a in range(7) for b in range(a, 7)]
        random.shuffle(pecas)
        maos = [pecas[i * 7:(i + 1) * 7] for i in range(n)]
        stock = pecas[n * 7:]

        inicio, melhor, melhor_peca = 0, None, None
        for i, mao in enumerate(maos):
            for p in mao:
                chave = (p[0] == p[1], p[0] + p[1])
                if melhor is None or chave > melhor:
                    melhor, inicio, melhor_peca = chave, i, p

        maos[inicio].remove(melhor_peca)
        self.estado = {
            "fase": "jogar",
            "maos": maos,
            "stock": stock,
            "tabuleiro": [list(melhor_peca)],
            "turno": (inicio + 1) % n,
            "passes": 0,
            "vencedor": None,
            "aviso": f"{self.jogadores[inicio]['nome']} começou com {melhor_peca[0]}-{melhor_peca[1]}."
        }

    def extremos_domino(self):
        t = self.estado["tabuleiro"]
        return t[0][0], t[-1][1]

    def jogar_domino(self, idx, indice, lado):
        e = self.estado
        if e["fase"] != "jogar" or e["turno"] != idx:
            return
        mao = e["maos"][idx]
        if isinstance(indice, bool) or not isinstance(indice, int) or not 0 <= indice < len(mao):
            return
        if lado not in ("esq", "dir"):
            return
        a, b = mao[indice]
        esq, dir_ = self.extremos_domino()
        if lado == "esq":
            if b == esq:
                nova = [a, b]
            elif a == esq:
                nova = [b, a]
            else:
                return
            e["tabuleiro"].insert(0, nova)
        else:
            if a == dir_:
                nova = [a, b]
            elif b == dir_:
                nova = [b, a]
            else:
                return
            e["tabuleiro"].append(nova)

        mao.pop(indice)
        e["passes"] = 0
        nome = self.jogadores[idx]["nome"]
        e["aviso"] = f"{nome} jogou {a}-{b}."
        if not mao:
            e["vencedor"] = idx
            e["fase"] = "fim"
            e["aviso"] = f"{nome} ficou sem peças!"
            self.jogadores[idx]["pontos"] += 1
        else:
            e["turno"] = (idx + 1) % len(self.jogadores)

    def comprar_domino(self, idx):
        e = self.estado
        if e["fase"] != "jogar" or e["turno"] != idx or not e["stock"]:
            return
        esq, dir_ = self.extremos_domino()
        if pode_jogar_domino(e["maos"][idx], esq, dir_):
            return
        e["maos"][idx].append(e["stock"].pop())
        e["aviso"] = f"{self.jogadores[idx]['nome']} comprou uma peça."

    def passar_domino(self, idx):
        e = self.estado
        if e["fase"] != "jogar" or e["turno"] != idx or e["stock"]:
            return
        esq, dir_ = self.extremos_domino()
        if pode_jogar_domino(e["maos"][idx], esq, dir_):
            return
        e["passes"] += 1
        e["aviso"] = f"{self.jogadores[idx]['nome']} passou."
        if e["passes"] >= len(self.jogadores):
            somas = [sum(a + b for a, b in m) for m in e["maos"]]
            menor = min(somas)
            vencedores = [i for i, s in enumerate(somas) if s == menor]
            e["fase"] = "fim"
            if len(vencedores) == 1:
                e["vencedor"] = vencedores[0]
                self.jogadores[vencedores[0]]["pontos"] += 1
                e["aviso"] = f"Jogo bloqueado! {self.jogadores[vencedores[0]]['nome']} ganha com menos pontos ({menor})."
            else:
                e["vencedor"] = "Empate"
                e["aviso"] = "Jogo bloqueado! Empate."
        else:
            e["turno"] = (idx + 1) % len(self.jogadores)

    def vista_domino(self, idx):
        # Só envia a mão do próprio jogador; nunca as mãos dos outros nem o monte.
        e = self.estado
        maos = e["maos"]
        return {
            "fase": e["fase"],
            "tabuleiro": e["tabuleiro"],
            "turno": e["turno"],
            "vencedor": e["vencedor"],
            "aviso": e["aviso"],
            "stock": len(e["stock"]),
            "contagens": [len(m) for m in maos],
            "minha_mao": maos[idx] if idx < len(maos) else []
        }

    async def transmitir(self):
        perfis = [{"nome": j["nome"], "avatar": j["avatar"], "pontos": j["pontos"]} for j in self.jogadores]
        for idx, j in enumerate(self.jogadores):
            if self.jogo_atual == "domino":
                estado_envio = self.vista_domino(idx)
            else:
                estado_envio = self.estado.copy()
            if self.jogo_atual == "forca" and self.estado["fase"] == "adivinhar" and idx != self.estado["desafiador"] and not self.estado["vencedor"]:
                mascara = [c if normalizar_texto(c) in self.estado["letras_usadas"] or c == " " else "_" for c in self.estado["palavra"]]
                estado_envio["palavra_oculta"] = "".join(mascara)
                estado_envio["palavra"] = ""
            else:
                estado_envio["palavra_oculta"] = self.estado.get("palavra", "")

            await j["ws"].send_json({
                "tipo": "atualizacao",
                "jogador_id": idx,
                "perfis": perfis,
                "jogo": self.jogo_atual,
                "estado": estado_envio
            })

def verificar_vitoria_galo(tab):
    linhas = [
        (0, 1, 2), (3, 4, 5), (6, 7, 8),
        (0, 3, 6), (1, 4, 7), (2, 5, 8),
        (0, 4, 8), (2, 4, 6)
    ]
    for a, b, c in linhas:
        if tab[a] and tab[a] == tab[b] == tab[c]:
            return 0 if tab[a] == "X" else 1
    if "" not in tab:
        return "Empate"
    return None

def verificar_vitoria_quatro(g):
    for r in range(6):
        for c in range(7):
            p = g[r][c]
            if p == 0:
                continue
            if c + 3 < 7 and p == g[r][c+1] == g[r][c+2] == g[r][c+3]:
                return p - 1
            if r + 3 < 6 and p == g[r+1][c] == g[r+2][c] == g[r+3][c]:
                return p - 1
            if r + 3 < 6 and c + 3 < 7 and p == g[r+1][c+1] == g[r+2][c+2] == g[r+3][c+3]:
                return p - 1
            if r - 3 >= 0 and c + 3 < 7 and p == g[r-1][c+1] == g[r-2][c+2] == g[r-3][c+3]:
                return p - 1
    primeira_linha = g[0]
    if all(celula != 0 for celula in primeira_linha):
        return "Empate"
    return None

def pode_jogar_domino(mao, esq, dir_):
    return any(p[0] in (esq, dir_) or p[1] in (esq, dir_) for p in mao)

@app.websocket("/ws/{codigo_sala}")
async def websocket_endpoint(websocket: WebSocket, codigo_sala: str):
    await websocket.accept()
    codigo_sala = codigo_sala.upper()

    if codigo_sala not in salas:
        salas[codigo_sala] = GestorSala()

    sala = salas[codigo_sala]

    if len(sala.jogadores) >= 4:
        await websocket.send_json({"tipo": "erro", "mensagem": "A sala já está cheia (máximo 4 jogadores)!"})
        await websocket.close()
        return

    dados_iniciais = await websocket.receive_json()
    jogador_info = {
        "ws": websocket,
        "nome": dados_iniciais.get("nome", f"Jogador {len(sala.jogadores)+1}")[:12],
        "avatar": dados_iniciais.get("avatar", "🦊"),
        "pontos": 0
    }
    sala.jogadores.append(jogador_info)
    # Se alguém entra a meio de uma ronda de dominó, a ronda volta ao lobby
    if sala.jogo_atual == "domino" and sala.estado["fase"] != "espera":
        sala.estado = sala.novo_estado("domino")
    await sala.transmitir()

    try:
        while True:
            dados = await websocket.receive_json()
            jogador_id = next(i for i, j in enumerate(sala.jogadores) if j["ws"] == websocket)

            if dados["acao"] == "mudar_jogo":
                if dados.get("jogo") in ("galo", "quatro", "forca", "ppt", "domino"):
                    sala.jogo_atual = dados["jogo"]
                    sala.estado = sala.novo_estado(sala.jogo_atual)

            elif dados["acao"] == "reiniciar":
                desafiador_anterior = sala.estado.get("desafiador", 0)
                fase_anterior = sala.estado.get("fase")
                sala.estado = sala.novo_estado(sala.jogo_atual)
                if sala.jogo_atual == "forca":
                    sala.estado["desafiador"] = 1 - desafiador_anterior
                if sala.jogo_atual == "domino" and fase_anterior in ("jogar", "fim") and len(sala.jogadores) >= 2:
                    sala.distribuir()

            elif dados["acao"] == "jogar_galo" and sala.jogo_atual == "galo":
                pos = dados["posicao"]
                if len(sala.jogadores) >= 2 and jogador_id < 2 and sala.estado["turno"] == jogador_id and sala.estado["tabuleiro"][pos] == "" and sala.estado["vencedor"] is None:
                    sala.estado["tabuleiro"][pos] = "X" if jogador_id == 0 else "O"
                    v = verificar_vitoria_galo(sala.estado["tabuleiro"])
                    sala.estado["vencedor"] = v
                    if isinstance(v, int):
                        sala.jogadores[v]["pontos"] += 1
                    sala.estado["turno"] = 1 - jogador_id

            elif dados["acao"] == "jogar_ppt" and sala.jogo_atual == "ppt":
                if len(sala.jogadores) >= 2 and jogador_id < 2 and not sala.estado["resultado"]:
                    sala.estado["escolhas"][jogador_id] = dados["escolha"]
                    e0, e1 = sala.estado["escolhas"]
                    if e0 and e1:
                        if e0 == e1:
                            sala.estado["resultado"] = "Empate!"
                        else:
                            vence = {"pedra": "tesoura", "papel": "pedra", "tesoura": "papel"}
                            v = 0 if vence[e0] == e1 else 1
                            sala.jogadores[v]["pontos"] += 1
                            sala.estado["resultado"] = f"{sala.jogadores[v]['nome']} venceu!"

            elif dados["acao"] == "jogar_quatro" and sala.jogo_atual == "quatro":
                col = dados["coluna"]
                if len(sala.jogadores) >= 2 and jogador_id < 2 and sala.estado["turno"] == jogador_id and sala.estado["vencedor"] is None:
                    for r in range(5, -1, -1):
                        if sala.estado["grelha"][r][col] == 0:
                            sala.estado["grelha"][r][col] = jogador_id + 1
                            v = verificar_vitoria_quatro(sala.estado["grelha"])
                            sala.estado["vencedor"] = v
                            if isinstance(v, int):
                                sala.jogadores[v]["pontos"] += 1
                            sala.estado["turno"] = 1 - jogador_id
                            break

            elif dados["acao"] == "definir_forca" and sala.jogo_atual == "forca":
                palavra = dados["palavra"].strip().upper()
                if len(sala.jogadores) >= 2 and jogador_id < 2 and jogador_id == sala.estado["desafiador"] and len(palavra) >= 2:
                    sala.estado["palavra"] = palavra
                    sala.estado["tema"] = str(dados.get("tema", "")).strip()[:30]
                    sala.estado["fase"] = "adivinhar"

            elif dados["acao"] == "letra_forca" and sala.jogo_atual == "forca":
                letra = normalizar_texto(dados["letra"])
                if len(sala.jogadores) >= 2 and jogador_id < 2 and jogador_id != sala.estado["desafiador"] and sala.estado["fase"] == "adivinhar" and sala.estado["vencedor"] is None:
                    if letra not in sala.estado["letras_usadas"]:
                        sala.estado["letras_usadas"].append(letra)
                        palavra_norm = normalizar_texto(sala.estado["palavra"])
                        if letra not in palavra_norm:
                            sala.estado["vidas"] -= 1
                        
                        adivinhador = 1 - sala.estado["desafiador"]
                        if sala.estado["vidas"] <= 0:
                            sala.estado["vencedor"] = sala.estado["desafiador"]
                            sala.jogadores[sala.estado["desafiador"]]["pontos"] += 1
                        elif all(c == " " or c in sala.estado["letras_usadas"] for c in palavra_norm):
                            sala.estado["vencedor"] = adivinhador
                            sala.jogadores[adivinhador]["pontos"] += 1

            elif dados["acao"] == "comecar_domino" and sala.jogo_atual == "domino":
                if sala.estado["fase"] == "espera" and 2 <= len(sala.jogadores) <= 4:
                    sala.distribuir()

            elif dados["acao"] == "jogar_domino" and sala.jogo_atual == "domino":
                sala.jogar_domino(jogador_id, dados.get("indice"), dados.get("lado"))

            elif dados["acao"] == "comprar_domino" and sala.jogo_atual == "domino":
                sala.comprar_domino(jogador_id)

            elif dados["acao"] == "passar_domino" and sala.jogo_atual == "domino":
                sala.passar_domino(jogador_id)

            await sala.transmitir()

    except WebSocketDisconnect:
        sala.jogadores = [j for j in sala.jogadores if j["ws"] != websocket]
        if len(sala.jogadores) == 0:
            del salas[codigo_sala]
        else:
            sala.estado = sala.novo_estado(sala.jogo_atual)
            await sala.transmitir()

app.mount("/static", StaticFiles(directory="static"), name="static")

@app.get("/")
async def root():
    return FileResponse("static/index.html")