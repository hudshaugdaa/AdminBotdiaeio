import {
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  ChannelType,
} from "discord.js";
import { isSuporte } from "../config.js";
import { db, schema, eq, and } from "../lib/db.js";
import { updateQueueEmbed } from "../lib/utils.js";

export const data = new SlashCommandBuilder()
  .setName("remover")
  .setDescription("Remove um jogador da fila [Suporte/Mediador]")
  .setDMPermission(false)
  .addUserOption((opt) =>
    opt.setName("usuario").setDescription("Jogador a ser removido").setRequired(true),
  )
  .addChannelOption((opt) =>
    opt
      .setName("canal")
      .setDescription("Canal da fila")
      .setRequired(true)
      .addChannelTypes(ChannelType.GuildText),
  );

export async function execute(interaction: ChatInputCommandInteraction) {
  if (!interaction.guildId) {
    await interaction.reply({ content: "❌ Este comando só pode ser usado em servidores.", flags: 64 });
    return;
  }

  if (!isSuporte(interaction.member)) {
    await interaction.reply({
      content: "❌ Apenas **Suporte**, **Mediadores** ou superior podem usar este comando.",
      flags: 64,
    });
    return;
  }

  await interaction.deferReply({ flags: 64 });

  const target = interaction.options.getUser("usuario", true);
  const channel = interaction.options.getChannel("canal", true);

  const queue = await db.query.queues.findFirst({
    where: (q, { and, eq }) =>
      and(eq(q.channelId, channel.id), eq(q.isActive, true)),
  });

  if (!queue) {
    await interaction.editReply({ content: "❌ Não existe fila ativa neste canal." });
    return;
  }

  const player = await db.query.queuePlayers.findFirst({
    where: and(
      eq(schema.queuePlayers.queueId, queue.id),
      eq(schema.queuePlayers.userId, target.id),
    ),
  });

  if (!player) {
    await interaction.editReply({
      content: `❌ ${target.username} não está na fila deste canal.`,
    });
    return;
  }

  await db
    .delete(schema.queuePlayers)
    .where(
      and(
        eq(schema.queuePlayers.queueId, queue.id),
        eq(schema.queuePlayers.userId, target.id),
      ),
    );

  await updateQueueEmbed(interaction.client, queue.id);

  await interaction.editReply({
    content: `✅ **${target.username}** foi removido da fila. Vaga e pagamento perdidos.`,
  });
}
