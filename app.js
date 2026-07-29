
/* ═══════════════════════════════════════════════
   ETA Belmonte Dashboard — app.js
   Comunicação: MQTT via HiveMQ Cloud (WSS)
   Hospedagem:  Github pages
   Acesso:      Celular e PC pela internet
═══════════════════════════════════════════════ */
 
'use strict';
 
/* ═══ CONFIGURAÇÃO MQTT ═══════════════════════ */
const CONFIG = {
    host:    '610c167271144fcd85123c447dfc72bd.s1.eu.hivemq.cloud', // ← seu host do HiveMQ
    port:   8884,           // wss - obrigatório no browser
    usuario: 'saae',          // seu usuario no HiveMQ
    senha: '31415926',          // sua senha HiveMQ
    clientId: 'netlify_' + Math.random().toString(16).slice(2, 8)
};

/* TÓPICOS MQTT (com wildcard de nível único "+") */
const TOPICOS = {
    BOMBAS: 'estacao/bombas/+',
    ANALOGICAS: 'estacao/analogicas/+',
    VOLUME: 'estacao/volume/+',
    STATUS: 'estacao/status'
};

/* quantidade de bombas exibidas no dashboard */
const TOTAL_BOMBAS = 6;

/* variaveis globais */
let cliente = null;
let totalAtualizacoes = 0;

/* utilitários */
function horaAtual() {
    return new Date().toLocaleTimeString('pt-BR', { hour12: false });
}

function setText(id, valor) {
    const el = document.getElementById(id);
    if (el) el.textContent = valor;
}

/* extrai o ultimo segmento de um tópico: "estacao/bomba/3" -> "3" */
function ultimoSegmento(topico) {
    const partes = topico.split('/');
    return partes[partes.length - 1];
    
}

/* STATUS CONEXÃO */
function setStatus(estado) {
    const bolinha = document.getElementById('bolinhaStatus');
    const texto = document.getElementById('textoStatus');

    bolinha.classList.remove('conectado', 'erro', 'aguardando');

    const estados = {
        conectado:  {classe: 'conectado', texto: 'HiveMQ conectado' },
        erro:       {classe: 'erro', texto: 'Sem conexão' },
        aguardando: {classe: 'aguardando', texto: 'Conectando'}
    };

    const cfg = estados[estado];
    if (cfg) {
        bolinha.classList.add(cfg.classe);
        texto.textContent = cfg.texto;
    }
}

/*  CONEXÃO MQTT  */
function conectar() {
    setStatus('aguardando');

    const url = `wss://${CONFIG.host}:${CONFIG.port}/mqtt`;

    cliente = mqtt.connect(url, {
        clientId:        CONFIG.clientId,
        username:        CONFIG.usuario,
        password:        CONFIG.senha,
        clean:           true,
        reconnectPeriod: 5000,  // tenta reconectar a cada 5s
        connectTimeout:  10000  // timeout de 10s
    });

    /* conectado */
    cliente.on('connect', function() {
        setStatus('conectado');
        console.log('MQTT conectado ao HiveMQ');

        Object.entries(TOPICOS).forEach(function ([nome, topico]) {
            cliente.subscribe(topico, {qos: 1}, function(err) {
                if (err) console.error('Erro ao assinar ' + nome + ':', err);
                else        console.log('Inscrito em:', topico);
            });
        });
    });

    /*  MENSAGEM RECEBIDA  */
    cliente.on('message', function(topico, mensagem) {
        const payload = mensagem.toString();

        if (topico === 'estacao/status') {
            atualizarStatusIot(payload);
        } else if (topico.startsWith('estacao/bombas/')) {
            const bruto = ultimoSegmento(topico);
            const numero = bruto.replace(/[^0-9]/g, ""); // extrai apenas o numero
            atualizarBomba(numero, payload);
        } else if (topico.startsWith('estacao/analogicas/')) {
            atualizarAnalogica(ultimoSegmento(topico), payload);
        } else if (topico.startsWith('estacao/volume/')) {
            atualizarVolume(ultimoSegmento(topico), payload);
        } else {
            return; //tópico não reconhecido, ignora sem contar atualização
        }

        totalAtualizacoes++;
        setText('contadorMsgs', totalAtualizacoes + 'atualizações');
    });

    /* ERRO */
    cliente.on('error', function(err) {
        setStatus('erro');
        console.error('Erro MQTT', err.message);
    });

    /* Desconectado */
    cliente.on('close', function () {
        setStatus('erro');
        console.log('MQTT desconectado. Tentando reconectar...');
    });

    /* Reconectando */
    cliente.on('reconnect', function(){
        setStatus('aguardando');
        console.log('Reconectando ao HiveMQ...');
    });

}

/* ATUALIZAR STATUS DO IOT */

function atualizarStatusIot(payload) {
    const online = payload.trim().toLowerCase() === 'online';
    const bolinha = document.getElementById('bolinhaIot');
    const texto = document.getElementById('textoIot');


    if (bolinha) {
        bolinha.classList.remove('conectado', 'erro');
        bolinha.classList.add(online ? 'conectado' : 'erro');
    }

    if (texto) {
        texto.textContent = online ? 'IOT2050 comunicando' : 'IOT2050 sem comunicação';
    }
}

/* ATUALIZAR STATUS DE UMA BOMBA */
/* topico: "estacao/bombas/3" -> numero = 3
    payload esperado: "LIGADO" ou "DESLIGADO" (texto puro, não JSON) */

function atualizarBomba (numero, payload) {


    const ligado = payload.trim().toUpperCase() === 'LIGADO';
    const classe = ligado ? 'ligado' : 'desligado';
    const estado = ligado ? 'LIGADO' : 'DESLIGADO';
    const hora = horaAtual();

    const card = document.getElementById('card-bomba-' + numero);
    if (card) {
        card.classList.remove('ligado', 'desligado');
        card.classList.add(classe);
    }

    const led = document.getElementById('led-bomba-' + numero);
    if (led) {
        led.classList.remove('ligado', 'desligado');
        led.classList.add(classe);
    }

    setText('estado-bomba-' + numero, estado);
    setText('horario-bomba-' + numero, hora);
}


/* ATUALIZAR LEITURA DE ANALÓGICAS */
/* topico "estacao/analogicas/pressao_saida_mca" -> chave = "pressao_saida_mca"
    payload esperado: numero em texto (ex: "45.32") */

const ANALOGICAS_CFG = {
    pressao_saida_mca: { id: 'pressao', unidade: ' mca', casas: 2},
    vazao1_ls: { id: 'vazao1', unidade: ' L/s', casas: 2},
    vazao2_ls: { id: 'vazao2', unidade: ' L/s', casas: 2},
    vazao3_ls: { id: 'vazao3', unidade: ' L/s', casas: 2},
    vazao_total_ls: { id: 'vazaototal', unidade: ' L/s', casas: 2}
};

function atualizarAnalogica(chave, payload) {
    const cfg = ANALOGICAS_CFG[chave];
    if (!cfg) return; // chave desconhecida, ignora

    let valorNum = parseFloat(payload);
    if (!isNaN(valorNum) && valorNum < 0) valorNum = 0; // não deixa mostrar negativo

    const texto = isNaN(valorNum) ? '-' : valorNum.toFixed(cfg.casas) + '' + cfg.unidade;

    setText('valor-' + cfg.id, texto);
    setText('horario-analogicas', horaAtual());
    setText('horario-pressao', horaAtual() );

}


/* ═══ ATUALIZAR VOLUME ACUMULADO ══════════════ */
/* topico: "estacao/volume/vol1_m3" → chave = "vol1_m3"
   payload esperado: número em texto (ex: "236.4600") */

const VOLUME_CFG = {
    vol1_m3:        {id: 'vol1', casas: 3},
    vol2_m3:        {id: 'vol2', casas: 3},
    vol3_m3:        {id: 'vol3', casas: 3},
    vol_total_m3:   {id: 'voltotal', casas: 3}
};

function atualizarVolume(chave, payload) {
    const cfg = VOLUME_CFG[chave];
    if (!cfg) return; // chave desconhecida, ignora

    const valorNum = parseFloat(payload);
    const texto = isNaN(valorNum) ? '-' : valorNum.toFixed(cfg.casas) + ' m³';

    setText('valor-' + cfg.id, texto);
    setText('horario-volume', horaAtual());
}

/* INICIALIZAÇÃO */
document.addEventListener('DOMContentLoaded', function() {
    console.log('Dashboard iniciado. Conectando ao HiveMQ...');
    conectar();
});
