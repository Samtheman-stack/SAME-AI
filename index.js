import 'dotenv/config';
import { Client, GatewayIntentBits, Events } from 'discord.js';
import { askSam } from './ai.js';

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.MessageContent
  ]
});

const cooldowns = new Map();
let activeRequests = 0;

client.once(Events.ClientReady, readyClient => {
  console.log(`Sam is online as ${readyClient.user.tag}`);
  client.user.setActivity('Helping the server');
});

client.on(Events.MessageCreate, async message => {
  if (message.author.bot || !message.guild) return;

  if (!message.mentions.users.has(client.user.id)) return;

  const prompt = message.content
    .replace(new RegExp(`<@!?${client.user.id}>`, 'g'), '')
    .trim();

  if (!prompt) {
    return message.reply("Hello! I'm Sam. How can I help?");
  }

  const now = Date.now();
  const last = cooldowns.get(message.author.id) || 0;

  if (now - last < 15000 || activeRequests >= 3) return;

  cooldowns.set(message.author.id, now);
  activeRequests++;

  try {
    await message.channel.sendTyping();

    const answer = await askSam(prompt.slice(0, 2000));

    for (let i = 0; i < answer.length; i += 1900) {
      await message.channel.send({
        content: answer.slice(i, i + 1900),
        allowedMentions: { parse: [] }
      });
    }
  } catch (error) {
    console.error('AI request failed:', error.status || error.name);
    await message.reply('I encountered an error. Please try again later.').catch(() => {});
  } finally {
    activeRequests--;
  }
});

client.on(Events.GuildMemberAdd, async member => {
  const channel = member.guild.systemChannel;

  if (channel && !member.user.bot) {
    await channel.send({
      content: `Welcome to the server, <@${member.id}>! I'm Sam, your AI assistant.`,
      allowedMentions: { users: [member.id] }
    }).catch(() => {});
  }
});

client.on(Events.Error, error => {
  console.error('Discord error:', 
                client.login(process.env.DISCORD_TOKEN).catch((error) => {
  console.error('Discord login failed:', error.name, error.code ?? 'no code', error.status ?? 'no status');
  process.exit(1);
});
