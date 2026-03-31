import {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
  ChannelType,
  Routes,
  type TextChannel,
  type Guild,
  type Client,
  type RESTGetAPIGuildChannelsResult,
} from "discord.js";
import { COLORS, MAX_QUEUE_PLAYERS, ROLE_IDS } from "../config.js";
import { db, schema, eq } from "./db.js";

export async function fetchGuild(client: Client, guildId: string): Promise<Guild | null> {
  const cached = client.guilds.cache.get(guildId);
  if (cached) return cached;

  try {
    console.log(`[fetchGuild] Buscando guild ${guildId} via API...`);
    const guild = await client.guilds.fetch(guildId);
    console.log(`[fetchGuild] Guild encontrada: ${guild.name}`);
    return guild;
  } catch (err) {
    console.error(`[fetchGuild] Erro ao buscar guild ${guildId}:`, err);
    return null;
  }
}

export async function getGuildChannels(
  client: Client,
  guildId: string,
): Promise<RESTGetAPIGuildChannelsResult> {
  try {
    return await client.rest.get(
      Routes.guildChannels(guildId),
    ) as RESTGetAPIGuildChannelsResult;
  } catch (err) {
    console.error(`[getGuildChannels] Erro:`, err);
    return [];
  }
}

export function buildQueueEmbed(
  hour: number,
  value: string,
  players: { displayName: string }[],
  isActive: boolean = true,
) {
  const playerList =
    players.length > 0
      ? players.map((p, i) => `**${i + 1}.** ${p.displayName}`).join("\n")
      : "*Nenhum jogador na fila ainda.*";

  const embed = new EmbedBuilder()
    .setColor(isActive ? COLORS.BLUE : COLORS.DARK)
    .setTitle(`🎮 Fila das ${hour}h`)
    .setDescription(`💰 **Valor de entrada:** ${value}`)
    .addFields({
      name: `👥 Jogadores (${players.length}/${MAX_QUEUE_PLAYERS})`,
      value: playerList,
    })
    .setTimestamp();

  const imageUrl = process.env.QUEUE_EMBED_IMAGE_URL;
  if (imageUrl) {
    embed.setImage(imageUrl);
  }

  if (!isActive) {
    embed.setFooter({ text: "✅ Fila encerrada — partida iniciada!" });
  } else {
    embed.setFooter({
      text: "Clique em Entrar na Fila para participar • Sem reembolso ao sair",
    });
  }

  return embed;
}

export function buildQueueButtons(queueId: number, isActive: boolean = true) {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`queue_enter:${queueId}`)
      .setLabel("Entrar na Fila")
      .setEmoji("✅")
      .setStyle(ButtonStyle.Success)
      .setDisabled(!isActive),
    new ButtonBuilder()
      .setCustomId(`queue_leave:${queueId}`)
      .setLabel("Sair da Fila")
      .setEmoji("❌")
      .setStyle(ButtonStyle.Danger)
      .setDisabled(!isActive),
  );
}

export async function updateQueueEmbed(client: Client, queueId: number): Promise<void> {
  const queue = await db.query.queues.findFirst({
    where: eq(schema.queues.id, queueId),
  });
  if (!queue || !queue.messageId) return;

  const players = await db.query.queuePlayers.findMany({
    where: eq(schema.queuePlayers.queueId, queueId),
    orderBy: (t, { asc }) => [asc(t.joinedAt)],
  });

  let channel: TextChannel | null = null;
  try {
    channel = (await client.channels.fetch(queue.channelId)) as TextChannel;
  } catch {
    return;
  }
  if (!channel) return;

  const message = await channel.messages.fetch(queue.messageId).catch(() => null);
  if (!message) return;

  const embed = buildQueueEmbed(queue.hour, queue.value, players, queue.isActive ?? true);
  const row = buildQueueButtons(queueId, queue.isActive ?? true);

  await message.edit({ embeds: [embed], components: [row] });
}

export async function createMatchChannel(
  client: Client,
  guildId: string,
  queue: typeof schema.queues.$inferSelect,
  players: (typeof schema.queuePlayers.$inferSelect)[],
): Promise<void> {
  const guild = await fetchGuild(client, guildId);
  if (!guild) {
    console.error("[createMatchChannel] Guild não encontrada");
    return;
  }

  const partidaCategory = guild.channels.cache.find(
    (c) =>
      c.type === ChannelType.GuildCategory &&
      c.name.toLowerCase().includes("partida"),
  );

  const channelName = `partida-${queue.hour}h-fila-${queue.queueNumber}-(${players.length}-players)`;

  const matchChannel = (await guild.channels.create({
    name: channelName,
    type: ChannelType.GuildText,
    parent: partidaCategory?.id,
    permissionOverwrites: [
      {
        id: guildId,
        deny: [PermissionFlagsBits.ViewChannel],
      },
      {
        id: ROLE_IDS.OWNER,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
      },
      {
        id: ROLE_IDS.MEDIADOR,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
      },
      {
        id: ROLE_IDS.SUPORTE,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
      },
      ...players.map((p) => ({
        id: p.userId,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
      })),
    ],
  })) as TextChannel;

  const mentions = players.map((p) => `<@${p.userId}>`).join(" ");
  const playerList = players
    .map((p, i) => `**${i + 1}.** ${p.displayName} (<@${p.userId}>)`)
    .join("\n");

  const embed = new EmbedBuilder()
    .setColor(COLORS.GREEN)
    .setTitle(`🏆 Partida das ${queue.hour}h — Fila ${queue.queueNumber}`)
    .setDescription(
      `${mentions}\n\n**Jogadores confirmados (${players.length}):**\n${playerList}`,
    )
    .setTimestamp()
    .setFooter({ text: "Aguarde o mediador postar a sala." });

  await matchChannel.send({ embeds: [embed] });
}
