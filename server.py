from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
import unicodedata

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

    async def transmitir(self):
        perfis = [{"nome": j["nome"], "avatar": j["avatar"], "pontos": j["pontos"]} for j in self.jogadores]
        for idx, j in enumerate(self.jogadores):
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

@app.websocket("/ws/{codigo_sala}")
async def websocket_endpoint(websocket: WebSocket, codigo_sala: str):
    await websocket.accept()
    codigo_sala = codigo_sala.upper()

    if codigo_sala not in salas:
        salas[codigo_sala] = GestorSala()

    sala = salas[codigo_sala]

    if len(sala.jogadores) >= 2:
        await websocket.send_json({"tipo": "erro", "mensagem": "A sala já está cheia!"})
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
    await sala.transmitir()

    try:
        while True:
            dados = await websocket.receive_json()
            jogador_id = next(i for i, j in enumerate(sala.jogadores) if j["ws"] == websocket)

            if dados["acao"] == "mudar_jogo":
                sala.jogo_atual = dados["jogo"]
                sala.estado = sala.novo_estado(sala.jogo_atual)

            elif dados["acao"] == "reiniciar":
                desafiador_anterior = sala.estado.get("desafiador", 0)
                sala.estado = sala.novo_estado(sala.jogo_atual)
                if sala.jogo_atual == "forca":
                    sala.estado["desafiador"] = 1 - desafiador_anterior

            elif dados["acao"] == "jogar_galo" and sala.jogo_atual == "galo":
                pos = dados["posicao"]
                if len(sala.jogadores) == 2 and sala.estado["turno"] == jogador_id and sala.estado["tabuleiro"][pos] == "" and sala.estado["vencedor"] is None:
                    sala.estado["tabuleiro"][pos] = "X" if jogador_id == 0 else "O"
                    v = verificar_vitoria_galo(sala.estado["tabuleiro"])
                    sala.estado["vencedor"] = v
                    if isinstance(v, int):
                        sala.jogadores[v]["pontos"] += 1
                    sala.estado["turno"] = 1 - jogador_id

            elif dados["acao"] == "jogar_ppt" and sala.jogo_atual == "ppt":
                if len(sala.jogadores) == 2 and not sala.estado["resultado"]:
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
                if len(sala.jogadores) == 2 and sala.estado["turno"] == jogador_id and sala.estado["vencedor"] is None:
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
                if len(sala.jogadores) == 2 and jogador_id == sala.estado["desafiador"] and len(palavra) >= 2:
                    sala.estado["palavra"] = palavra
                    sala.estado["tema"] = str(dados.get("tema", "")).strip()[:30]
                    sala.estado["fase"] = "adivinhar"

            elif dados["acao"] == "letra_forca" and sala.jogo_atual == "forca":
                letra = normalizar_texto(dados["letra"])
                if len(sala.jogadores) == 2 and jogador_id != sala.estado["desafiador"] and sala.estado["fase"] == "adivinhar" and sala.estado["vencedor"] is None:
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