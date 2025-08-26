const { Client, GatewayIntentBits, ChannelType } = require('discord.js');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildVoiceStates,
    ],
});

const prefix = '!';

const voiceJoinTimestamps = new Map();
const voiceTotalTimes = new Map();

function formatDuration(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return `${hours}h ${minutes}m ${seconds}s`;
}

async function fetchAllMessages(channel, afterDate) {
    let lastId = null;
    let allMessages = [];
    let reachedDate = false;
    while (!reachedDate) {
        const options = { limit: 100 };
        if (lastId) options.before = lastId;
        const messages = await channel.messages.fetch(options);
        if (messages.size === 0) break;
        for (const msg of messages.values()) {
            if (msg.createdAt < afterDate) {
                reachedDate = true;
                break;
            }
            if (msg.content && msg.content.trim().length >= 12) {
                allMessages.push(msg);
            }
        }
        lastId = messages.last().id;
    }
    return allMessages;
}

client.once('ready', () => {
    console.log(`Bot logado como ${client.user.tag}`);
});

client.on('voiceStateUpdate', (oldState, newState) => {
    const userId = newState.id;
    if (!oldState.channelId && newState.channelId) {
        voiceJoinTimestamps.set(userId, Date.now());
    } else if (oldState.channelId && !newState.channelId) {
        const joinTime = voiceJoinTimestamps.get(userId);
        if (joinTime) {
            const duration = Date.now() - joinTime;
            const total = voiceTotalTimes.get(userId) || 0;
            voiceTotalTimes.set(userId, total + duration);
            voiceJoinTimestamps.delete(userId);
        }
    } else if (oldState.channelId && newState.channelId && oldState.channelId !== newState.channelId) {
        const joinTime = voiceJoinTimestamps.get(userId);
        if (joinTime) {
            const duration = Date.now() - joinTime;
            const total = voiceTotalTimes.get(userId) || 0;
            voiceTotalTimes.set(userId, total + duration);
        }
        voiceJoinTimestamps.set(userId, Date.now());
    }
});

client.on('messageCreate', async (message) => {
    if (message.author.bot || !message.content.startsWith(prefix)) return;
    const args = message.content.slice(prefix.length).trim().split(/ +/);
    const command = args.shift().toLowerCase();

    if (command === 'contar_mensagens') {
        const dias = parseInt(args[0]);
        if (isNaN(dias)) {
            message.reply('Por favor, use: `!contar_mensagens <número_de_dias>`');
            return;
        }
        const dataLimite = new Date();
        dataLimite.setDate(dataLimite.getDate() - dias);
        const contagemMensagens = new Map();
        let mensagemAviso;
        try {
            mensagemAviso = await message.channel.send(`Contando mensagens dos últimos ${dias} dias...`);
            const mensagens = await fetchAllMessages(message.channel, dataLimite);
            for (const msg of mensagens) {
                if (!msg.author.bot) {
                    const member = await message.guild.members.fetch(msg.author.id).catch(() => null);
                    const nomeAutor = member ? member.displayName : msg.author.username;
                    const contagemAtual = contagemMensagens.get(nomeAutor) || 0;
                    contagemMensagens.set(nomeAutor, contagemAtual + 1);
                }
            }
            await mensagemAviso.delete();
            if (contagemMensagens.size > 0) {
                const listaOrdenada = Array.from(contagemMensagens.entries())
                    .sort((a, b) => b[1] - a[1])
                    .map(([nome, contagem]) => `- **${nome}**: ${contagem} mensagens`)
                    .join('\n');
                const resposta = `**Contagem de mensagens (12+ caracteres) nos últimos ${dias} dias:**\n${listaOrdenada}`;
                message.channel.send(resposta);
            } else {
                message.channel.send('Nenhuma mensagem encontrada nesse período.');
            }
        } catch (error) {
            if (mensagemAviso) await mensagemAviso.delete();
            message.channel.send('Ocorreu um erro ao processar o comando.');
        }
    }

    if (command === 'ranking') {
        let mensagemAviso;
        try {
            mensagemAviso = await message.channel.send('Gerando ranking de mensagens...');
            const contagemMensagens = new Map();
            const canais = message.guild.channels.cache.filter(channel => channel.type === ChannelType.GuildText);
            for (const canal of canais.values()) {
                const mensagens = await fetchAllMessages(canal, new Date(0));
                for (const msg of mensagens) {
                    if (!msg.author.bot) {
                        const member = await message.guild.members.fetch(msg.author.id).catch(() => null);
                        const nomeAutor = member ? member.displayName : msg.author.username;
                        const contagemAtual = contagemMensagens.get(nomeAutor) || 0;
                        contagemMensagens.set(nomeAutor, contagemAtual + 1);
                    }
                }
            }
            await mensagemAviso.delete();
            const ranking = Array.from(contagemMensagens.entries())
                .sort((a, b) => b[1] - a[1])
                .slice(0, 10);
            if (ranking.length > 0) {
                const listaRanking = ranking
                    .map(([nome, contagem], index) => `${index + 1}. **${nome}**: ${contagem} mensagens`)
                    .join('\n');
                message.channel.send(`🏆 **Ranking de Mensagens do Servidor (12+ caracteres)** 🏆\n\n${listaRanking}`);
            } else {
                message.channel.send('Nenhuma mensagem encontrada para o ranking.');
            }
        } catch (error) {
            if (mensagemAviso) await mensagemAviso.delete();
            message.channel.send('Ocorreu um erro ao gerar o ranking.');
        }
    }

    if (command === 'minhas_mensagens') {
        const dias = 30;
        const dataLimite = new Date();
        dataLimite.setDate(dataLimite.getDate() - dias);
        let contagem = 0;
        let mensagemAviso;
        try {
            mensagemAviso = await message.channel.send('Contando suas mensagens...');
            const mensagens = await fetchAllMessages(message.channel, dataLimite);
            for (const msg of mensagens) {
                if (msg.author.id === message.author.id) {
                    contagem++;
                }
            }
            await mensagemAviso.delete();
            const member = await message.guild.members.fetch(message.author.id).catch(() => null);
            const nome = member ? member.displayName : message.author.username;
            if (contagem > 0) {
                message.channel.send(`**${nome}**, você enviou **${contagem}** mensagens (12+ caracteres) nos últimos **${dias}** dias neste canal.`);
            } else {
                message.channel.send(`**${nome}**, você não enviou mensagens neste canal nos últimos ${dias} dias.`);
            }
        } catch (error) {
            if (mensagemAviso) await mensagemAviso.delete();
            message.channel.send('Ocorreu um erro ao processar o comando.');
        }
    }

    if (command === 'ranking_call') {
        for (const [userId, joinTime] of voiceJoinTimestamps.entries()) {
            const total = voiceTotalTimes.get(userId) || 0;
            voiceTotalTimes.set(userId, total + (Date.now() - joinTime));
            voiceJoinTimestamps.set(userId, Date.now());
        }
        const ranking = Array.from(voiceTotalTimes.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10);
        if (ranking.length > 0) {
            const listaRanking = await Promise.all(ranking.map(async ([userId, ms], index) => {
                const member = await message.guild.members.fetch(userId).catch(() => null);
                const nome = member ? member.displayName : `ID: ${userId}`;
                return `${index + 1}. **${nome}**: ${formatDuration(ms)}`;
            }));
            message.channel.send(`🏆 **Ranking de Tempo em Call** 🏆\n\n${listaRanking.join('\n')}`);
        } else {
            message.channel.send('Ninguém entrou em call desde que o bot foi iniciado.');
        }
    }

    if (command === 'meu_tempo_call') {
        const userId = message.author.id;
        let total = voiceTotalTimes.get(userId) || 0;
        if (voiceJoinTimestamps.has(userId)) {
            total += Date.now() - voiceJoinTimestamps.get(userId);
        }
        const member = await message.guild.members.fetch(userId).catch(() => null);
        const nome = member ? member.displayName : message.author.username;
        if (total > 0) {
            message.channel.send(`**${nome}**, seu tempo total em call desde que o bot foi iniciado: **${formatDuration(total)}**`);
        } else {
            message.channel.send(`**${nome}**, você ainda não entrou em call desde que o bot foi iniciado.`);
        }
    }
});


client.login('token');