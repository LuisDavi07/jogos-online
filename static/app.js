document.addEventListener("DOMContentLoaded", () => {
    const ecraEntrada = document.querySelector("#ecra-entrada");
    const ecraJogo = document.querySelector("#ecra-jogo");
    const inputSala = document.querySelector("#codigo-sala");
    const btnEntrar = document.querySelector("#btn-entrar");
    const infoSala = document.querySelector("#info-sala");
    const infoJogador = document.querySelector("#info-jogador");
    const selectJogo = document.querySelector("#escolher-jogo");
    const btnReiniciar = document.querySelector("#btn-reiniciar");
    const statusJogo = document.querySelector("#status-jogo");

    const areaGalo = document.querySelector("#area-galo");
    const casasGalo = document.querySelectorAll(".casa");

    const areaPpt = document.querySelector("#area-ppt");
    const botoesPpt = document.querySelectorAll(".btn-ppt");
    const detalhesPpt = document.querySelector("#detalhes-ppt");

    let socket = null;
    let meuId = null;

    btnEntrar.addEventListener("click", () => {
        const codigo = inputSala.value.trim().toUpperCase();
        if (!codigo) return;

        const protocolo = window.location.protocol === "https:" ? "wss:" : "ws:";
        socket = new WebSocket(`${protocolo}//${window.location.host}/ws/${codigo}`);

        socket.onopen = () => {
            ecraEntrada.classList.add("escondido");
            ecraJogo.classList.remove("escondido");
            infoSala.innerText = `Sala: ${codigo}`;
        };

        socket.onmessage = (evento) => {
            const dados = JSON.parse(evento.data);

            if (dados.tipo === "erro") {
                alert(dados.mensagem);
                window.location.reload();
                return;
            }

            if (dados.tipo === "atualizacao") {
                meuId = dados.jogador_id;
                atualizarInterface(dados);
            }
        };
    });

    function atualizarInterface(dados) {
        selectJogo.value = dados.jogo;

        if (dados.jogo === "galo") {
            infoJogador.innerText = `Tu és: ${meuId === 0 ? "Jogador 1 (X)" : "Jogador 2 (O)"}`;
            areaGalo.classList.remove("escondido");
            areaPpt.classList.add("escondido");
            renderizarGalo(dados);
        } else if (dados.jogo === "ppt") {
            infoJogador.innerText = `Tu és: Jogador ${meuId + 1}`;
            areaGalo.classList.add("escondido");
            areaPpt.classList.remove("escondido");
            renderizarPpt(dados);
        }
    }

    function renderizarGalo(dados) {
        const estado = dados.estado;

        casasGalo.forEach((casa, idx) => {
            casa.innerText = estado.tabuleiro[idx];
        });

        if (dados.total_jogadores < 2) {
            statusJogo.innerText = "A aguardar o 2º jogador...";
        } else if (estado.vencedor) {
            statusJogo.innerText = estado.vencedor === "Empate" ? "Empate!" : `Vencedor: ${estado.vencedor}!`;
        } else {
            statusJogo.innerText = estado.turno === meuId ? "É a tua vez!" : "Vez do adversário...";
        }
    }

    function renderizarPpt(dados) {
        const estado = dados.estado;
        const minhasEscolha = estado.escolhas[meuId];
        const adversarioEscolha = estado.escolhas[1 - meuId];

        if (dados.total_jogadores < 2) {
            statusJogo.innerText = "A aguardar o 2º jogador...";
            detalhesPpt.innerText = "";
        } else if (estado.resultado) {
            statusJogo.innerText = estado.resultado;
            detalhesPpt.innerText = `J1 escolheu ${estado.escolhas[0]} | J2 escolheu ${estado.escolhas[1]}`;
        } else {
            statusJogo.innerText = minhasEscolha ? "Aguardando escolha do adversário..." : "Faz a tua escolha!";
            detalhesPpt.innerText = adversarioEscolha ? "O adversário já escolheu!" : "";
        }
    }

    selectJogo.addEventListener("change", () => {
        socket.send(JSON.stringify({ acao: "mudar_jogo", jogo: selectJogo.value }));
    });

    btnReiniciar.addEventListener("click", () => {
        socket.send(JSON.stringify({ acao: "reiniciar" }));
    });

    casasGalo.forEach((casa) => {
        casa.addEventListener("click", () => {
            const pos = parseInt(casa.dataset.pos);
            socket.send(JSON.stringify({ acao: "jogar_galo", posicao: pos }));
        });
    });

    botoesPpt.forEach((botao) => {
        botao.addEventListener("click", () => {
            const escolha = botao.dataset.escolha;
            socket.send(JSON.stringify({ acao: "jogar_ppt", escolha: escolha }));
        });
    });
});
