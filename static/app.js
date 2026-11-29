document.addEventListener("DOMContentLoaded", () => {
    const ecraEntrada = document.querySelector("#ecra-entrada");
    const ecraJogo = document.querySelector("#ecra-jogo");
    const avataresOpcoes = document.querySelectorAll(".avatar-opcao");
    const inputNome = document.querySelector("#nome-jogador");
    const inputSala = document.querySelector("#codigo-sala");
    const btnEntrar = document.querySelector("#btn-entrar");

    const infoSala = document.querySelector("#info-sala");
    const selectJogo = document.querySelector("#escolher-jogo");
    const btnReiniciar = document.querySelector("#btn-reiniciar");
    const btnSair = document.querySelector("#btn-sair");
    const statusJogo = document.querySelector("#status-jogo");

    const areaGalo = document.querySelector("#area-galo");
    const casasGalo = document.querySelectorAll(".casa");

    const areaQuatro = document.querySelector("#area-quatro");
    const grelhaQuatro = document.querySelector("#grelha-quatro");

    const areaForca = document.querySelector("#area-forca");
    const forcaDefinir = document.querySelector("#forca-definir");
    const inputPalavraForca = document.querySelector("#input-palavra-forca");
    const inputTemaForca = document.querySelector("#input-tema-forca");
    const temaForca = document.querySelector("#tema-forca");
    const btnEnviarPalavra = document.querySelector("#btn-enviar-palavra");
    const forcaAdivinhar = document.querySelector("#forca-adivinhar");
    const vidasForca = document.querySelector("#vidas-forca");
    const displayPalavra = document.querySelector("#display-palavra");
    const tecladoForca = document.querySelector("#teclado-forca");

    const areaPpt = document.querySelector("#area-ppt");
    const botoesPpt = document.querySelectorAll(".btn-ppt");
    const detalhesPpt = document.querySelector("#detalhes-ppt");

    let avatarSelecionado = "🦊";
    let socket = null;
    let meuId = null;

    function tocarSom(freq = 440, duracao = 0.08) {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.frequency.value = freq;
            gain.gain.value = 0.05;
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + duracao);
        } catch (e) {}
    }

    avataresOpcoes.forEach(op => {
        op.addEventListener("click", () => {
            avataresOpcoes.forEach(a => a.classList.remove("selecionado"));
            op.classList.add("selecionado");
            avatarSelecionado = op.dataset.avatar;
            tocarSom(520, 0.05);
        });
    });

    const letrasAlfabeto = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
    letrasAlfabeto.forEach(letra => {
        const btn = document.createElement("button");
        btn.classList.add("tecla-letra");
        btn.innerText = letra;
        btn.dataset.letra = letra;
        btn.addEventListener("click", () => {
            socket.send(JSON.stringify({ acao: "letra_forca", letra: letra }));
            tocarSom(480, 0.06);
        });
        tecladoForca.appendChild(btn);
    });

    btnEntrar.addEventListener("click", () => {
        const codigo = inputSala.value.trim().toUpperCase();
        const nome = inputNome.value.trim() || "Jogador";
        if (!codigo) return;

        const protocolo = window.location.protocol === "https:" ? "wss:" : "ws:";
        const sock = new WebSocket(`${protocolo}//${window.location.host}/ws/${codigo}`);
        socket = sock;
        let erroRecebido = false;

        socket.onopen = () => {
            socket.send(JSON.stringify({ nome: nome, avatar: avatarSelecionado }));
            ecraEntrada.classList.add("escondido");
            ecraJogo.classList.remove("escondido");
            infoSala.innerText = codigo;
            tocarSom(600, 0.1);
        };

        socket.onmessage = (evento) => {
            const dados = JSON.parse(evento.data);
            if (dados.tipo === "erro") {
                erroRecebido = true;
                alert(dados.mensagem);
                window.location.reload();
                return;
            }
            if (dados.tipo === "atualizacao") {
                meuId = dados.jogador_id;
                atualizarInterface(dados);
            }
        };

        socket.onclose = () => {
            // Ignora se saíste de propósito, se já entraste noutra ligação ou se foi um erro tratado
            if (socket !== sock || erroRecebido) return;
            socket = null;
            alert("Perdeste a ligação ao servidor.");
            voltarAoInicio();
        };
    });

    function voltarAoInicio() {
        meuId = null;
        destacarTurno(-1);
        ecraJogo.classList.add("escondido");
        ecraEntrada.classList.remove("escondido");
    }

    function sairDaSala() {
        const s = socket;
        socket = null;
        if (s) s.close();
        voltarAoInicio();
        tocarSom(300, 0.1);
    }

    function atualizarInterface(dados) {
        selectJogo.value = dados.jogo;
        const j0 = dados.perfis.at(0);
        const j1 = dados.perfis.at(1);

        document.querySelector("#av-j0").innerText = j0 ? j0.avatar : "❓";
        document.querySelector("#nome-j0").innerText = j0 ? j0.nome : "À espera...";
        document.querySelector("#pts-j0").innerText = j0 ? j0.pontos : "0";

        document.querySelector("#av-j1").innerText = j1 ? j1.avatar : "❓";
        document.querySelector("#nome-j1").innerText = j1 ? j1.nome : "À espera...";
        document.querySelector("#pts-j1").innerText = j1 ? j1.pontos : "0";

        areaGalo.classList.add("escondido");
        areaQuatro.classList.add("escondido");
        areaForca.classList.add("escondido");
        areaPpt.classList.add("escondido");

        if (dados.jogo === "galo") {
            areaGalo.classList.remove("escondido");
            renderizarGalo(dados);
        } else if (dados.jogo === "quatro") {
            areaQuatro.classList.remove("escondido");
            renderizarQuatro(dados);
        } else if (dados.jogo === "forca") {
            areaForca.classList.remove("escondido");
            renderizarForca(dados);
        } else if (dados.jogo === "ppt") {
            areaPpt.classList.remove("escondido");
            renderizarPpt(dados);
        }
    }

    function destacarTurno(turnoId) {
        document.querySelector("#card-j0").classList.toggle("ativo", turnoId === 0);
        document.querySelector("#card-j1").classList.toggle("ativo", turnoId === 1);
    }

    function renderizarGalo(dados) {
        const st = dados.estado;
        const p = dados.perfis;
        casasGalo.forEach((casa, idx) => casa.innerText = st.tabuleiro[idx]);

        if (p.length < 2) {
            statusJogo.innerText = "A aguardar o 2º jogador...";
            destacarTurno(-1);
        } else if (st.vencedor !== null) {
            destacarTurno(-1);
            statusJogo.innerText = st.vencedor === "Empate" ? "Empate!" : `🏆 ${p[st.vencedor].nome} venceu!`;
        } else {
            destacarTurno(st.turno);
            statusJogo.innerText = st.turno === meuId ? "É a tua vez!" : `Vez de ${p[st.turno].nome}...`;
        }
    }

    function renderizarQuatro(dados) {
        const st = dados.estado;
        const p = dados.perfis;
        grelhaQuatro.innerHTML = "";

        for (let r = 0; r < 6; r++) {
            for (let c = 0; c < 7; c++) {
                const celula = document.createElement("div");
                celula.classList.add("ficha-quatro");
                if (st.grelha[r][c] === 1) celula.classList.add("j0");
                if (st.grelha[r][c] === 2) celula.classList.add("j1");
                celula.addEventListener("click", () => {
                    socket.send(JSON.stringify({ acao: "jogar_quatro", coluna: c }));
                    tocarSom(350, 0.06);
                });
                grelhaQuatro.appendChild(celula);
            }
        }

        if (p.length < 2) {
            statusJogo.innerText = "A aguardar o 2º jogador...";
            destacarTurno(-1);
        } else if (st.vencedor !== null) {
            destacarTurno(-1);
            statusJogo.innerText = st.vencedor === "Empate" ? "Empate!" : `🏆 ${p[st.vencedor].nome} venceu!`;
        } else {
            destacarTurno(st.turno);
            statusJogo.innerText = st.turno === meuId ? "Tua vez! Clica numa coluna" : `Vez de ${p[st.turno].nome}...`;
        }
    }

    function renderizarForca(dados) {
        const st = dados.estado;
        const p = dados.perfis;
        forcaDefinir.classList.add("escondido");
        forcaAdivinhar.classList.add("escondido");

        if (p.length < 2) {
            statusJogo.innerText = "A aguardar o 2º jogador...";
            destacarTurno(-1);
            return;
        }

        if (st.fase === "definir") {
            destacarTurno(st.desafiador);
            if (meuId === st.desafiador) {
                statusJogo.innerText = "Escolhe a palavra secreta!";
                forcaDefinir.classList.remove("escondido");
            } else {
                statusJogo.innerText = `${p[st.desafiador].nome} está a escrever uma palavra...`;
            }
        } else {
            const adivinhador = 1 - st.desafiador;
            forcaAdivinhar.classList.remove("escondido");
            vidasForca.innerText = st.vidas;
            temaForca.innerText = st.tema ? `Tema: ${st.tema}` : "";
            temaForca.classList.toggle("escondido", !st.tema);
            displayPalavra.innerHTML = "";
            st.palavra_oculta.split("").forEach(c => {
                const el = document.createElement("span");
                el.className = c === " " ? "espaco-palavra" : "letra-palavra";
                el.textContent = c === " " ? "" : c;
                displayPalavra.appendChild(el);
            });

            document.querySelectorAll(".tecla-letra").forEach(btn => {
                btn.disabled = st.letras_usadas.includes(btn.dataset.letra) || meuId === st.desafiador || st.vencedor !== null;
            });

            if (st.vencedor !== null) {
                destacarTurno(-1);
                statusJogo.innerText = `🏆 ${p[st.vencedor].nome} venceu a ronda!`;
            } else {
                destacarTurno(adivinhador);
                statusJogo.innerText = meuId === adivinhador ? "Adivinha a palavra!" : `${p[adivinhador].nome} está a tentar adivinhar...`;
            }
        }
    }

    function renderizarPpt(dados) {
        const st = dados.estado;
        const p = dados.perfis;
        destacarTurno(-1);

        if (p.length < 2) {
            statusJogo.innerText = "A aguardar o 2º jogador...";
            detalhesPpt.innerText = "";
        } else if (st.resultado) {
            const j0 = p.at(0);
            const j1 = p.at(1);
            const esc0 = st.escolhas.at(0);
            const esc1 = st.escolhas.at(1);
            statusJogo.innerText = `🏆 ${st.resultado}`;
            detalhesPpt.innerText = `${j0.nome}: ${esc0} | ${j1.nome}: ${esc1}`;
        } else {
            const minha = st.escolhas[meuId];
            const adv = st.escolhas[1 - meuId];
            statusJogo.innerText = minha ? "Aguardando o adversário..." : "Faz a tua escolha!";
            detalhesPpt.innerText = adv ? `${p.at(1 - meuId).nome} já escolheu!` : ""
        }
    }
    selectJogo.addEventListener("change", () => socket.send(JSON.stringify({ acao: "mudar_jogo", jogo: selectJogo.value })));
    btnReiniciar.addEventListener("click", () => socket.send(JSON.stringify({ acao: "reiniciar" })));
    btnSair.addEventListener("click", sairDaSala);
    casasGalo.forEach(casa => {
        casa.addEventListener("click", () => {
            socket.send(JSON.stringify({ acao: "jogar_galo", posicao: parseInt(casa.dataset.pos) }));
            tocarSom(420, 0.06);
        });
    });
    btnEnviarPalavra.addEventListener("click", () => {
        const palavra = inputPalavraForca.value.trim();
        if (palavra.length >= 2) {
            socket.send(JSON.stringify({ acao: "definir_forca", palavra: palavra, tema: inputTemaForca.value.trim() }));
            inputPalavraForca.value = "";
            inputTemaForca.value = "";
        }
    });
    botoesPpt.forEach(botao => {
        botao.addEventListener("click", () => {
            socket.send(JSON.stringify({ acao: "jogar_ppt", escolha: botao.dataset.escolha }));
            tocarSom(500, 0.06);
        });
    });
});