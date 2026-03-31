import {
  SlashCommandBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  type ChatInputCommandInteraction,
} from "discord.js";
import { isMediador } from "../config.js";

export const data = new SlashCommandBuilder()
  .setName("sala")
  .setDescription("Envia o ID e senha da sala no canal [Mediador]")
  .setDMPermission(false);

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

  const modal = new ModalBuilder()
    .setCustomId(`modal_room_info:${interaction.channelId}`)
    .setTitle("Informações da Sala");

  const idInput = new TextInputBuilder()
    .setCustomId("room_id")
    .setLabel("ID da Sala")
    .setStyle(TextInputStyle.Short)
    .setPlaceholder("Ex: 123456")
    .setRequired(true)
    .setMaxLength(50);

  const passwordInput = new TextInputBuilder()
    .setCustomId("room_password")
    .setLabel("Senha da Sala")
    .setStyle(TextInputStyle.Short)
    .setPlaceholder("Ex: abc123")
    .setRequired(true)
    .setMaxLength(50);

  modal.addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(idInput),
    new ActionRowBuilder<TextInputBuilder>().addComponents(passwordInput),
  );

  await interaction.showModal(modal);
}
