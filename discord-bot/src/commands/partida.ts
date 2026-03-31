import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  ChannelType,
} from "discord.js";
import { isMediador } from "../config.js";
import { db, schema, eq } from "../lib/db.js";
import { createMatchChannel } from "../lib/utils.js";

export const data = new SlashCommandBuilder()
  .setName("partida")
  .setDescription("Cria o canal de partida manualmente [Mediador]")
  .setDMPermission(false)
  .addChannelOption((opt) =>
    opt
      .setName("canal")
      .setDescription("Canal da fila para criar a partida")
      .setRequired(true)
      .addChannelTypes(ChannelType.GuildText),
  );

export async function execute(interaction: ChatInputCommandInteraction) {
  if (!interaction.guildId) {
    await interaction.reply({ content: "❌ Este comando só pode ser usado em servidores.", flags: 64 });
    return;
  }

  if (!isMediador(interaction.member)) {
    await interaction.reply({
      content: "❌ Apenas **Mediadores** ou superior podem usar este comando.",
      flags: 64,
    });
    return;
  }

  await interaction.deferReply({ flags: 64 });

  const channel = interaction.options.getChannel("canal", true);

  const queue = await db.query.queues.findFirst({
    where: (q, { and, eq }) =>
      and(eq(q.channelId, channel.id), eq(q.isActive, true)),
  });

  if (!queue) {
    await interaction.editReply({ content: "❌ Não existe fila ativa neste canal." });
    return;
  }

  const players = await db.query.queuePlayers.findMany({
    where: eq(schema.queuePlayers.queueId, queue.id),
    orderBy: (t, { asc }) => [asc(t.joinedAt)],
  });

  if (players.length === 0) {
    await interaction.editReply({ content: "❌ A fila está vazia." });
    return;
  }

  await createMatchChannel(interaction.client, interaction.guildId, queue, players);

  await db
    .update(schema.queues)
    .set({ isActive: false })
    .where(eq(schema.queues.id, queue.id));

  await interaction.editReply({
    content: `✅ Canal de partida criado com **${players.length} jogadores**!`,
  });
}
