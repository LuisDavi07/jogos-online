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

    const placarJogadores = document.querySelector("#placar-jogadores");

    const areaDomino = document.querySelector("#area-domino");
    const dominoInfo = document.querySelector("#domino-info");
    const dominoExtremos = document.querySelector("#domino-extremos");
    const dominoTabuleiro = document.querySelector("#domino-tabuleiro");
    const dominoAviso = document.querySelector("#domino-aviso");
    const dominoMao = document.querySelector("#domino-mao");
    const dominoEscolha = document.querySelector("#domino-escolha");
    const btnComecarDomino = document.querySelector("#btn-comecar-domino");
    const btnComprarDomino = document.querySelector("#btn-comprar-domino");
    const btnPassarDomino = document.querySelector("#btn-passar-domino");
    const btnDominoEsq = document.querySelector("#btn-domino-esq");
    const btnDominoDir = document.querySelector("#btn-domino-dir");
    let indiceSelecionado = null;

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
        renderizarPlacar(dados);

        areaGalo.classList.add("escondido");
        areaQuatro.classList.add("escondido");
        areaForca.classList.add("escondido");
        areaPpt.classList.add("escondido");
        areaDomino.classList.add("escondido");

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
        } else if (dados.jogo === "domino") {
            areaDomino.classList.remove("escondido");
            renderizarDomino(dados);
        }

        // Nos jogos de 2 jogadores, quem entra em 3.º ou 4.º lugar apenas assiste
        if (dados.jogo !== "domino" && meuId >= 2) {
            statusJogo.innerText += " 👀 (a assistir)";
        }
    }

    function destacarTurno(turnoId) {
        document.querySelectorAll(".jogador-card").forEach((card, i) => {
            card.classList.toggle("ativo", i === turnoId);
        });
    }

    function renderizarPlacar(dados) {
        const perfis = dados.perfis;
        const lugares = Math.max(2, perfis.length);
        placarJogadores.innerHTML = "";

        for (let i = 0; i < lugares; i++) {
            const pf = perfis[i];
            if (lugares === 2 && i === 1) {
                const vs = document.createElement("span");
                vs.className = "vs-texto";
                vs.innerText = "VS";
                placarJogadores.appendChild(vs);
            }
            const card = document.createElement("div");
            card.className = "jogador-card";

            const av = document.createElement("span");
            av.className = "avatar-grande";
            av.innerText = pf ? pf.avatar : "❓";

            const nome = document.createElement("span");
            nome.className = "nome-placar";
            nome.innerText = pf ? pf.nome + (i === dados.jogador_id ? " (tu)" : "") : "À espera...";

            const pts = document.createElement("span");
            pts.className = "pontos-placar";
            pts.innerText = pf ? pf.pontos : "0";

            card.append(av, nome, pts);
            placarJogadores.appendChild(card);
        }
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

    // ---------- Dominó ----------
    const PIPS = {
        0: [], 1: [4], 2: [0, 8], 3: [0, 4, 8],
        4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8]
    };

    function criarMetade(n) {
        const m = document.createElement("div");
        m.className = "metade";
        for (let i = 0; i < 9; i++) {
            const s = document.createElement("span");
            s.className = PIPS[n].includes(i) ? "slot pip" : "slot";
            m.appendChild(s);
        }
        return m;
    }

    function criarPeca(a, b) {
        const el = document.createElement("div");
        el.className = "peca" + (a === b ? " dupla" : "");
        el.appendChild(criarMetade(a));
        el.appendChild(criarMetade(b));
        return el;
    }

    function pecaJogavel(pc, esq, dir) {
        return pc[0] === esq || pc[1] === esq || pc[0] === dir || pc[1] === dir;
    }

    function limparDomino() {
        dominoInfo.innerHTML = "";
        dominoExtremos.innerText = "";
        dominoTabuleiro.innerHTML = "";
        dominoAviso.innerText = "";
        dominoMao.innerHTML = "";
        dominoEscolha.classList.add("escondido");
        [btnComecarDomino, btnComprarDomino, btnPassarDomino].forEach(b => b.classList.add("escondido"));
        indiceSelecionado = null;
    }

    function enviarJogadaDomino(indice, lado) {
        socket.send(JSON.stringify({ acao: "jogar_domino", indice: indice, lado: lado }));
        tocarSom(380, 0.06);
        indiceSelecionado = null;
        dominoEscolha.classList.add("escondido");
    }

    function escolherPecaDomino(indice, pc, esq, dir, el) {
        const lados = [];
        if (pc[0] === esq || pc[1] === esq) lados.push("esq");
        if ((pc[0] === dir || pc[1] === dir) && !(esq === dir && lados.length)) lados.push("dir");

        if (lados.length === 1) {
            enviarJogadaDomino(indice, lados[0]);
            return;
        }
        indiceSelecionado = indice;
        dominoMao.querySelectorAll(".peca").forEach(x => x.classList.remove("selecionada"));
        el.classList.add("selecionada");
        btnDominoEsq.innerText = `⬅️ Esquerda (${esq})`;
        btnDominoDir.innerText = `Direita (${dir}) ➡️`;
        dominoEscolha.classList.remove("escondido");
    }

    function renderizarDomino(dados) {
        const st = dados.estado;
        const p = dados.perfis;
        limparDomino();

        if (p.length < 2) {
            statusJogo.innerText = "A aguardar jogadores (2 a 4)...";
            destacarTurno(-1);
            return;
        }

        if (st.fase === "espera") {
            destacarTurno(-1);
            statusJogo.innerText = `${p.length} jogadores na sala. Podem começar!`;
            btnComecarDomino.classList.remove("escondido");
            return;
        }

        const emJogo = st.vencedor === null;

        // Quantas peças cada jogador tem na mão
        const rotulo = document.createElement("span");
        rotulo.innerText = "Peças na mão:";
        dominoInfo.appendChild(rotulo);
        st.contagens.forEach((n, i) => {
            const chip = document.createElement("span");
            chip.className = "chip-domino" + (emJogo && i === st.turno ? " ativo" : "");
            chip.innerText = `${p[i].avatar} ${n}`;
            dominoInfo.appendChild(chip);
        });
        const monte = document.createElement("span");
        monte.innerText = `· Monte: ${st.stock}`;
        dominoInfo.appendChild(monte);

        // Mesa
        st.tabuleiro.forEach(pc => dominoTabuleiro.appendChild(criarPeca(pc[0], pc[1])));
        const esq = st.tabuleiro[0][0];
        const dir = st.tabuleiro[st.tabuleiro.length - 1][1];
        dominoExtremos.innerText = `◀ ${esq}   |   ${dir} ▶`;
        dominoAviso.innerText = st.aviso || "";

        // Mão
        const minhaVez = emJogo && st.turno === meuId;
        const mao = st.minha_mao;
        const temJogavel = mao.some(pc => pecaJogavel(pc, esq, dir));
        mao.forEach((pc, i) => {
            const el = criarPeca(pc[0], pc[1]);
            if (minhaVez) {
                if (pecaJogavel(pc, esq, dir)) {
                    el.classList.add("jogavel");
                    el.addEventListener("click", () => escolherPecaDomino(i, pc, esq, dir, el));
                } else {
                    el.classList.add("bloqueada");
                }
            }
            dominoMao.appendChild(el);
        });

        if (minhaVez && !temJogavel) {
            if (st.stock > 0) {
                btnComprarDomino.innerText = `📥 Comprar peça (${st.stock} no monte)`;
                btnComprarDomino.classList.remove("escondido");
            } else {
                btnPassarDomino.classList.remove("escondido");
            }
        }

        // Estado
        if (!emJogo) {
            destacarTurno(-1);
            statusJogo.innerText = st.vencedor === "Empate" ? "Empate!" : `🏆 ${p[st.vencedor].nome} venceu a ronda!`;
        } else {
            destacarTurno(st.turno);
            if (minhaVez) {
                statusJogo.innerText = temJogavel ? "É a tua vez! Escolhe uma peça" : "Sem jogada possível!";
            } else {
                statusJogo.innerText = `Vez de ${p[st.turno].nome}...`;
            }
        }
    }

    selectJogo.addEventListener("change", () => socket.send(JSON.stringify({ acao: "mudar_jogo", jogo: selectJogo.value })));
    btnReiniciar.addEventListener("click", () => socket.send(JSON.stringify({ acao: "reiniciar" })));
    btnSair.addEventListener("click", sairDaSala);
    btnComecarDomino.addEventListener("click", () => socket.send(JSON.stringify({ acao: "comecar_domino" })));
    btnComprarDomino.addEventListener("click", () => {
        socket.send(JSON.stringify({ acao: "comprar_domino" }));
        tocarSom(300, 0.06);
    });
    btnPassarDomino.addEventListener("click", () => socket.send(JSON.stringify({ acao: "passar_domino" })));
    btnDominoEsq.addEventListener("click", () => {
        if (indiceSelecionado !== null) enviarJogadaDomino(indiceSelecionado, "esq");
    });
    btnDominoDir.addEventListener("click", () => {
        if (indiceSelecionado !== null) enviarJogadaDomino(indiceSelecionado, "dir");
    });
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