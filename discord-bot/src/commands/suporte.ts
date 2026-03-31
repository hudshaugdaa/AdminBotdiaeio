import {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  type ChatInputCommandInteraction,
} from "discord.js";
import { COLORS, isOwner } from "../config.js";

export const data = new SlashCommandBuilder()
  .setName("suporte")
  .setDescription("Posta o painel de suporte com botão de ticket [Owner]")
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

  const embed = new EmbedBuilder()
    .setColor(COLORS.ORANGE)
    .setTitle("🎫 Suporte — Diario da França")
    .setDescription(
      "Precisa de ajuda? Clique no botão abaixo para abrir um ticket de suporte.\n\n" +
        "Um canal privado será criado para você falar com nossa equipe.",
    )
    .setTimestamp()
    .setFooter({ text: "Nossa equipe responderá o mais rápido possível" });

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId("support_open")
      .setLabel("🎫 Falar com Suporte")
      .setStyle(ButtonStyle.Primary),
  );

  await interaction.reply({ embeds: [embed], components: [row] });
}
