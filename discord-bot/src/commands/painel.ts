import {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  type ChatInputCommandInteraction,
  ChannelType,
} from "discord.js";
import { COLORS, isOwner, SOLO_CATEGORY_ID } from "../config.js";
import { getGuildChannels } from "../lib/utils.js";

export const data = new SlashCommandBuilder()
  .setName("painel")
  .setDescription("Posta o painel dos mediadores com botões de fila [Owner]")
  .setDMPermission(false);

export async function execute(interaction: ChatInputCommandInteraction) {
  if (!interaction.guildId) {
    await interaction.reply({ content: "❌ Este comando só pode ser usado em servidores.", flags: 64 });
    return;
  }

  if (!isOwner(interaction.member)) {
    await interaction.reply({
      content: "❌ Apenas o **Owner** pode usar este comando.",
      flags: 64,
    });
    return;
  }

  await interaction.deferReply();

  const allChannels = await getGuildChannels(interaction.client, interaction.guildId);

  const queueChannels = allChannels
    .filter(
      (c) =>
        c.type === ChannelType.GuildText &&
        "parent_id" in c &&
        c.parent_id === SOLO_CATEGORY_ID,
    )
    .sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));

  if (queueChannels.length === 0) {
    await interaction.editReply({
      content: "❌ Nenhum canal encontrado na categoria **Diário | solo**.",
    });
    return;
  }

  const embed = new EmbedBuilder()
    .setColor(COLORS.PURPLE)
    .setTitle("🎮 Painel dos Mediadores — Diario da França")
    .setDescription(
      "Clique no botão da fila que você quer gerenciar para se registrar como mediador.\n\n" +
        "Você pode se registrar em quantas filas quiser.",
    )
    .setTimestamp()
    .setFooter({ text: "Apenas mediadores podem clicar nos botões abaixo" });

  const rows: ActionRowBuilder<ButtonBuilder>[] = [];

  for (let i = 0; i < queueChannels.length && rows.length < 5; i += 5) {
    const row = new ActionRowBuilder<ButtonBuilder>();
    for (const channel of queueChannels.slice(i, i + 5)) {
      row.addComponents(
        new ButtonBuilder()
          .setCustomId(`mediator_join:${channel.id}`)
          .setLabel(channel.name ?? channel.id)
          .setEmoji("🎯")
          .setStyle(ButtonStyle.Primary),
      );
    }
    if (row.components.length > 0) rows.push(row);
  }

  await interaction.editReply({ embeds: [embed], components: rows });
}
