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
let imageBusy = false;
let lastImageTime = 0;

const OWNER_ID = process.env.SAM_OWNER_ID;
const STUDIO_ID = process.env.SAM_STUDIO_CHANNEL_ID;

const IMAGE_COOLDOWN = 60000;
const IMAGE_LIFETIME = 15 * 60 * 1000;
const MAX_IMAGE_SIZE = 8 * 1024 * 1024;

const styles = new Map([
  ['3d', `
    Transform this image into a cinematic 3D render.
    Use realistic depth, detailed materials,
    dramatic lighting and beautiful composition.
    Preserve the recognizable subject and features.
  `],

  ['cartoon', `
    Transform this image into a polished original
    3D animated movie illustration.
    Use expressive features, vibrant colors,
    soft lighting and detailed textures.
    Preserve the subject's recognizable identity.
  `],

  ['neon', `
    Transform this image into spectacular
    psychedelic neon artwork with dimensional
    depth, luminous colors, surreal reflections,
    intricate patterns and cinematic lighting.
    Preserve the original recognizable subject.
  `],

  ['figurine', `
    Transform the subject into a premium
    collectible 3D figurine on a display base.
    Use detailed sculpting, realistic miniature
    materials and professional studio lighting.
  `],

  ['surprise me', `
    Create an imaginative and visually stunning
    original 3D artistic interpretation.
    Choose a creative environment, lighting
    and materials while preserving the subject.
  `]
]);

async function sendText(message, content) {
  return message.channel.send({
    content,
    allowedMentions: { parse: [] }
  }).catch(() => null);
}

async function createImage(attachment, style) {
  const url = new URL(attachment.url);

  if (
    url.protocol !== 'https:' ||
    url.hostname !== 'cdn.discordapp.com' ||
    !url.pathname.startsWith('/attachments/')
  ) {
    throw new Error('InvalidAttachment');
  }

  const download = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(20000)
  });

  if (!download.ok) {
    throw new Error('DownloadFailed');
  }

  const mime = download.headers
    .get('content-type')
    ?.split(';')[0]
    .trim()
    .toLowerCase();

  const formats = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp'
  };

  if (!Object.hasOwn(formats, mime)) {
    throw new Error('UnsupportedImage');
  }

  const chunks = [];
  let total = 0;

  for await (const chunk of download.body) {
    total += chunk.length;

    if (total > MAX_IMAGE_SIZE) {
      throw new Error('ImageTooLarge');
    }

    chunks.push(chunk);
  }

  const image = Buffer.concat(chunks);

  const form = new FormData();

  form.append(
    'model',
    'gpt-image-2.6-flare'
  );

  form.append(
    'image[]',
    new Blob([image], { type: mime }),
    `upload.${formats[mime]}`
  );

  form.append('prompt', styles.get(style));

  const response = await fetch(
    'https://api.openai.com/v1/images/edits',
    {
      method: 'POST',
      headers: {
        Authorization:
          `Bearer ${process.env.OPENAI_API_KEY}`
      },
      body: form,
      signal: AbortSignal.timeout(180000)
    }
  );

  if (!response.ok) {
    console.error(
      'Image API request failed:',
      response.status
    );

    throw new Error('ImageGenerationFailed');
  }

  const result = await response.json();
  const encoded = result.data?.[0]?.b64_json;

  if (!encoded) {
    throw new Error('MissingImageData');
  }

  return Buffer.from(encoded, 'base64');
}

async function handleStudio(message, style) {
  if (!OWNER_ID || !STUDIO_ID) {
    return sendText(
      message,
      'My image studio is not configured yet.'
    );
  }

  if (message.author.id !== OWNER_ID) {
    return sendText(
      message,
      'My image studio is currently owner-only.'
    );
  }

  if (message.channel.id !== STUDIO_ID) {
    return sendText(
      message,
      'Please use my designated image studio channel.'
    );
  }

  if (message.attachments.size !== 1) {
    return sendText(
      message,
      'Please attach exactly one JPG, PNG or WebP image.'
    );
  }

  const attachment = message.attachments.first();

  if (attachment.size > MAX_IMAGE_SIZE) {
    return sendText(
      message,
      'Please use an image smaller than 8 MB.'
    );
  }

  if (imageBusy) {
    return sendText(
      message,
      'I am already creating an image. Please wait.'
    );
  }

  const remaining =
    IMAGE_COOLDOWN - (Date.now() - lastImageTime);

  if (remaining > 0) {
    return sendText(
      message,
      `Please wait ${Math.ceil(remaining / 1000)} seconds.`
    );
  }

  imageBusy = true;
  lastImageTime = Date.now();

  let progress;

  try {
    progress = await sendText(
      message,
      '🎨 Sam Image Studio is creating your artwork...'
    );

    const image = await createImage(
      attachment,
      style
    );

    const artwork = await message.channel.send({
      content:
        '🎨 **Sam Image Studio**\n' +
        'Your artwork is ready!\n' +
        'Save it within 15 minutes.',
      files: [{
        attachment: image,
        name: 'Sam-Artwork.png'
      }],
      allowedMentions: { parse: [] }
    });

    setTimeout(() => {
      artwork.delete().catch(() => {
        console.warn('Artwork cleanup failed.');
      });
    }, IMAGE_LIFETIME);

  } catch (error) {
    console.error(
      'Image Studio error:',
      error.name
    );

    await sendText(
      message,
      'I could not complete that image. ' +
      'Please check the format or ask my owner to review the logs.'
    );

  } finally {
    imageBusy = false;

    if (progress) {
      await progress.delete().catch(() => {});
    }
  }
}

client.once(Events.ClientReady, readyClient => {
  console.log(`Sam is online as ${readyClient.user.tag}`);

  client.user.setActivity('Helping the server');

  console.log(
    'Image Studio:',
    OWNER_ID && STUDIO_ID
      ? 'Configured'
      : 'Disabled'
  );
});

client.on(Events.MessageCreate, async message => {
  if (message.author.bot || !message.guild) return;

  if (!message.mentions.users.has(client.user.id)) {
    return;
  }

  const prompt = message.content
    .replace(
      new RegExp(`<@!?${client.user.id}>`, 'g'),
      ''
    )
    .trim();

  const command = prompt.toLowerCase();

  if (styles.has(command)) {
    return handleStudio(message, command);
  }

  if (command === 'studio') {
    return sendText(
      message,
      '🎨 **Sam Image Studio**\n' +
      'Attach a picture and mention me with:\n' +
      '• 3D\n' +
      '• Cartoon\n' +
      '• Neon\n' +
      '• Figurine\n' +
      '• Surprise me'
    );
  }

  if (!prompt) {
    return sendText(
      message,
      "Hello! I'm Sam. How can I help?"
    );
  }

  const now = Date.now();
  const last = cooldowns.get(message.author.id) || 0;

  if (now - last < 15000) {
    const wait = Math.ceil(
      (15000 - (now - last)) / 1000
    );

    return sendText(
      message,
      `Give me ${wait} more seconds, please.`
    );
  }

  if (activeRequests >= 3) {
    return sendText(
      message,
      'I am helping several people. Please try again shortly.'
    );
  }

  cooldowns.set(message.author.id, now);

  setTimeout(() => {
    if (cooldowns.get(message.author.id) === now) {
      cooldowns.delete(message.author.id);
    }
  }, 15000);

  activeRequests++;

  try {
    await message.channel.sendTyping();

    const answer = await askSam(
      prompt.slice(0, 2000)
    );

    for (let i = 0; i < answer.length; i += 1900) {
      await sendText(
        message,
        answer.slice(i, i + 1900)
      );
    }

  } catch (error) {
    console.error(
      'AI request failed:',
      error.status || error.name
    );

    await sendText(
      message,
      'I encountered an error. Please try again later.'
    );

  } finally {
    activeRequests--;
  }
});

client.on(Events.GuildMemberAdd, async member => {
  const channel = member.guild.systemChannel;

  if (channel && !member.user.bot) {
    await channel.send({
      content:
        `Welcome to the server, <@${member.id}>! ` +
        "I'm Sam, your AI assistant.",
      allowedMentions: {
        users: [member.id]
      }
    }).catch(() => {});
  }
});

client.on(Events.Error, error => {
  console.error('Discord error:', error.name);
});

client.login(process.env.DISCORD_TOKEN)
  .catch(error => {
    console.error(
      'Discord login failed:',
      error.name,
      error.code ?? 'no code',
      error.status ?? 'no status'
    );

    process.exit(1);
  });
