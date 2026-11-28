from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

app = FastAPI()

salas = {}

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

    async def transmitir(self):
        for idx, ws in enumerate(self.jogadores):
            await ws.send_json({
                "tipo": "atualizacao",
                "jogador_id": idx,
                "total_jogadores": len(self.jogadores),
                "jogo": self.jogo_atual,
                "estado": self.estado
            })

def verificar_vitoria_galo(tab):
    linhas = [(0, 1, 2), (3, 4, 5), (6, 7, 8),
        (0, 3, 6), (1, 4, 7), (2, 5, 8),
        (0, 4, 8), (2, 4, 6)
    ]
    for a, b, c in linhas:
        if tab[a] and tab[a] == tab[b] == tab[c]:
            return tab[a]
    if "" not in tab:
        return "Empate"
    return None

def verificar_vitoria_ppt(e0, e1):
    if e0 == e1:
        return "Empate!"
    vence = {"pedra": "tesoura", "papel": "pedra", "tesoura": "papel"}
    if vence[e0] == e1:
        return "Jogador 1 venceu!"
    return "Jogador 2 venceu!"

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

    sala.jogadores.append(websocket)
    await sala.transmitir()

    try:
        while True:
            dados = await websocket.receive_json()
            jogador_id = sala.jogadores.index(websocket)

            if dados["acao"] == "mudar_jogo":
                sala.jogo_atual = dados["jogo"]
                sala.estado = sala.novo_estado(sala.jogo_atual)

            elif dados["acao"] == "reiniciar":
                sala.estado = sala.novo_estado(sala.jogo_atual)

            elif dados["acao"] == "jogar_galo" and sala.jogo_atual == "galo":
                pos = dados["posicao"]
                if (len(sala.jogadores) == 2 and 
                    sala.estado["turno"] == jogador_id and 
                    sala.estado["tabuleiro"][pos] == "" and 
                    not sala.estado["vencedor"]):
                    
                    simbolo = "X" if jogador_id == 0 else "O"
                    sala.estado["tabuleiro"][pos] = simbolo
                    sala.estado["vencedor"] = verificar_vitoria_galo(sala.estado["tabuleiro"])
                    sala.estado["turno"] = 1 - jogador_id

            elif dados["acao"] == "jogar_ppt" and sala.jogo_atual == "ppt":
                if len(sala.jogadores) == 2 and not sala.estado["resultado"]:
                    sala.estado["escolhas"][jogador_id] = dados["escolha"]
                    e0, e1 = sala.estado["escolhas"]
                    if e0 and e1:
                        sala.estado["resultado"] = verificar_vitoria_ppt(e0, e1)

            await sala.transmitir()

    except WebSocketDisconnect:
        if websocket in sala.jogadores:
            sala.jogadores.remove(websocket)
        if len(sala.jogadores) == 0:
            del salas[codigo_sala]
        else:
            sala.estado = sala.novo_estado(sala.jogo_atual)
            await sala.transmitir()

app.mount("/static", StaticFiles(directory="static"), name="static")

@app.get("/")
async def root():
    return FileResponse("static/index.html")
